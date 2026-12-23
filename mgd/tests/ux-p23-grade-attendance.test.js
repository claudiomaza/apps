const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// P23: misma coercion en los helpers de asistencia de la nota. Sheets
// devuelve el studentId solo-digitos como NUMBER: d.studentId===studentId
// (string) dejaba `eligibleGradeAttendances` vacio -> "Sin asistencia
// presente" para todos aunque el seed si cargo presentes.
const pa=pick(app,'function presentAttendances(','function findAttendance(');
assert.match(pa,/String\(x\.data\.studentId\)===String\(studentId\)/, 'presentAttendances coerces studentId');
const fa=pick(app,'function findAttendance(','function validGradeAttendance(');
assert.match(fa,/String\(x\.data\.studentId\)===String\(studentId\)/, 'findAttendance coerces studentId');
const va=pick(app,'function validGradeAttendance(','function eligibleGradeAttendances(');
assert.match(va,/String\(d\.studentId\)===String\(studentId\)/, 'validGradeAttendance coerces studentId');
const afd=pick(app,'function attendanceForDate(','function schedulesFor(');
assert.match(afd,/String\(x\.data\.studentId\)===String\(studentId\)/, 'attendanceForDate coerces studentId');
console.log('UX P23 grade attendance PASS');
