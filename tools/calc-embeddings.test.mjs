// node tools/calc-embeddings.test.mjs
import assert from 'node:assert';
import { pendingDocs, hashOf, DIMENSIONS, MODEL } from './calc-embeddings.mjs';
assert.equal(MODEL, 'Xenova/paraphrase-multilingual-MiniLM-L12-v2');
assert.equal(DIMENSIONS, 384);
const vec = new Array(384).fill(0.1);
const conVector = { id: 'a', pregunta: '¿Cómo me inscribo?', tema: 'Inscripción', intenciones: 'anotarme', palabras_clave: 'inscripcion', embedding: vec };
conVector._hash = hashOf(conVector);
const sinVector = { id: 'b', pregunta: '¿Horario?', tema: 'Horario', intenciones: '', palabras_clave: 'horario' };
const vencido = { id: 'c', pregunta: '¿Aula?', tema: 'Horario', intenciones: '', palabras_clave: 'aula', embedding: vec, _hash: 'viejo' };
const pend = pendingDocs([conVector, sinVector, vencido]);
assert.deepEqual(pend.map(d => d.id), ['b', 'c'], 'faltante + vencido por hash; vigente no');
assert.equal(hashOf({ pregunta: 'Hola', tema: '', intenciones: '', palabras_clave: '' }).length, 64);
console.log('calc-embeddings (pendientes/hash): OK (4 assertions)');
