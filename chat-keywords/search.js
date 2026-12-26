/* chat-keywords · search.js — Busqueda por palabras clave con indice invertido.
   UMD: funciona en navegador (window.KeywordSearch) y en Node (tests).
   Normaliza acentos/minusculas, quita stopwords ES, stemming simple
   (plurales, infinitivos y reflexivos) y rankea con IDF x peso de campo. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KeywordSearch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var STOP = {};
  ('el la los las un una unos unas de del en a al que es se lo le les mi tu su me te nos con por para como ' +
   'cuando donde cuanto cuanta cuantos cuantas hay y o u ni pero si no ya tambien muy mas yo el ella nosotros').split(' ').forEach(function (w) { STOP[w] = 1; });

  function normalizeText(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function stem(t) {
    var suf;
    if (t.length <= 3) return t;
    if (t.length > 6 && /(me|se|te)$/.test(t)) t = t.slice(0, -2); // inscribirme -> inscribir
    var verb = ['ando', 'iendo', 'ados', 'adas', 'idos', 'idas', 'ado', 'ada', 'ido', 'ida'];
    for (var i = 0; i < verb.length; i++) { suf = verb[i]; if (t.endsWith(suf) && t.length - suf.length >= 3) return t.slice(0, -suf.length); }
    if (t.length > 4 && /(ar|er|ir)$/.test(t)) t = t.slice(0, -2);
    if (t.length > 4 && t.endsWith('es')) t = t.slice(0, -2);
    else if (t.length > 3 && t.endsWith('s')) t = t.slice(0, -1);
    return t;
  }
  function tokenize(text) {
    var m = normalizeText(text).match(/[a-z0-9]+/g) || [];
    return m.filter(function (w) { return !STOP[w]; }).map(stem).filter(function (w) { return w.length >= 2; });
  }
  var DEFAULT_FIELDS = { pregunta: 3, intenciones: 2.5, palabras_clave: 2, tema: 1.5 };

  function buildIndex(docs, fields) {
    fields = fields || DEFAULT_FIELDS;
    var index = new Map(), df = new Map();
    docs.forEach(function (doc, idx) {
      var seen = new Set();
      Object.keys(fields).forEach(function (field) {
        var val = String(doc[field] == null ? '' : doc[field]);
        if (field.charAt(0) === '_') return;
        tokenize(val).forEach(function (tok) {
          if (!index.has(tok)) index.set(tok, new Map());
          var post = index.get(tok);
          post.set(idx, (post.get(idx) || 0) + fields[field]);
          seen.add(tok);
        });
      });
      seen.forEach(function (t) { df.set(t, (df.get(t) || 0) + 1); });
    });
    var n = docs.length || 1;
    return {
      docs: docs, index: index, fields: fields, size: n,
      idf: function (tok) { var d = df.get(tok) || 0; return Math.log(1 + n / (1 + d)) + 0.1; }
    };
  }

  function search(engine, query, limit) {
    limit = limit || 3;
    if (!engine || !query || !String(query).trim()) return [];
    var terms = Array.from(new Set(tokenize(query)));
    if (!terms.length) return [];
    var scores = new Map();
    terms.forEach(function (tok) {
      var post = engine.index.get(tok); if (!post) return;
      var idf = engine.idf(tok);
      post.forEach(function (w, idx) { scores.set(idx, (scores.get(idx) || 0) + idf * w); });
    });
    // Bonificacion por frase exacta normalizada en pregunta/intenciones
    var phrase = normalizeText(query).trim();
    if (phrase.length >= 4) {
      engine.docs.forEach(function (doc, idx) {
        var hay = normalizeText((doc.pregunta || '') + ' ' + (doc.intenciones || ''));
        if (hay.indexOf(phrase) >= 0) scores.set(idx, (scores.get(idx) || 0) + 5);
      });
    }
    return Array.from(scores.entries())
      .map(function (e) { return { index: e[0], item: engine.docs[e[0]], score: Math.round(e[1] * 1000) / 1000, matchedTerms: terms }; })
      .filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, limit);
  }
  return { normalizeText: normalizeText, stem: stem, tokenize: tokenize, buildIndex: buildIndex, search: search, DEFAULT_FIELDS: DEFAULT_FIELDS };
});
