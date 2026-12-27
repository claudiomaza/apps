// apps-script/Code.gs — API de datos de la base de conocimiento (manual).
// La MISMA base que consume chat-keywords/: un solo Code.gs por planilla alcanza;
// si desplegas dos Web Apps, ambas leen la misma hoja y devuelven lo mismo.
// Embeddings: si la hoja tiene columna "embedding" (vector JSON de 384 numeros),
// viaja en cada documento y el frontend lo usa como base precalculada.
// NO desplegar automaticamente: lo pega y redespliega Claudio (modelo MGD).
//
// Expone la tabla como API JSON de SOLO LECTURA. El frontend la consume UNA
// sola vez al abrir (doGet sin parametros, o ?hoja=Base) y despues busca
// 100% en local: cero red por consulta y cero red por timer (cuota GAS).
//
// Contrato (compatible con knowledge-base.json):
//   GET -> { version, updated, source, model?, documents: [ {id, pregunta, respuesta, tema, intenciones, palabras_clave, ...} ] }
//   - Encabezados de la hoja: se normalizan (minusculas, espacios -> _).
//   - Columnas que empiezan con "_" son de control: NO salen en la API.
//   - Filas sin "pregunta" se descartan. Sin columna "id", se genera "fila-<n>".
//   - ?hoja=<nombre> elige hoja solo si esta en HOJAS_PERMITIDAS.
//   - ?mode=search&q=... queda como respaldo opcional (no lo usa el arranque).
//
// Deploy manual (Claudio):
//   1) Pegar este archivo en tu proyecto Apps Script vinculado a la planilla.
//   2) (Opcional) ajustar SHEET_ID si el script no esta vinculado a la planilla.
//   3) Desplegar como Web App: "Ejecutar como: Yo" + "Acceso: Cualquiera".
//   4) Pegar la URL /exec en CONFIG.apiUrl del frontend (app.js).
var SHEET_ID = ''; // vacio = planilla vinculada (getActiveSpreadsheet); o poner el ID.
var HOJAS_PERMITIDAS = ['Base'];
var CACHE_TTL_SECONDS = 3600;

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.mode === 'search' && p.q) return _search_(p.q);
  var hoja = (p.hoja && HOJAS_PERMITIDAS.indexOf(p.hoja) >= 0) ? p.hoja : HOJAS_PERMITIDAS[0];
  var cache = CacheService.getScriptCache();
  var key = 'kb:' + (SHEET_ID || 'bound') + ':' + hoja + ':v1';
  var cached = null;
  try { cached = cache.get(key); } catch (err) {}
  if (cached) return retornarJsonRaw_(cached);
  var docs = _docs_(hoja);
  var payload = JSON.stringify({
    version: 1,
    updated: new Date().toISOString(),
    source: 'Apps Script (hoja: ' + hoja + ')',
    documents: docs
  });
  try { cache.put(key, payload, CACHE_TTL_SECONDS); } catch (err) {}
  return retornarJsonRaw_(payload);
}

function _spreadsheet_() {
  return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function _headers_(values) {
  return values[0].map(function (h) {
    return String(h == null ? '' : h).trim().toLowerCase().replace(/\s+/g, '_');
  });
}

function _docs_(sheetName) {
  var sheet = _spreadsheet_().getSheetByName(sheetName);
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];
  var headers = _headers_(data);
  var docs = [];
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    var doc = {};
    var tieneDatos = false;
    headers.forEach(function (h, c) {
      if (!h || h.charAt(0) === '_') return; // control: no se expone
      var v = row[c];
      if (v !== '' && v !== null && v !== undefined) tieneDatos = true;
      doc[h] = v;
    });
    if (!tieneDatos || !doc.pregunta) continue;
    if (!doc.id) doc.id = 'fila-' + (r + 1);
    docs.push(doc);
  }
  return docs;
}

function _search_(q) {
  var needle = String(q || '').toLowerCase().trim();
  if (!needle) return retornarJsonRaw_(JSON.stringify({ results: [] }));
  var cache = CacheService.getScriptCache();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, needle)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  var ckey = 'ans:' + digest;
  var hit = null;
  try { hit = cache.get(ckey); } catch (err) {}
  if (hit) return retornarJsonRaw_(hit);
  var docs = _docs_(HOJAS_PERMITIDAS[0]);
  var results = docs.map(function (d) {
    var hay = [d.pregunta, d.intenciones, d.palabras_clave, d.tema].join(' ').toLowerCase();
    var score = hay.indexOf(needle) >= 0 ? 2 : needle.split(/\s+/).filter(function (w) { return w && hay.indexOf(w) >= 0; }).length;
    return { id: d.id, pregunta: d.pregunta, item: d, score: score };
  }).filter(function (r) { return r.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 4);
  var payload = JSON.stringify({ results: results });
  try { cache.put(ckey, payload, CACHE_TTL_SECONDS); } catch (err) {}
  return retornarJsonRaw_(payload);
}

// ─── Administracion desde la hoja (menu) ────────────────────────────────
// Boton "Inicializar columnas": crea/asegura la estructura de la hoja Base.
// Sin vectores ni Actions: el script solo convierte la tabla en JSON (doGet).
var ADMIN_MENU = 'Chat KB';

function onOpen() {
  _spreadsheet_().addMenu(ADMIN_MENU, [
    { name: 'Inicializar columnas', functionName: 'adminInitColumns' }
  ]);
}

function _sheetBase_() {
  var ss = _spreadsheet_();
  var sheet = ss.getSheetByName(HOJAS_PERMITIDAS[0]);
  if (!sheet) {
    sheet = ss.insertSheet(HOJAS_PERMITIDAS[0]);
  }
  return sheet;
}

function _ensureColumns_(sheet, names) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h == null ? '' : h).trim();
  });
  var created = [];
  names.forEach(function (name) {
    if (headers.indexOf(name) < 0) {
      lastCol += 1;
      sheet.getRange(1, lastCol).setValue(name);
      headers.push(name);
      created.push(name);
    }
  });
  try { sheet.setFrozenRows(1); } catch (err) {}
  return created;
}

function adminInitColumns() {
  var sheet = _sheetBase_();
  var created = _ensureColumns_(sheet, ['id', 'pregunta', 'respuesta', 'tema', 'intenciones', 'palabras_clave']);
  var ui = SpreadsheetApp.getUi();
  ui.alert(created.length
    ? 'Columnas creadas: ' + created.join(', ') + '. Completá pregunta/respuesta y luego usá «' + ADMIN_MENU + ' y completá la tabla».'
    : 'La estructura ya estaba creada. Nada que agregar.');
}


function retornarJson(contenido) {
  return ContentService.createTextOutput(JSON.stringify(contenido))
    .setMimeType(ContentService.MimeType.JSON);
}

function retornarJsonRaw_(body) {
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
