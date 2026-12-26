/* chat-semantic · semantic-core.js — Busqueda semantica liviana 100% local.
   Hibrido TF-IDF en memoria: tokens normalizados (stemming simple),
   grupos de sinonimos ES y trigramas de caracteres. Cosine similarity.
   Es el fallback offline del motor neuronal (Transformers.js + Orama):
   si el modelo no descarga, la app sigue buscando por significado.
   UMD: navegador (window.SemanticCore) y Node (tests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SemanticCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function normalizeText(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function stem(t) {
    if (t.length <= 3) return t;
    if (t.length > 6 && /(me|se|te)$/.test(t)) t = t.slice(0, -2);
    if (t.length > 4 && /(ar|er|ir)$/.test(t)) t = t.slice(0, -2);
    if (t.length > 4 && t.endsWith('es')) t = t.slice(0, -2);
    else if (t.length > 3 && t.endsWith('s')) t = t.slice(0, -1);
    return t;
  }
  // Grupos de sinonimos: todos expanden al mismo token canonico syn_<i>.
  var SYNONYM_GROUPS = [
    ['inscripcion', 'inscribir', 'matricular', 'anotar', 'registrar'],
    ['horario', 'cronograma', 'turno', 'momento'],
    ['aula', 'salon', 'clase'],
    ['nota', 'calificacion', 'puntaje', 'rendimiento'],
    ['evaluacion', 'examen', 'prueba', 'rendir', 'control'],
    ['ausencia', 'falta', 'faltar', 'inasistencia'],
    ['material', 'apunte', 'bibliografia', 'lectura'],
    ['docente', 'profesor', 'maestro'],
    ['estudiante', 'alumno', 'alumna'],
    ['fecha', 'plazo', 'vencimiento', 'cierre', 'limite'],
    ['lugar', 'ubicacion', 'direccion', 'donde'],
    ['entrega', 'trabajo', 'practico']
  ];
  var SYN_INDEX = new Map();
  SYNONYM_GROUPS.forEach(function (g, gi) {
    g.forEach(function (w) { SYN_INDEX.set(stem(normalizeText(w)), 'syn_' + gi); });
  });
  function tokens(text) {
    var m = normalizeText(text).match(/[a-z0-9]+/g) || [];
    var out = [];
    m.forEach(function (w) {
      var st = stem(w);
      if (st.length >= 2) out.push(st);
      var syn = SYN_INDEX.get(st) || SYN_INDEX.get(w);
      if (syn) out.push(syn);
    });
    return out;
  }
  function charGrams(text) {
    var t = ' ' + normalizeText(text).replace(/[^a-z0-9 ]/g, ' ') + ' ';
    var out = [];
    for (var i = 0; i + 3 <= t.length; i++) { var g = t.slice(i, i + 3); if (g.trim()) out.push('c:' + g); }
    return out;
  }
  function vectorize(text, opts) {
    opts = opts || {};
    var vec = new Map();
    tokens(text).forEach(function (t) { vec.set(t, (vec.get(t) || 0) + 1); });
    if (opts.charGrams !== false) charGrams(text).forEach(function (g) { vec.set(g, (vec.get(g) || 0) + 0.35); });
    return vec;
  }
  function cosine(a, b) {
    var dot = 0, na = 0, nb = 0;
    a.forEach(function (v, k) { na += v * v; if (b.has(k)) dot += v * b.get(k); });
    b.forEach(function (v) { nb += v * v; });
    return (na && nb) ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }
  var INCLUDE = ['pregunta', 'tema', 'intenciones', 'palabras_clave'];
  function docText(doc) {
    var parts = [];
    Object.keys(doc).forEach(function (k) {
      if (k.charAt(0) === '_') return;
      if (INCLUDE.indexOf(k.trim().toLowerCase()) >= 0 && doc[k]) parts.push(String(doc[k]));
    });
    return parts.join('. ') || String(doc.pregunta || '');
  }
  function build(docs) {
    var vectors = docs.map(function (d) { return vectorize(docText(d)); });
    return {
      docs: docs, vectors: vectors,
      search: function (query, limit) {
        limit = limit || 3;
        var qv = vectorize(query);
        return docs.map(function (d, i) {
          return { index: i, item: d, score: Math.round(cosine(qv, vectors[i]) * 1000) / 1000 };
        }).filter(function (r) { return r.score > 0; })
          .sort(function (a, b) { return b.score - a.score; }).slice(0, limit);
      }
    };
  }
  return { normalizeText: normalizeText, stem: stem, tokens: tokens, vectorize: vectorize, cosine: cosine, build: build, SYNONYM_GROUPS: SYNONYM_GROUPS };
});
