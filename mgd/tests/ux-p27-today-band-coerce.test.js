'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// P27: todayBandItems con studentId NUMBER (Sheets) debe resolver el nombre
// desde el mapa {studentId string -> nombre} y etiquetar con el id string.
const start=app.indexOf('function todayBandItems(');
const end=app.indexOf('function contextSessionItems(',start);
assert(end>start,'band helpers contiguous');
const gStart=app.indexOf('function gradeIsPendingStatus(');
assert(gStart>=0,'gradeIsPendingStatus exists');
const gEnd=app.indexOf('\n',gStart);
const ctx={};vm.runInNewContext(app.slice(gStart,gEnd)+'\n'+app.slice(start,end)+';globalThis.f=todayBandItems;',ctx);
const A=(id,stu,status,date)=>({type:'attendance',id,data:{studentId:stu,status,date,schoolId:'SC',subjectId:'M',courseId:'C',divisionId:'D'}});
const G=(id,stu,st,att,date)=>({type:'grade',id,data:{studentId:stu,status:st,attendanceId:att||'',gradeDate:date||'2026-03-10'}});
// Caso real: Sheets devuelve NUMBER 41000009; el mapa de nombres usa string.
const names={'41000009':'Facundo Demo Vega'};
let items=ctx.f({students:names,attendances:[A('a1',41000009,'absent','2026-03-02'),A('a2',41000009,'absent','2026-03-03'),A('a3',41000009,'absent','2026-03-04')],grades:[],asOfISO:'2026-03-10'});
assert.equal(items.length,1,'numeric absences group');
assert.equal(items[0].kind,'absences');
assert.equal(items[0].studentId,'41000009','absences studentId stringified');
assert.match(items[0].label,/Facundo Demo Vega/,'absences label resolves name');
assert.match(items[0].label,/3 ausencias/);
items=ctx.f({students:names,attendances:[],grades:[G('g1',41000009,'pending','','2026-03-01')],asOfISO:'2026-03-10'});
assert.equal(items.length,1,'numeric pending grade');
assert.equal(items[0].studentId,'41000009','pending studentId stringified');
assert.match(items[0].label,/Facundo Demo Vega/,'pending label resolves name');
// String path sigue funcionando (regresion P1)
items=ctx.f({students:{S1:'Ana García'},attendances:[A('a1','S1','absent','2026-03-02'),A('a2','S1','absent','2026-03-03'),A('a3','S1','absent','2026-03-04')],grades:[],asOfISO:'2026-03-10'});
assert.equal(items.length,1);
assert.match(items[0].label,/Ana García/);
console.log('PASS: UX P27 today band numeric studentId coercion');
