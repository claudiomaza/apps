// apps-script/Code.gs — API de datos de la base de conocimiento (manual, UN SOLO chat).
// La hoja manda: podes configurar UNA o VARIAS hojas (una por tema).
// NO desplegar automaticamente: lo pega y redespliega Claudio (modelo MGD).
//
// Expone las tablas como API JSON de SOLO LECTURA. El frontend carga TODAS las
// hojas permitidas en UNA sola llamada al abrir y despues busca 100% en local:
// cero red por consulta y cero red por timer (cuota GAS).
//
// Configuracion (arriba de todo, en el script):
//   HOJAS_PERMITIDAS = ['Inscripcion', 'Aulas Virtuales', ...]
//   - Una hoja  -> una sola tematica en la tabla.
//   - Varias    -> una hoja por tema; cada documento sale con _hoja = nombre de
//                  su hoja (para agrupar por tema en el frontend con /temas).
//   - Sin ?hoja -> devuelve TODAS las permitidas juntas (documents[]).
//   - ?hoja=Inscripcion -> solo esa hoja (si esta en la whitelist).
//   - ?mode=search&q=... -> respaldo opcional sobre todas (no lo usa el arranque).
//
// Cada documento: {id, pregunta, respuesta, tema, intenciones, palabras_clave, _hoja, ...}
//   - Encabezados normalizados (minusculas, espacios -> _).
//   - Columnas que empiezan con "_" son de control: NO salen (excepto _hoja, tecnica).
//   - Filas sin "pregunta" se descartan. Sin columna "id", se genera "<hoja>-<n>".
//   - Si una hoja no tiene columna "tema", se usa el nombre de la hoja como tema.
//
// Menu en la hoja: Chat KB -> Inicializar columnas (crea/asegura HOJAS_PERMITIDAS[0]
// = la hoja principal; las demas se crean a mano o desde Inicializar todas).
//
// MODO TESTEO (2026-12-27): sin cache de ningun nivel. Para volver a produccion,
// poner CACHE_TTL_SECONDS = 3600 y USE_CACHE = true (y reversionar la clave).
//
// Deploy manual (Claudio):
//   1) Pegar este archivo en tu proyecto Apps Script vinculado a la planilla.
//   2) Ajustar HOJAS_PERMITIDAS a tus hojas (una o varias por tema).
//   3) Desplegar como Web App: "Ejecutar como: Yo" + "Acceso: Cualquiera".
//   4) Pegar la URL /exec en CONFIG.apiUrl del frontend (app.js).
var SHEET_ID = ''; // vacio = planilla vinculada (getActiveSpreadsheet); o poner el ID.
var HOJAS_PERMITIDAS = ['Base']; // <-- UNA o VARIAS hojas por tema, ej: ['Inscripcion', 'Aulas Virtuales']
var CACHE_TTL_SECONDS = 3600;
var USE_CACHE = false; // MODO TESTEO: false = lee la planilla en vivo en cada llamada

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.mode === 'search' && p.q) return _search_(p.q);
  var cache = USE_CACHE ? CacheService.getScriptCache() : null;
  var cacheKey = 'kb:' + (SHEET_ID || 'bound') + ':multi:' + HOJAS_PERMITIDAS.join('|') + ':v3';
  var cached = null;
  if (cache) { try { cached = cache.get(cacheKey); } catch (err) {} }
  if (cached) return retornarJsonRaw_(cached);
  var ss = _spreadsheet_();
  var docs = [];
  HOJAS_PERMITIDAS.forEach(function (hoja) {
    if (p.hoja && p.hoja !== hoja) return; // ?hoja= filtra a una sola
    docs = docs.concat(_docs_(ss, hoja));
  });
  var payload = JSON.stringify({
    version: 2,
    updated: new Date().toISOString(),
    source: 'Apps Script (hojas: ' + HOJAS_PERMITIDAS.join(', ') + ')',
    hojas: HOJAS_PERMITIDAS,
    documents: docs
  });
  if (cache) { try { cache.put(cacheKey, payload, CACHE_TTL_SECONDS); } catch (err) {} }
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

function _docs_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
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
    if (!doc.id) doc.id = sheetName + '-' + (r + 1);
    if (!doc.tema) doc.tema = sheetName; // sin columna tema, la hoja ES el tema
    doc._hoja = sheetName;
    docs.push(doc);
  }
  return docs;
}

function _search_(q) {
  var needle = String(q || '').toLowerCase().trim();
  if (!needle) return retornarJsonRaw_(JSON.stringify({ results: [] }));
  var cache = USE_CACHE ? CacheService.getScriptCache() : null;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, needle)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  var ckey = 'ans:' + digest;
  var hit = null;
  if (cache) { try { hit = cache.get(ckey); } catch (err) {} }
  if (hit) return retornarJsonRaw_(hit);
  var ss = _spreadsheet_();
  var docs = [];
  HOJAS_PERMITIDAS.forEach(function (hoja) { docs = docs.concat(_docs_(ss, hoja)); });
  var results = docs.map(function (d) {
    var hay = [d.pregunta, d.intenciones, d.palabras_clave, d.tema, d._hoja].join(' ').toLowerCase();
    var score = hay.indexOf(needle) >= 0 ? 2 : needle.split(/\s+/).filter(function (w) { return w && hay.indexOf(w) >= 0; }).length;
    return { id: d.id, pregunta: d.pregunta, item: d, score: score };
  }).filter(function (r) { return r.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 4);
  var payload = JSON.stringify({ results: results });
  if (cache) { try { cache.put(ckey, payload, CACHE_TTL_SECONDS); } catch (err) {} }
  return retornarJsonRaw_(payload);
}

// ─── Administracion desde la hoja (menu) ────────────────────────────────
// Boton "Inicializar columnas": crea/asegura la estructura en cada hoja listada.
var ADMIN_MENU = 'Chat KB';

function onOpen() {
  _spreadsheet_().addMenu(ADMIN_MENU, [
    { name: 'Inicializar columnas', functionName: 'adminInitColumns' }
  ]);
}

function _headerRow_(sheet) {
  // Lee SOLO las celdas con texto de la fila 1, sin asumir una columna inicial:
  // en hoja vacia getLastColumn()=1 pero A1 esta vacia, y ahi debe ir 'id'.
  var lastCol = sheet.getLastColumn();
  if (!lastCol || lastCol < 1) return [];
  var values = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var headers = [];
  values.forEach(function (h) {
    var s = String(h == null ? '' : h).trim();
    if (s) headers.push(s);
  });
  return headers;
}

function _ensureColumns_(sheet, names) {
  var lastCol = sheet.getLastColumn() || 0;
  var headers = _headerRow_(sheet);
  // Recalcular el ancho real por headers: si A1 esta vacia, lastCol=1 engaña
  // (pondria la primera columna en B). El ancho util es el de la fila 1 con texto.
  var anchoUtil = headers.length;
  var ancho = Math.max(lastCol, anchoUtil);
  if (ancho > anchoUtil) {
    // Hay celdas con contenido mas alla de la fila 1: respetar getLastColumn()
    // para no pisar datos. Solo si la fila 1 esta vacia arrancamos en A.
    if (anchoUtil === 0) ancho = Math.max(lastCol - 1, 0);
  }
  lastCol = ancho;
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
  var ss = _spreadsheet_();
  var allCreated = [];
  HOJAS_PERMITIDAS.forEach(function (hoja) {
    var sheet = ss.getSheetByName(hoja);
    if (!sheet) sheet = ss.insertSheet(hoja);
    var created = _ensureColumns_(sheet, ['id', 'pregunta', 'respuesta', 'tema', 'intenciones', 'palabras_clave']);
    if (created.length) allCreated.push(hoja + ': ' + created.join(', '));
  });
  var ui = SpreadsheetApp.getUi();
  ui.alert(allCreated.length
    ? 'Estructura lista.\n' + allCreated.join('\n') + '\n\nCompletá cada hoja (una por tema) y listo: el chat carga todo junto.'
    : 'La estructura ya estaba creada en todas las hojas. Nada que agregar.');
}

function retornarJson(contenido) {
  return ContentService.createTextOutput(JSON.stringify(contenido))
    .setMimeType(ContentService.MimeType.JSON);
}

function retornarJsonRaw_(body) {
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
