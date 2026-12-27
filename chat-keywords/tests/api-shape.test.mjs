// node tests/api-shape.test.mjs  (desde la raiz del repo)
// Contrato API Apps Script -> documents del frontend (loadKb/extractEmbeddings).
import assert from 'node:assert';
// Simula la respuesta de Code.gs: encabezados normalizados, "_" de control fuera,
// embedding precalculado por documento (semantica).
const apiPayload = {
  version: 1, updated: '2026-12-27T00:00:00.000Z', source: 'Apps Script (hoja: Base)',
  documents: [
    { id:'inscripcion-2026', pregunta:'¿Cómo me inscribo?', respuesta:'Desde el portal.', tema:'Inscripción', intenciones:'anotarme', palabras_clave:'inscripcion', embedding:new Array(384).fill(0.1) },
    { id:'horario-cursada', pregunta:'¿Horario?', respuesta:'18 a 22.', tema:'Horario', intenciones:'', palabras_clave:'horario' }
  ]
};
const docs = apiPayload.documents;
assert.equal(docs.length, 2);
assert.equal(docs[0].pregunta, '¿Cómo me inscribo?');
assert.ok(!('_interno' in docs[0]), 'columnas _ no viajan');
const CONFIG = { embeddingDimensions: 384 };
function extractEmbeddings(list, embObj){
  const out={};
  (list||[]).forEach(d=>{
    if(d && d.id && Array.isArray(d.embedding) && d.embedding.length===CONFIG.embeddingDimensions) out[d.id]=d.embedding;
    else if(d && d.id && embObj && Array.isArray(embObj[d.id]) && embObj[d.id].length===CONFIG.embeddingDimensions) out[d.id]=embObj[d.id];
  });
  return out;
}
const emb = extractEmbeddings(docs, {});
assert.deepEqual(Object.keys(emb), ['inscripcion-2026'], 'solo el doc con vector precalculado');
assert.equal(emb['inscripcion-2026'].length, 384);
// Fallback a embeddings.json por id cuando el doc no trae vector:
const emb2 = extractEmbeddings(docs, { 'horario-cursada': new Array(384).fill(0.2) });
assert.deepEqual(Object.keys(emb2).sort(), ['horario-cursada','inscripcion-2026']);
console.log('api-shape (contrato Apps Script): OK (5 assertions)');
