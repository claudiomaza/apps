// apps-script/Code.gs — Backend OPCIONAL (manual). NO desplegar automaticamente.
// El frontend actual es full frontend (knowledge-base.json). Este backend solo
// sirve si queres que la KB viva en una Google Sheet: devuelve los documentos
// y cachea la respuesta con CacheService (TTL 1 h).
// Deploy (manual, Claudio): pegar en Apps Script, configurar SHEET_ID, desplegar
// como Web App ("Cualquier persona"), y apuntar CONFIG.kbUrl del frontend a la URL /exec.
var SHEET_ID = 'PONER_ID_DE_LA_PLANILLA';
var CACHE_TTL_SECONDS = 3600;
function doGet() {
  var cache = CacheService.getScriptCache();
  var key = 'kb:' + SHEET_ID;
  var cached = cache.get(key);
  if (cached) return _json_(cached);
  var sheet = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var docs = [];
  for (var r = 1; r < values.length; r++) {
    var doc = {};
    headers.forEach(function (h, c) { doc[h] = values[r][c]; });
    if (doc.pregunta) docs.push(doc);
  }
  var payload = JSON.stringify({ version: 1, documents: docs });
  cache.put(key, payload, CACHE_TTL_SECONDS);
  return _json_(payload);
}
function _json_(body) {
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}
// Cache de respuestas por consulta normalizada (si algun dia hubiera backend de busqueda):
// clave = hash de la consulta normalizada, TTL 1 h, sin guardar datos sensibles.
function cacheKeyForQuery_(normalizedQuery) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(normalizedQuery).toLowerCase().trim());
  return 'ans:' + digest.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
