// Tests del proxy-antibot con stubs en memoria (sin red ni wrangler runtime).
// Importa src/index.js como módulo real y le inyecta bindings DO falsos que
// ejecutan la lógica real de IpRateLimiter/UserAuthLimiter vía sus fetch().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { IpRateLimiter, UserAuthLimiter } from '../src/index.js';

class FakeStorage {
  constructor() { this.m = new Map(); }
  async get(k) { return this.m.get(k); }
  async put(k, v) { this.m.set(k, v); }
  async delete(k) { this.m.delete(k); }
}

function fullEnv(upstreamHandler) {
  const env = {
    APPS_SCRIPT_URL: 'https://script.google.com/macros/s/TEST/exec',
    RATE_IP_PER_MINUTE: '60',
    RATE_USER_MAX_FAILURES: '5',
    RATE_USER_WINDOW_SECONDS: '900',
    RATE_USER_LOCK_SECONDS: '900',
    MAX_BODY_BYTES: '65536',
  };
  function binding(cls) {
    const instances = new Map();
    return {
      idFromName: (n) => cls.name + ':' + n,
      get: (id) => {
        if (!instances.has(id)) {
          // Cloudflare pasa (state, env) con state.storage; el stub espeja eso.
          instances.set(id, new cls({ storage: new FakeStorage() }, env));
        }
        const inst = instances.get(id);
        const orig = inst.fetch.bind(inst);
        inst.fetch = (u, init) => orig(u instanceof Request ? u : new Request(u, init));
        return inst;
      },
    };
  }
  env.IP_LIMITER = binding(IpRateLimiter);
  env.USER_LIMITER = binding(UserAuthLimiter);
  const realFetch = globalThis.fetch;
  globalThis.fetch = upstreamHandler;
  return { env, restore: () => { globalThis.fetch = realFetch; } };
}

function post(bodyObj, ip = '1.2.3.4') {
  return new Request('https://proxy.test/exec', {
    method: 'POST',
    headers: { 'content-type': 'text/plain;charset=utf-8', 'cf-connecting-ip': ip },
    body: JSON.stringify(bodyObj),
  });
}

test('healthz responde sin tocar upstream', async () => {
  let hits = 0;
  const { env, restore } = fullEnv(async () => { hits++; return new Response('{}'); });
  try {
    const r = await worker.fetch(new Request('https://p/healthz'), env);
    assert.equal(r.status, 200);
    assert.equal(hits, 0);
  } finally { restore(); }
});

test('auth exitoso se reenvia y limpia fallos previos', async () => {
  let mode = 'bad';
  const up = async () => new Response(JSON.stringify(
    mode === 'bad' ? { ok: false, error: 'INVALID_CREDENTIALS' } : { ok: true, sessionToken: 't' }));
  const { env, restore } = fullEnv(up);
  try {
    for (let i = 0; i < 4; i++) {
      const r = await worker.fetch(post({ action: 'auth', user: 'Docente', pass: 'x' }), env);
      assert.equal(r.status, 200);
    }
    mode = 'good';
    let r = await worker.fetch(post({ action: 'auth', user: 'docente', pass: 'ok' }), env);
    assert.equal(r.status, 200);
    mode = 'bad';
    for (let i = 0; i < 4; i++) {
      r = await worker.fetch(post({ action: 'auth', user: 'docente', pass: 'x' }), env);
      assert.equal(r.status, 200, 'no debería bloquear antes del 5º fallo');
    }
  } finally { restore(); }
});

test('5 fallos -> LOGIN_LOCKED, sin extension al reintentar', async () => {
  const up = async () => new Response(JSON.stringify({ ok: false, error: 'INVALID_CREDENTIALS' }));
  const { env, restore } = fullEnv(up);
  try {
    for (let i = 0; i < 5; i++) {
      const r = await worker.fetch(post({ action: 'auth', user: 'victima', pass: 'x' }), env);
      assert.equal(r.status, 200);
    }
    const locked = await worker.fetch(post({ action: 'auth', user: 'victima', pass: 'x' }), env);
    assert.equal(locked.status, 429);
    assert.equal((await locked.json()).error, 'LOGIN_LOCKED');
    assert(Number(locked.headers.get('retry-after')) > 0);
    // otro usuario desde la misma IP no queda bloqueado (no es lock por IP)
    const other = await worker.fetch(post({ action: 'auth', user: 'otro', pass: 'x' }), env);
    assert.equal(other.status, 200);
  } finally { restore(); }
});

test('acciones no-auth no cuentan para el cooldown de usuario', async () => {
  const up = async () => new Response(JSON.stringify({ ok: false, error: 'UNAUTHORIZED' }));
  const { env, restore } = fullEnv(up);
  try {
    for (let i = 0; i < 8; i++) {
      const r = await worker.fetch(post({ action: 'listRecords', sessionToken: 'bad' }), env);
      assert.equal(r.status, 200);
    }
  } finally { restore(); }
});

test('rate por IP: excedido el cupo por minuto responde 429 sin upstream', async () => {
  let hits = 0;
  const up = async () => { hits++; return new Response(JSON.stringify({ ok: true })); };
  const { env, restore } = fullEnv(up);
  try {
    env.RATE_IP_PER_MINUTE = '3';
    for (let i = 0; i < 3; i++) {
      const r = await worker.fetch(post({ action: 'listRecords' }, '9.9.9.9'), env);
      assert.equal(r.status, 200);
    }
    const r4 = await worker.fetch(post({ action: 'listRecords' }, '9.9.9.9'), env);
    assert.equal(r4.status, 429);
    assert.equal((await r4.json()).error, 'RATE_LIMITED_IP');
    assert.equal(hits, 3, 'el 4º nunca llegó a Apps Script');
  } finally { restore(); }
});
