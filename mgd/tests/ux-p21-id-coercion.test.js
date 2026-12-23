const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// P21: Sheets coerciona a NUMBER los entityIds solo-digitos (studentId = DNI).
// roster() cruzaba membership.studentId (string en JSON) con student.id (NUMBER si vino de la celda).
// Backend docente no devuelve `student`: recordVisible_ exige scopedMembership_ con igualdad estricta.
const gs=fs.readFileSync(path.join(__dirname,'../apps-script/Code.gs'),'utf8');
assert.match(gs,/function scopedMembership_/, 'backend scopedMembership exists');
assert.match(gs,/String\(rowData_\(r\)\.studentId\)===String\(studentId\)/, 'backend membership lookup coerces studentId');
const roster=pick(app,'function roster()','function assessmentsFor(');
assert.match(roster,/String\(x\.id\)/, 'front roster coerces student id');
const within=pick(app,'function recordWithinScopes(','function scopeMatches(');
assert.match(within,/String\(m\.data\.studentId\)===String\(r\.id\)/, 'front scope check coerces studentId vs record id');
console.log('UX P21 id coercion PASS');
