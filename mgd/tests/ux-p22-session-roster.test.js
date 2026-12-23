const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// P22: mismo patron que P21, pero en sessionRoster (asistencia). Sheets
// coerciona a NUMBER el studentId solo-digitos: ids.has(x.id) con x.id
// NUMBER y la membership string dejaba la asistencia sin estudiantes.
const sr=pick(app,'function sessionRoster(','function displayScale(');
assert.match(sr,/String\(x\.id\)/, 'sessionRoster coerces student id');
assert.match(sr,/String\(m\.data\.studentId\)===String\(x\.id\)/, 'sessionRoster cohort join coerces studentId');
console.log('UX P22 session roster PASS');
