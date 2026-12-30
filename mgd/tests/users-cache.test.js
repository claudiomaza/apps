'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const backend = fs.readFileSync(require('node:path').join(__dirname, '../apps-script/Code.gs'), 'utf8');
const context = { console, Date, JSON, Math, Number, String, Array, Object, Set, Map, Error, RegExp };
vm.runInNewContext(backend + '\n;globalThis.__c={users_,invalidateUsersCache_,CONFIG};', context);
const { users_, invalidateUsersCache_, CONFIG } = context.__c;

const a = { schoolId: 's1', subjectId: 'sub1', courseId: 'c1', divisionId: 'd1' };
const headers = ['usuario', 'pass', 'rol', 'alcances', 'mail', 'nombre', 'docenteId'];
const rowsV1 = [headers,
  ['admin', 'pw-admin', 'admin', '[]', 'admin@example.test', 'Administración', ''],
  ['teacher-a', 'pw-a', 'docente', JSON.stringify([a]), 'a@example.test', 'Docente A', 'DOC-A']];
const rowsV2 = [headers,
  ['admin', 'pw-admin', 'admin', '[]', 'admin@example.test', 'Administración', ''],
  ['teacher-a', 'pw-a2', 'docente', '[]', 'a2@example.test', 'Docente A2', 'DOC-A']];
let currentRows = rowsV1;
let sheetReads = 0;
const sheet = { getDataRange: () => { sheetReads++; return { getDisplayValues: () => currentRows }; } };
context.SpreadsheetApp = { openById: () => ({ getSheetByName: () => sheet }) };

const store = new Map();
let puts = 0, removes = 0;
context.CacheService = { getScriptCache: () => ({
  get: (k) => (store.has(k) ? store.get(k) : null),
  put: (k, v) => { puts++; store.set(k, v); },
  remove: (k) => { removes++; store.delete(k); },
}) };

const first = users_();
assert.equal(sheetReads, 1, 'primera lectura va al Sheet');
assert.equal(first.length, 2);
const second = users_();
assert.equal(sheetReads, 1, 'segunda lectura viene de cache (cache-aside)');
assert.equal(second[1].profile.name, 'Docente A');

// La fila de la hoja cambia; sin invalidar, la cache sigue sirviendo lo viejo.
currentRows = rowsV2;
assert.equal(users_()[1].profile.name, 'Docente A', 'sin invalidar se sirve lo cacheado');
invalidateUsersCache_();
assert.equal(removes >= 1, true, 'invalidacion remueve la clave');
// Tras invalidar, se relee el Sheet UNA vez y se re-cachea.
assert.equal(users_()[1].profile.name, 'Docente A2', 'tras invalidar se relee el Sheet');
assert.equal(sheetReads, 2, 'exactamente una relectura tras invalidar');
assert.equal(users_()[1].password, 'pw-a2');
assert.equal(sheetReads, 2, 'la relectura quedo re-cacheada');
assert.equal(CONFIG.USERS_CACHE_TTL_SECONDS > 0, true);
console.log('PASS: users cache-aside con invalidacion al escribir');
