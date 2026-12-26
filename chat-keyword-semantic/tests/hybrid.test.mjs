// node chat-keyword-semantic/tests/hybrid.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const E = require('../../shared/engines.js');
const kb = JSON.parse(readFileSync(new URL('../knowledge-base.json', import.meta.url),'utf8'));
const hy = E.buildHybrid(kb.documents, {});
const topId = q => (hy.search(q,3)[0]||{}).item?.id;
assert.equal(topId('quiero matricularme en una materia'),'inscripcion-2026','sinonimo ~ semantico local');
assert.equal(topId('donde tengo la clase hoy'),'aula-asignada');
assert.equal(topId('cuando rindo la prueba final'),'evaluaciones-finales');
assert.equal(topId('inscripcion 2026'),'inscripcion-2026','keywords sigue mandando cuando hay match exacto');
const recall3 = q => hy.search(q,3).map(r=>r.item.id);
assert.ok(recall3('quiero matricularme').includes('inscripcion-2026'),'recall@3');
console.log('chat-keyword-semantic (hibrido): OK (5 assertions)');
