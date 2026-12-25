# proxy-antibot

Escudo mínimo delante del backend de MGD (Apps Script). **Sin base de datos**:
no lee ni escribe Sheets. Solo clasifica, limita y reenvía.

## Por qué existe

La cuota de Apps Script es por **dueño del script** y se cobra **por invocación**:
cada POST al `/exec` cuenta 1, aunque adentro no haga nada. Un bot que pegue
requests puede agotar las invocaciones del día y tumbar la app para todos.
En Apps Script no hay forma de rechazar *antes* de la invocación. Este Worker
sí: corta en el borde de Cloudflare (rate-limit por IP + cooldown por usuario
en auth) y solo deja pasar tráfico razonable a Apps Script.

## Qué hace

| Regla | Límite default | Respuesta al exceder |
|---|---|---|
| Requests por IP | 60/min | `429 RATE_LIMITED_IP` + `Retry-After` |
| Fallos de login por usuario (`action=auth`) | 5 fallos en 15 min → cooldown 15 min | `429 LOGIN_LOCKED` + `Retry-After` |
| Tamaño de body | 64 KiB | `413 BODY_TOO_LARGE` |
| Método | solo POST (+ `GET /healthz`) | `405 METHOD_NOT_ALLOWED` |

- Cuenta solo fallos cuyo resultado upstream es `INVALID_CREDENTIALS`.
  Timeouts/red no cuentan. Un login exitoso limpia el contador del usuario.
- Intentos durante el cooldown **no lo extienden**.
- El cooldown es por usuario, no por IP: dos docentes tras el CGNAT de una
  escuela no se bloquean entre sí por compartir IP.
- El estado vive en dos Durable Objects (`IpRateLimiter`, `UserAuthLimiter`),
  uno por IP / por usuario normalizado. Nada persistente de negocio.

## Qué NO resuelve

- **No es autenticación.** Quien conozca la URL de Apps Script puede saltear
  el proxy y pegarle directo al `/exec`. Por eso el paso 2 del deploy es
  dejar de exponer esa URL en el front (apuntar `mgd/config.js` al proxy).
  Endurecimiento futuro: secreto compartido por header entre proxy y backend
  (header extra + chequeo en `doPost`), o dejar el Web App en modo
  “solo quien tenga el acceso” si el flujo lo permite.
- **No bloquea por IP de forma permanente:** es rate-limit, no reputación.
  Para bloqueo sostenido, sumar reglas de WAF/rate-limiting del dashboard de
  Cloudflare sobre el mismo hostname (complementario, no reemplazo).

## Deploy (cuando Claudio lo apruebe)

1. `cd proxy-antibot && npm i`
2. Ajustar `APPS_SCRIPT_URL` en `wrangler.toml` si cambió el deployment.
3. `npx wrangler deploy` → URL `https://mgd-proxy-antibot.<cuenta>.workers.dev`
   (o ruta propia bajo dominio, recomendado: `api-mgd.…/exec`).
4. Verificar: `GET /healthz` → 200; POST de auth válido → pasa; 6 fallos
   seguidos del mismo usuario → el 6º responde `LOGIN_LOCKED`.
5. Apuntar el front: en el repo `apps`, `mgd/config.js` →
   `API_URL = 'https://<proxy>/exec'` + bump de cache-bust en `mgd/index.html`.
6. Rollback: volver `API_URL` al `/exec` de Apps Script (el backend no
   cambió; el proxy es prescindible en 1 línea).

## Tests

`npm test` — lógica pura del Worker con stubs en memoria (sin red): reenvío,
rate por IP, cooldown por usuario sin extensión, limpieza tras éxito.

## Relación con la migración completa

Esto es el **camino 1** (escudo sin tocar datos). El camino 2 (Worker + D1
como fuente de verdad, Sheets como export) está planificado en
[`../cloudflare/PLAN-MIGRACION.md`](../cloudflare/PLAN-MIGRACION.md) y no se
implementa hasta decisión explícita.
