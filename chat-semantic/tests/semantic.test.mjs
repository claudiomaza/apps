// Tests del buscador semantico local (Node, sin dependencias): node tests/semantic.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const SC = require('../semantic-core.js');
const kb = JSON.parse(readFileSync(new URL('../knowledge-base.json', import.meta.url), 'utf8'));
const engine = SC.build(kb.documents);
const topId = (q) => (engine.search(q, 3)[0] || {}).item?.id;

// Sin coincidencia literal de palabras clave exactas:
assert.equal(topId('quiero matricularme en una materia'), 'inscripcion-2026', 'matricularme ~ inscribo (sinonimos)');
assert.equal(topId('donde tengo la clase hoy'), 'aula-asignada', 'significado de ubicacion');
assert.equal(topId('cuando rindo la prueba final'), 'evaluaciones-finales', 'rendir/prueba ~ examen');
assert.equal(topId('cuantas veces puedo ausentarme sin perder la regularidad'), 'inasistencias', 'ausentarme ~ faltas');
assert.ok(engine.search('matricularme materia', 3)[0].score > 0.1, 'score positivo por significado');
assert.deepEqual(engine.search('zzzqqq', 3).filter(r => r.score >= 0.35), [], 'ruido no supera umbral');
console.log('chat-semantic core tests: OK (6 assertions)');
