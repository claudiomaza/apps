const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// P25: el handler de [data-mark-absent] asignaba
// row.dataset.draft||row.dataset.status==='absent' como clase (el draft
// string 'absent' quedaba como clase en vez de 'warning') y el boton
// quedaba re-habilitable con texto 'Marcar ausente' aun con draft absent.
const h=pick(app,"$('#attendance-list').addEventListener('click'","$('#save-attendance-session').onclick");
assert.match(h,/\(row\.dataset\.draft\|\|row\.dataset\.status\)==='absent'\?'warning':''/,'className uses warning when draft/status absent');
assert.match(h,/b\.disabled=row\.dataset\.draft==='absent'\|\|row\.dataset\.status==='absent'/,'button disabled stays when draft absent');
console.log('UX P25 attendance mark PASS');
