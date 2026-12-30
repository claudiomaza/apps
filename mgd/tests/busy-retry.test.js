'use strict';
// Reintento automatico ante BUSY_RETRY en el sync (extracto de app.js en VM).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');

function extract(src, marker, endMarker) {
  const i = src.indexOf(marker);
  assert.ok(i >= 0, 'marker no encontrado: ' + marker);
  const j = src.indexOf(endMarker, i + marker.length);
  assert.ok(j > i, 'fin no encontrado para: ' + marker);
  return src.slice(i, j);
}
// apiRequest completa (linea 39, minificada) + humanErrorMessage + ERROR_MESSAGES.
const apiSrc = extract(app, 'async function apiRequestOnce(', '\nasync function apiRequest(') + '\n' + extract(app, 'async function apiRequest(', '\nconst ERROR_MESSAGES=');
const errSrc = extract(app, 'const ERROR_MESSAGES=', 'function allocate(');

// --- Contexto falso: API que responde BUSY_RETRY dos veces y despues OK.
let busyLeft = 2, calls = 0;
const delays = [];
const ctx = {
  console, Date, JSON, Math, Number, String, Array, Object, Set, Map, Error, RegExp, Promise,
  window: { APP_CONFIG: { API_URL: 'https://example.test/exec' } },
  AbortController: class { constructor() { this.signal = { aborted: false }; } abort() { this.signal.aborted = true; } },
  setTimeout: (fn, ms) => { delays.push(ms); return setTimeout(fn, Math.min(ms, 5)); },
  clearTimeout,
  sessionToken: 'tok', sessionStorage: { removeItem: () => {} },
  document: { body: { classList: { remove: () => {} } } },
  currentUsername: '', currentRole: '', currentScopes: [], currentProfile: {},
  stagedRecords: new Map(), records: [],
  $: () => ({ hidden: false }),
  fetch: async () => {
    calls++;
    const body = busyLeft-- > 0 ? { ok: false, error: 'BUSY_RETRY' } : { ok: true, results: [{ recordId: 'x', status: 'created', version: 1 }] };
    return { json: async () => body };
  },
};
vm.createContext(ctx);
vm.runInContext(apiSrc + '\n' + errSrc + '\n;globalThis.__api={apiRequest,humanErrorMessage,ERROR_MESSAGES};', ctx);
const { apiRequest, humanErrorMessage, ERROR_MESSAGES } = ctx.__api;
assert.equal(ERROR_MESSAGES.BUSY_RETRY, 'El servidor está ocupado. Reintentá en unos segundos.');
assert.equal(humanErrorMessage('BUSY_RETRY'), ERROR_MESSAGES.BUSY_RETRY);

(async () => {
  const t0 = Date.now();
  const r = await apiRequest('saveBatch', { records: [] });
  assert.equal(r.ok, true, 'ante BUSY_RETRY reintenta solo y devuelve el OK');
  assert.equal(calls, 3, '2 BUSY + 1 OK = 3 llamadas (hubo ' + calls + ')');
  // Backoff creciente (sin el timer del timeout de 30000): esperas > 0 y crecientes.
  const waits = delays.filter(d => d !== 30000);
  assert.ok(waits.length >= 2 && waits[0] > 0 && waits[1] > waits[0], 'backoff creciente: ' + waits.join(','));
  assert.ok(Date.now() - t0 < 2000, 'el test no debe tardar (delays acotados)');

  // Sin busy: una sola llamada.
  busyLeft = 0; calls = 0;
  await apiRequest('saveBatch', { records: [] });
  assert.equal(calls, 1, 'sin BUSY no reintenta');

  // BUSY persistente: agota intentos y deja el error legible (no loop infinito).
  busyLeft = 99; calls = 0;
  await assert.rejects(() => apiRequest('saveBatch', { records: [] }), /El servidor está ocupado/);
  assert.ok(calls >= 3 && calls <= 6, 'intentos acotados: ' + calls);

  // Errores no transitorios NO reintentan.
  ctx.fetch = async () => { calls++; return { json: async () => ({ ok: false, error: 'INVALID_CREDENTIALS' }) }; };
  calls = 0;
  await assert.rejects(() => apiRequest('auth', {}), /incorrectos/);
  assert.equal(calls, 1, 'error no transitorio no reintenta');

  console.log('PASS: reintento automatico ante BUSY_RETRY (backoff, acotado, solo transitorios)');
})().catch(e => { console.error(e); process.exit(1); });
