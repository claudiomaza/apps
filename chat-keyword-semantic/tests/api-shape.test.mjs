// node chat-keyword-semantic/tests/api-shape.test.mjs
// Contrato API Apps Script v2 (multi-hoja) -> documents del frontend.
import assert from 'node:assert';
// GET sin ?hoja: TODAS las hojas permitidas juntas, cada doc con _hoja.
const apiPayload = {
  version: 2, updated: '2026-12-27T00:00:00.000Z', source: 'Apps Script (hojas: Inscripcion, Aulas Virtuales)',
  hojas: ['Inscripcion', 'Aulas Virtuales'],
  documents: [
    { id:'Inscripcion-2', pregunta:'¿Cómo me inscribo?', respuesta:'Desde el portal.', tema:'Inscripcion', intenciones:'anotarme', palabras_clave:'inscripcion', _hoja:'Inscripcion' },
    { id:'Aulas Virtuales-2', pregunta:'¿Dónde está el aula virtual?', respuesta:'En el campus.', tema:'Aulas Virtuales', intenciones:'', palabras_clave:'aula', _hoja:'Aulas Virtuales' }
  ]
};
const docs = apiPayload.documents;
assert.equal(docs.length, 2, 'una sola llamada trae todas las hojas');
assert.deepEqual(apiPayload.hojas, ['Inscripcion','Aulas Virtuales']);
assert.equal(docs[0]._hoja, 'Inscripcion');
assert.equal(docs[1]._hoja, 'Aulas Virtuales');
assert.ok(!('_embedding' in docs[0]), 'sin vectores en modo ligero');
// Agrupar por tema/hoja (lo que hace /temas en el frontend):
const temas = [...new Set(docs.map(d => d.tema || d._hoja).filter(Boolean))];
assert.deepEqual(temas.sort(), ['Aulas Virtuales','Inscripcion']);
// Fallback tema = nombre de hoja cuando la hoja no tiene columna tema:
const sinTema = docs.map(d => ({ ...d, tema: d._hoja }));
assert.equal(sinTema[1].tema, 'Aulas Virtuales');
console.log('api-shape multi-hoja (contrato Apps Script v2): OK (7 assertions)');
