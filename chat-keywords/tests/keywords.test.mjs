// node tests/keywords.test.mjs  (desde la raiz del repo: node chat-keywords/tests/keywords.test.mjs)
import { createRequire } from 'node:module';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const E = require('../../shared/engines.js');
const kb = JSON.parse(readFileSync(new URL('../knowledge-base.json', import.meta.url),'utf8'));
const kw = E.buildKeyword(kb.documents);
const topId = q => (kw.search(q,3)[0]||{}).item?.id;
assert.equal(topId('inscripcion 2026'),'inscripcion-2026');
assert.equal(topId('Cómo me inscribo?'),'inscripcion-2026');
assert.equal(topId('cuantas faltas puedo tener'),'inasistencias');
assert.equal(topId('a que hora son las clases'),'horario-cursada');
assert.deepEqual(kw.search('zzzqqq nada',3),[]);
console.log('chat-keywords (BM25): OK (5 assertions)');
