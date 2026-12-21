'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// Extract the human-error table + translator from app.js and execute them.
const start=app.indexOf('const ERROR_MESSAGES=');
assert(start>=0,'ERROR_MESSAGES table exists in app.js');
const end=app.indexOf('function humanErrorMessage',start);
assert(end>start,'humanErrorMessage function exists after the table');
const fnEnd=app.indexOf('\nfunction ',end+10);
const snippet=app.slice(start,fnEnd>0?fnEnd:app.length);
const ctx={};vm.runInNewContext(snippet+';globalThis.humanErrorMessage=humanErrorMessage;globalThis.ERROR_MESSAGES=ERROR_MESSAGES;',ctx);
const h=ctx.humanErrorMessage;
assert.equal(typeof h,'function','humanErrorMessage is a function');
// Backend codes that leaked raw to users become plain-language guidance.
assert.match(h('DATA_CONFLICT'),/cambi/);           // changed remotely
assert.match(h('RECORD_PARENT_DELETED'),/ya no existe|no está/); // parent gone
assert.match(h('RECORD_HAS_DEPENDENTS'),/vinculad/);
assert.match(h('RECORD_IN_TRASH'),/papelera/);
assert.match(h('GRADE_REQUIRES_PRESENT_ATTENDANCE'),/Presente|presente/);
assert.match(h('ATTENDANCE_MEMBERSHIP_REQUIRED'),/grupo|clase/);
assert.match(h('OBSERVATION_MEMBERSHIP_REQUIRED'),/grupo|clase/);
assert.match(h('SESSION_EXPIRED'),/sesi/);
assert.match(h('UNAUTHORIZED'),/sesi|permiso/);
assert.match(h('INVALID_CREDENTIALS'),/Usuario o contraseña/);
assert.match(h('BUSY_RETRY'),/Reintent/);
assert.match(h('DUPLICATE_ATTENDANCE'),/(duplicad|Ya hay)/);
assert.match(h('WEIGHT_REMAINDER'),/100%/);
// Already-human messages pass through untouched.
assert.equal(h('El peso no puede superar el 100%. Ajustá la distribución entre instancias.'),'El peso no puede superar el 100%. Ajustá la distribución entre instancias.');
assert.equal(h('No se pudieron cargar docentes'),'No se pudieron cargar docentes');
// Unknown codes and empty input get a safe generic message, never the raw code.
assert.doesNotMatch(h('SOME_NEW_BACKEND_CODE'),/SOME_NEW_BACKEND_CODE/);
assert.match(h('SOME_NEW_BACKEND_CODE'),/No se pudo completar/);
assert.match(h(''),/No se pudo completar/);
assert.match(h(undefined),/No se pudo completar/);
// Error objects are accepted too.
assert.match(h(new Error('DATA_CONFLICT')),/cambi/);
// apiRequest normalizes backend codes through the translator.
assert.match(app,/throw Error\(humanErrorMessage\(d\.error\)\)/,'apiRequest throws the human message for backend codes');
// No timer-based network sync was introduced (quota guard).
assert.doesNotMatch(app,/setInterval\([^)]*syncStagedChanges/,'no interval sync');
console.log('PASS: UX backend errors are humanized centrally (U1)');
