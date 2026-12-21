'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Markup: one global student search field.
assert.match(html,/id="student-search"/,'global student search input exists');
assert.match(html,/id="student-search-results"/,'results container exists');
// Pure matcher extracted and executed.
const start=app.indexOf('function studentSearchMatches(');
assert(start>=0,'studentSearchMatches exists');
const end=app.indexOf('\nfunction ',start+10);
const ctx={};vm.runInNewContext(app.slice(start,end>0?end:app.length)+';globalThis.m=studentSearchMatches;',ctx);
const m=ctx.m;
const students=[
 {id:'99000001',data:{fullName:'Ana Paz',studentId:'99000001'}},
 {id:'99000002',data:{fullName:'Bruno Díaz',studentId:'99000002'}},
 {id:'ESC-7',data:{fullName:'Carla Paz',studentId:'ESC-7'}},
];
assert.deepEqual(m(students,'ana paz').map(s=>s.id),['99000001']);
assert.deepEqual(m(students,'PAZ').map(s=>s.id),['99000001','ESC-7']);
assert.deepEqual(m(students,'99000002').map(s=>s.id),['99000002']);
assert.deepEqual(m(students,'inexistente'),[]);
assert.equal(m(students,'   ').length,3);
assert.equal(m(students,'').length,3);
// Accents-insensitive (Díaz found by diaz).
assert.deepEqual(m(students,'diaz').map(s=>s.id),['99000002']);
// Jump helper + wiring exist and stay local.
assert.match(app,/function jumpToStudent\(/,'jumpToStudent exists');
assert.match(app,/openStudentGradebook\(/,'jump opens the student gradebook');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX global student search (F5)');
