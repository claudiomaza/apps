// proxy-antibot — escudo mínimo delante del backend MGD (Apps Script).
//
// Qué hace: recibe el POST del navegador, aplica rate-limit por IP (y por
// usuario cuando el body trae action=auth) con Durable Object, y reenvía la
// petición al Web App de Apps Script. No toca datos: Sheets sigue siendo la
// fuente de verdad. Sin D1, sin KV: el estado vive en el Durable Object.
//
// Por qué por IP y no por usuario solamente: la cuota que se agota es la del
// dueño del script de Apps Script (invocaciones/día). El escudo corta al bot
// ANTES de que la invocación llegue a Apps Script. El límite por usuario frena
// además la fuerza bruta distribuida contra una cuenta (muchas IPs, mismo
// usuario): 5 fallos de auth seguidos para el mismo usuario -> cooldown.
//
// Diseño del conteo (auth):
//   - Solo cuentan los POST con action=auth y resultado INVALID_CREDENTIALS
//     (o LOGIN_LOCKED del propio escudo). timeouts/red no cuentan.
//   - Ventana deslizante de 15 min para fallos; al llegar a 5, cooldown de
//     15 min para ese usuario (y su IP queda marcada pero no bloqueada de
//     más: otros usuarios desde la misma IP —CGNAT escolar— no se castigan).
//   - Un auth exitoso limpia el contador del usuario.
//   - Rate por IP global: 60 req/min por IP (tuning conservador para uso
//     docente normal: login + sync manual). Excedido -> 429 con Retry-After.
//
// Límites configurables por env vars (ver wrangler.toml). Sin vars, defaults
// seguros valen.
//
// Seguridad del reenvío:
//   - Solo POST (y GET health). Otros métodos -> 405.
//   - Body máximo 64 KiB (el front manda JSON chico; auth+sync < 10 KiB).
//   - Se reenvía tal cual (texto plano) a APPS_SCRIPT_URL; se devuelve la
//     respuesta tal cual (este proxy no interpreta el JSON salvo para
//     clasificar el resultado de auth).
//   - Cabecera de origen propia (X-Proxy-Antibot: 1) para que en logs de
//     Apps Script se distinga el tráfico del escudo. NO es autenticación:
//     quien conozca la URL de Apps Script puede saltearse el proxy. La
//     defensa real es mantener el /exec no publicado como API directa:
//     el front apunta al proxy; la URL de Apps Script no se expone en el
//     front. (Endurecimiento futuro: secreto compartido por header.)

const OP_HEADER = 'x-do-op';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/healthz') {
      return json({ ok: true, service: 'proxy-antibot' }, 200);
    }

    if (request.method !== 'POST') {
      return json({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405);
    }

    const ip = clientIp(request);
    const rl = rateLimiter(env, ip);

    // --- rate global por IP (antes de leer el body: barato) ---
    const allowed = await rl.allow();
    if (!allowed) {
      return json({ ok: false, error: 'RATE_LIMITED_IP' }, 429, {
        'Retry-After': String(env.RATE_IP_RETRY_AFTER_SECONDS || 60),
      });
    }

    // --- body acotado + parseo solo para clasificar auth ---
    const maxBytes = intEnv(env.MAX_BODY_BYTES, 64 * 1024);
    const len = Number(request.headers.get('content-length') || 0);
    if (len > maxBytes) return json({ ok: false, error: 'BODY_TOO_LARGE' }, 413);

    const text = await request.text();
    if (new TextEncoder().encode(text).length > maxBytes) {
      return json({ ok: false, error: 'BODY_TOO_LARGE' }, 413);
    }

    let body = null;
    try { body = JSON.parse(text); } catch (_) { body = null; }
    const isAuth = body && body.action === 'auth';
    const normUser = isAuth ? String(body.user || '').trim().toLowerCase() : '';

    let userGate = null;
    if (isAuth && normUser) {
      userGate = userLimiter(env, normUser);
      const verdict = await userGate.check();
      if (verdict.locked) {
        return json({ ok: false, error: 'LOGIN_LOCKED' }, 429, {
          'Retry-After': String(Math.ceil((verdict.until - Date.now()) / 1000)),
        });
      }
    }

    // --- reenvío a Apps Script ---
    const target = env.APPS_SCRIPT_URL;
    if (!target) return json({ ok: false, error: 'PROXY_NOT_CONFIGURED' }, 500);

    let upstream;
    try {
      upstream = await fetch(target, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'content-type': request.headers.get('content-type') || 'text/plain;charset=utf-8',
          'x-proxy-antibot': '1',
          'x-forwarded-for': ip,
        },
        body: text,
      });
    } catch (e) {
      return json({ ok: false, error: 'UPSTREAM_UNREACHABLE' }, 502);
    }

    const upstreamText = await upstream.text();

    // --- clasificar resultado de auth para alimentar el contador ---
    if (isAuth && normUser && userGate) {
      let verdict = null;
      try { verdict = JSON.parse(upstreamText); } catch (_) { verdict = null; }
      if (verdict && verdict.ok === true) {
        await userGate.clear();
      } else if (verdict && verdict.error === 'INVALID_CREDENTIALS') {
        await userGate.registerFailure();
      }
      // LOGIN_LOCKED/otros errores del backend no cuentan ni extienden.
    }

    return new Response(upstreamText, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers.get('content-type') || 'application/json',
        'x-proxy-antibot': '1',
      },
    });
  },
};

function json(obj, status, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json', ...extraHeaders },
  });
}

function clientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown'
  );
}

function intEnv(v, fallback) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

// --- Durable Object: rate limit por IP (ventana fija por minuto) ---
// Operación por header x-do-op (no por método HTTP: `stub.fetch(url,{method})`
// con verbos no estándar es frágil entre runtimes).
export class IpRateLimiter {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch(request) {
    const op = request.headers.get(OP_HEADER);
    if (op !== 'allow') return new Response('bad op', { status: 400 });
    const limit = intEnv(this.env.RATE_IP_PER_MINUTE, 60);
    const now = Date.now();
    const windowId = Math.floor(now / 60000);
    let st = await this.state.storage.get('window');
    if (!st || st.windowId !== windowId) st = { windowId, count: 0 };
    st.count++;
    await this.state.storage.put('window', st);
    return new Response(st.count <= limit ? '1' : '0');
  }
}

// --- Durable Object: fallos de auth por usuario (ventana + cooldown) ---
export class UserAuthLimiter {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch(request) {
    const op = request.headers.get(OP_HEADER); // check | failure | clear
    const maxFails = intEnv(this.env.RATE_USER_MAX_FAILURES, 5);
    const windowMs = intEnv(this.env.RATE_USER_WINDOW_SECONDS, 900) * 1000;
    const lockMs = intEnv(this.env.RATE_USER_LOCK_SECONDS, 900) * 1000;
    const now = Date.now();
    let st = await this.state.storage.get('state');
    if (!st || (now >= st.until && now - st.since > windowMs)) {
      st = { fails: 0, until: 0, since: now };
    }
    if (op === 'check') {
      return Response.json({ locked: now < st.until, until: st.until || 0 });
    }
    if (op === 'clear') {
      await this.state.storage.delete('state');
      return new Response('ok');
    }
    if (op === 'failure') {
      if (now < st.until) return Response.json({ locked: true, until: st.until });
      st.fails++;
      if (st.fails >= maxFails) st.until = now + lockMs;
      await this.state.storage.put('state', st);
      return Response.json({ locked: now < st.until, until: st.until || 0 });
    }
    return new Response('bad op', { status: 400 });
  }
}

function rateLimiter(env, ip) {
  const id = env.IP_LIMITER.idFromName(ip);
  const stub = env.IP_LIMITER.get(id);
  return {
    async allow() {
      const r = await stub.fetch('https://limiter/', { headers: { [OP_HEADER]: 'allow' } });
      return (await r.text()) === '1';
    },
  };
}

function userLimiter(env, normalizedUser) {
  const id = env.USER_LIMITER.idFromName(normalizedUser);
  const stub = env.USER_LIMITER.get(id);
  const call = (op) => stub.fetch('https://limiter/', { headers: { [OP_HEADER]: op } });
  return {
    async check() {
      const r = await call('check');
      return r.json();
    },
    async registerFailure() {
      await call('failure');
    },
    async clear() {
      await call('clear');
    },
  };
}
