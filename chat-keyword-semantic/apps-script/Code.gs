// apps-script/Code.gs — Backend OPCIONAL (manual). NO desplegar automaticamente.
//
// LIMITACION REAL (importante): la libreria neuronal de Drive (Transformers.js + ONNX/WASM
// con Xenova/paraphrase-multilingual-MiniLM-L12-v2) NO puede correr dentro de Apps Script:
// GAS usa V8 sin el runtime ONNX/WASM pesado, con limites de memoria/tiempo y sin GPU.
// Por eso en GAS la "libreria de IA" viable es una busqueda VECTORIAL pura en JS:
//   - embeddings precomputados en el repo (embeddings.json, generados en el navegador/VM1),
//   - cosine similarity implementada aca (sin dependencias),
//   - CacheService por consulta normalizada (TTL 1 h, sin datos sensibles).
// El frontend sigue siendo el motor principal (hibrido local); este backend solo actua
// como respaldo compartido si lo activas con CONFIG.backendUrl.
//
// Deploy manual (Claudio): pegar, cargar EMBEDDINGS (ver abajo), desplegar como Web App.
// El agente NO lo despliega.
var SHEET_ID = 'PONER_ID_DE_LA_PLANILLA';
var EMBEDDINGS_JSON = '{}'; // {"id": [384 floats,...]} — pegar el contenido de embeddings.json
var CACHE_TTL_SECONDS = 3600;
var EMB_DIM = 384;
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.mode === 'search' && p.q && p.emb) return _searchWithEmbedding_(p.q, p.emb);
  if (p.mode === 'search' && p.q) return _searchLocal_(p.q);
  var cache = CacheService.getScriptCache();
  var key = 'kb:' + SHEET_ID;
  var cached = cache.get(key);
  if (cached) return _json_(cached);
  var payload = JSON.stringify({ version: 1, documents: _docs_() });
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
function _cosine_(a, b) {
  var dot = 0, na = 0, nb = 0, n = Math.min(a.length, b.length);
  for (var i = 0; i < n; i++) { dot += a[i]*b[i]; na += a[i]*a[i]; nb += b[i]*b[i]; }
  return (na && nb) ? dot / (Math.sqrt(na)*Math.sqrt(nb)) : 0;
}
function _searchWithEmbedding_(q, embParam) {
  var cache = CacheService.getScriptCache();
  var ckey = 'ansemb:' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(q).toLowerCase().trim()).map(function(b){return ('0'+(b&255).toString(16)).slice(-2);}).join('');
  var hit = cache.get(ckey);
  if (hit) return _json_(hit);
  var qEmb;
  try { qEmb = JSON.parse(embParam); } catch (err) { return _json_(JSON.stringify({ results: [] })); }
  if (!Array.isArray(qEmb) || qEmb.length !== EMB_DIM) return _json_(JSON.stringify({ results: [] }));
  var embs = JSON.parse(EMBEDDINGS_JSON || '{}');
  var docs = _docs_();
  var results = docs.map(function (d) {
    var vec = embs[d.id] || [];
    return { id: d.id, pregunta: d.pregunta, item: d, score: Math.round(_cosine_(qEmb, vec)*1000)/1000 };
  }).filter(function (r) { return r.score > 0; }).sort(function (a,b){ return b.score-a.score; }).slice(0,4);
  var payload = JSON.stringify({ results: results });
  cache.put(ckey, payload, CACHE_TTL_SECONDS);
  return _json_(payload);
}
function _searchLocal_(q) {
  // Sin embedding del cliente: match textual simple (el frontend ya hizo el hibrido local).
  var needle = String(q).toLowerCase();
  var results = _docs_().map(function (d) {
    var hay = [d.pregunta, d.intenciones, d.palabras_clave, d.tema].join(' ').toLowerCase();
    return { id: d.id, pregunta: d.pregunta, item: d, score: hay.indexOf(needle)>=0?2:needle.split(/\s+/).filter(function(w){return w&&hay.indexOf(w)>=0;}).length };
  }).filter(function (r) { return r.score > 0; }).sort(function (a,b){ return b.score-a.score; }).slice(0,4);
  return _json_(JSON.stringify({ results: results }));
}
function _json_(body) { return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON); }
