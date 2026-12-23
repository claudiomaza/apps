'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// P29: getOne('student', id) debe resolver con id NUMBER (desde un studentId
// de Sheets) contra student.id string; el resto de tipos sigue estricto.
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
assert.match(app,/function getOne\(type,id\)\{return live\(type\)\.find\(r=>type==='student'\?String\(r\.id\)===String\(id\):r\.id===id\);?\}/,'getOne coerces student ids only');
assert.doesNotMatch(app,/function getOne\(type,id\)\{return live\(type\)\.find\(r=>r\.id===id\);?\}/,'no unbounded strict getOne');
// Comportamiento: replica minima con el mapa real de live()
const data={
  student:[{id:'41000009',data:{fullName:'Facundo Demo Vega'}},{id:'S1',data:{fullName:'Ana García'}}],
  assessment:[{id:'eval-1',data:{name:'Parcial'}}],
};
const live=type=>data[type]||[];
const getOne=(type,id)=>live(type).find(r=>type==='student'?String(r.id)===String(id):r.id===id);
assert.equal(getOne('student',41000009)?.data.fullName,'Facundo Demo Vega','numeric student id resolves');
assert.equal(getOne('student','41000009')?.data.fullName,'Facundo Demo Vega','string student id resolves');
assert.equal(getOne('student','S1')?.data.fullName,'Ana García','non-numeric student id still works');
assert.equal(getOne('student',99999999),undefined,'unknown student id still undefined');
assert.equal(getOne('assessment','eval-1')?.id,'eval-1','non-student lookup unchanged');
assert.equal(getOne('assessment',undefined),undefined,'non-student undefined id unchanged');
console.log('PASS: UX P29 getOne student numeric coercion');
