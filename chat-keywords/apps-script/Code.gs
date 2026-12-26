// apps-script/Code.gs — Backend OPCIONAL (manual). NO desplegar automaticamente.
// Sirve la KB desde la Sheet y opcionalmente busca por keywords (BM25 simple en GAS).
// La app en Pages no lo necesita: apunta a knowledge-base.json hasta que configures backendUrl.
var SHEET_ID = 'PONER_ID_DE_LA_PLANILLA';
var CACHE_TTL_SECONDS = 3600;
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.mode === 'search' && p.q) return _search_(p.q);
  var cache = CacheService.getScriptCache();
  var key = 'kb:' + SHEET_ID;
  var cached = cache.get(key);
  if (cached) return _json_(cached);
  var docs = _docs_();
  var payload = JSON.stringify({ version: 1, documents: docs });
  cache.put(key, payload, CACHE_TTL_SECONDS);
  return _json_(payload);
}
function _docs_() {
  var sheet = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var docs = [];
  for (var r = 1; r < values.length; r++) {
    var doc = {};
    headers.forEach(function (h, c) { if (!h.startsWith('_')) doc[h] = values[r][c]; });
    if (doc.pregunta) docs.push(doc);
  }
  return docs;
}
function _search_(q) {
  var cache = CacheService.getScriptCache();
  var ckey = 'ans:' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(q).toLowerCase().trim()).map(function(b){return ('0'+(b&255).toString(16)).slice(-2);}).join('');
  var hit = cache.get(ckey);
  if (hit) return _json_(hit);
  var docs = _docs_();
  var needle = String(q).toLowerCase();
  var results = docs.map(function (d) {
    var hay = [d.pregunta, d.intenciones, d.palabras_clave, d.tema].join(' ').toLowerCase();
    var score = hay.indexOf(needle) >= 0 ? 2 : needle.split(/\s+/).filter(function(w){ return w && hay.indexOf(w)>=0; }).length;
    return { id: d.id, pregunta: d.pregunta, item: d, score: score };
  }).filter(function (r) { return r.score > 0; }).sort(function (a,b){ return b.score-a.score; }).slice(0,4);
  var payload = JSON.stringify({ results: results });
  cache.put(ckey, payload, CACHE_TTL_SECONDS);
  return _json_(payload);
}
function _json_(body) { return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON); }
// Deploy manual (Claudio): pegar, configurar SHEET_ID, desplegar como Web App,
// y recien ahi poner CONFIG.backendUrl en el frontend. El agente NO lo despliega.
