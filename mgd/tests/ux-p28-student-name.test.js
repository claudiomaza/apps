'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// P28: studentName(id) debe resolver con studentId NUMBER (Sheets) contra
// student.id string; antes devolvia '—' en el resumen de Hoy.
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
assert.match(app,/studentName=id=>live\('student'\)\.find\(x=>String\(x\.id\)===String\(id\)\)\?\.data\.fullName\|\|'—'/,'studentName coerces both sides');
assert.doesNotMatch(app,/studentName=id=>live\('student'\)\.find\(x=>x\.id===id\)/,'no strict studentName lookup');
// Comportamiento: replica minima de la funcion con el mapa real de live('student')
const live=type=>type==='student'?[{id:'41000009',data:{fullName:'Facundo Demo Vega'}},{id:'S1',data:{fullName:'Ana García'}}]:[];
const studentName=id=>live('student').find(x=>String(x.id)===String(id))?.data.fullName||'—';
assert.equal(studentName(41000009),'Facundo Demo Vega','numeric id resolves name');
assert.equal(studentName('41000009'),'Facundo Demo Vega','string id resolves name');
assert.equal(studentName('S1'),'Ana García','string non-numeric id still works');
assert.equal(studentName(99999999),'—','unknown id falls back');
console.log('PASS: UX P28 studentName numeric coercion');
