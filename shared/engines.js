/* shared/engines.js — Motores de busqueda compartidos por ambos productos.
   UMD (navegador + Node para tests). Sin red, sin timers.
   - KeywordEngine: indice invertido + BM25 (keywords)
   - SemanticLocal: TF-IDF + sinonimos ES + trigramas + cosine (fallback local)
   - Hybrid: fusion RRF de keywords + semantico local, con bonus de embedding
     coseno si la KB trae embeddings precomputados (embeddings.json). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChatEngines = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var STOP = {};
  ('el la los las un una unos unas de del en a al que es se lo le les mi tu su me te nos con por para como cuando donde cuanto cuanta cuantos cuantas hay y o u ni pero si no ya tambien muy mas yo ella nosotros').split(' ').forEach(function (w) { STOP[w] = 1; });
  function normalizeText(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function stem(t) {
    if (t.length <= 3) return t;
    if (t.length > 6 && /(me|se|te)$/.test(t)) t = t.slice(0, -2);
    if (t.length > 4 && /(ar|er|ir)$/.test(t)) t = t.slice(0, -2);
    if (t.length > 4 && t.endsWith('es')) t = t.slice(0, -2);
    else if (t.length > 3 && t.endsWith('s')) t = t.slice(0, -1);
    return t;
  }
  function tokenize(text) {
    var m = normalizeText(text).match(/[a-z0-9]+/g) || [];
    return m.filter(function (w) { return !STOP[w]; }).map(stem).filter(function (w) { return w.length >= 2; });
  }
  var FIELDS = { pregunta: 3, intenciones: 2.5, palabras_clave: 2, tema: 1.5 };
  function searchableText(doc) {
    var parts = [];
    Object.keys(doc).forEach(function (k) {
      if (k.charAt(0) === '_') return;
      if (Object.prototype.hasOwnProperty.call(FIELDS, k.trim().toLowerCase()) && doc[k]) parts.push(String(doc[k]));
    });
    return parts.join('. ') || String(doc.pregunta || '');
  }

  /* -------- KeywordEngine (BM25) -------- */
  function buildKeyword(docs) {
    var index = new Map(), df = new Map(), dl = [];
    docs.forEach(function (doc, idx) {
      var len = 0, seen = new Set();
      Object.keys(FIELDS).forEach(function (field) {
        tokenize(String(doc[field] == null ? '' : doc[field])).forEach(function (tok) {
          len++;
          if (!index.has(tok)) index.set(tok, new Map());
          var post = index.get(tok);
          post.set(idx, (post.get(idx) || 0) + FIELDS[field]);
          seen.add(tok);
        });
      });
      dl.push(len); seen.forEach(function (t) { df.set(t, (df.get(t) || 0) + 1); });
    });
    var n = docs.length || 1, avgdl = dl.reduce(function (a, b) { return a + b; }, 0) / n || 1;
    var k1 = 1.5, b = 0.75;
    return {
      docs: docs, index: index, dl: dl, avgdl: avgdl, n: n,
      search: function (query, limit) {
        limit = limit || 3;
        var terms = Array.from(new Set(tokenize(query)));
        if (!terms.length) return [];
        var scores = new Map();
        terms.forEach(function (tok) {
          var post = index.get(tok); if (!post) return;
          var dft = df.get(tok) || 0;
          var idf = Math.log(1 + (n - dft + 0.5) / (dft + 0.5)) + 0.1;
          post.forEach(function (w, idx) {
            var tf = w;
            var denom = tf + k1 * (1 - b + b * (dl[idx] / avgdl));
            scores.set(idx, (scores.get(idx) || 0) + idf * (tf * (k1 + 1)) / denom);
          });
        });
        var phrase = normalizeText(query).trim();
        if (phrase.length >= 4) docs.forEach(function (doc, idx) {
          var hay = normalizeText((doc.pregunta || '') + ' ' + (doc.intenciones || ''));
          if (hay.indexOf(phrase) >= 0) scores.set(idx, (scores.get(idx) || 0) + 5);
        });
        return Array.from(scores.entries()).map(function (e) {
          return { index: e[0], item: docs[e[0]], score: Math.round(e[1] * 1000) / 1000 };
        }).filter(function (r) { return r.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, limit);
      }
    };
  }

  /* -------- SemanticLocal (TF-IDF + sinonimos + trigramas) -------- */
  var SYNONYM_GROUPS = [
    ['inscripcion', 'inscribir', 'matricular', 'anotar', 'registrar'],
    ['horario', 'cronograma', 'turno', 'momento'],
    ['aula', 'salon', 'clase'],
    ['nota', 'calificacion', 'puntaje', 'rendimiento'],
    ['evaluacion', 'examen', 'prueba', 'rendir', 'control'],
    ['ausencia', 'falta', 'faltar', 'inasistencia', 'ausentar'],
    ['material', 'apunte', 'bibliografia', 'lectura'],
    ['docente', 'profesor', 'maestro'],
    ['estudiante', 'alumno', 'alumna'],
    ['fecha', 'plazo', 'vencimiento', 'cierre', 'limite'],
    ['lugar', 'ubicacion', 'direccion'],
    ['entrega', 'trabajo', 'practico']
  ];
  var SYN_INDEX = new Map();
  SYNONYM_GROUPS.forEach(function (g, gi) { g.forEach(function (w) { SYN_INDEX.set(stem(normalizeText(w)), 'syn_' + gi); }); });
  function tokens(text) {
    var m = normalizeText(text).match(/[a-z0-9]+/g) || [], out = [];
    m.forEach(function (w) {
      var st = stem(w);
      if (st.length >= 2) out.push(st);
      var syn = SYN_INDEX.get(st) || SYN_INDEX.get(w);
      if (syn) out.push(syn);
    });
    return out;
  }
  function charGrams(text) {
    var t = ' ' + normalizeText(text).replace(/[^a-z0-9 ]/g, ' ') + ' ', out = [];
    for (var i = 0; i + 3 <= t.length; i++) { var g = t.slice(i, i + 3); if (g.trim()) out.push('c:' + g); }
    return out;
  }
  function vectorize(text) {
    var vec = new Map();
    tokens(text).forEach(function (t) { vec.set(t, (vec.get(t) || 0) + 1); });
    charGrams(text).forEach(function (g) { vec.set(g, (vec.get(g) || 0) + 0.35); });
    return vec;
  }
  function cosineVec(a, b) {
    var dot = 0, na = 0, nb = 0;
    a.forEach(function (v, k) { na += v * v; if (b.has(k)) dot += v * b.get(k); });
    b.forEach(function (v) { nb += v * v; });
    return (na && nb) ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }
  function cosineArr(a, b) {
    var dot = 0, na = 0, nb = 0, n = Math.min(a.length, b.length);
    for (var i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    return (na && nb) ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }
  function buildSemanticLocal(docs) {
    var vectors = docs.map(function (d) { return vectorize(searchableText(d)); });
    return {
      docs: docs, vectors: vectors,
      search: function (query, limit) {
        limit = limit || 3;
        var qv = vectorize(query);
        return docs.map(function (d, i) {
          return { index: i, item: d, score: Math.round(cosineVec(qv, vectors[i]) * 1000) / 1000 };
        }).filter(function (r) { return r.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, limit);
      }
    };
  }

  /* -------- Hybrid (RRF keywords + semanticLocal + embedding opcional) -------- */
  function buildHybrid(docs, embeddings) {
    embeddings = embeddings || {};
    var kw = buildKeyword(docs), sem = buildSemanticLocal(docs);
    var embList = docs.map(function (d) { return embeddings[d.id] || null; });
    var hasEmb = embList.some(Boolean);
    return {
      docs: docs, kw: kw, sem: sem, hasEmbeddings: hasEmb,
      search: function (query, limit, queryEmbedding) {
        limit = limit || 3;
        var rank = new Map();
        function fuse(list, weight) {
          list.forEach(function (r, pos) { rank.set(r.index, (rank.get(r.index) || 0) + weight / (60 + pos + 1)); });
        }
        fuse(kw.search(query, Math.max(limit * 4, 10)), 1.0);
        fuse(sem.search(query, Math.max(limit * 4, 10)), 1.0);
        if (hasEmb && queryEmbedding && queryEmbedding.length) {
          var emb = docs.map(function (d, i) { return { index: i, item: d, score: cosineArr(queryEmbedding, embList[i] || []) }; })
            .filter(function (r) { return r.score > 0; }).sort(function (a, b) { return b.score - a.score; }).slice(0, Math.max(limit * 4, 10));
          fuse(emb, 1.2);
        }
        return Array.from(rank.entries()).map(function (e) {
          return { index: e[0], item: docs[e[0]], score: Math.round(e[1] * 100000) / 100000 };
        }).sort(function (a, b) { return b.score - a.score; }).slice(0, limit);
      }
    };
  }
  return {
    normalizeText: normalizeText, stem: stem, tokenize: tokenize, searchableText: searchableText,
    buildKeyword: buildKeyword, buildSemanticLocal: buildSemanticLocal, buildHybrid: buildHybrid,
    cosineVec: cosineVec, cosineArr: cosineArr, FIELDS: FIELDS, SYNONYM_GROUPS: SYNONYM_GROUPS
  };
});
