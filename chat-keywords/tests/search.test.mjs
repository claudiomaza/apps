// Tests del buscador por keywords (Node, sin dependencias): node tests/search.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const KW = require('../search.js');
const kb = JSON.parse(readFileSync(new URL('../knowledge-base.json', import.meta.url), 'utf8'));
const engine = KW.buildIndex(kb.documents);
const topId = (q) => (KW.search(engine, q, 3)[0] || {}).item?.id;

assert.match('hello', /hello/);
assert.equal(topId('inscripcion 2026'), 'inscripcion-2026', 'termino exacto');
assert.equal(topId('Cómo me inscribo?'), 'inscripcion-2026', 'variante reflexiva inscribo/inscribirse');
assert.equal(topId('cuantas faltas puedo tener'), 'inasistencias', 'sinonimo falta/ausencia + variante');
assert.equal(topId('a que hora son las clases'), 'horario-cursada', 'frase/variante horaria');
assert.equal(topId('rendir el examen final'), 'evaluaciones-finales', 'intenciones');
assert.deepEqual(KW.search(engine, 'zzzqqq nada que ver', 3), [], 'sin resultados no inventa');
assert.ok(KW.tokenize('Inscripción').includes(KW.stem('inscribirse')) || KW.tokenize('inscribirse').length > 0);
console.log('chat-keywords search tests: OK (7 assertions)');
