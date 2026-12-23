const assert=require('assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const app=read('app.js'), summary=read('summary.js');
// P26: Sets de studentIds deben normalizar a String en construccion y consulta.
assert.match(summary,/.map\(s=>String\(s\.id\)\)/,'filterRecords studentIds set coerces');
assert(!/studentIds\.has\(d\.studentId\)/.test(summary),'no raw studentIds.has(d.studentId)');
assert(!/studentIds\.has\(m\.data\.studentId\)/.test(summary),'no raw studentIds.has(m.data.studentId)');
assert.match(summary,/studentIds\.has\(String\(d\.studentId\)\)/,'studentIds.has coerces d');
assert.match(summary,/studentIds\.has\(String\(m\.data\.studentId\)\)/,'studentIds.has coerces m');
assert.match(summary,/new Set\(members\.map\(m=>String\(m\.data\.studentId\)\)\)/,'statisticsBySubject ids set coerces');
assert.match(summary,/ids\.has\(String\(x\.data\?\.studentId\)\)/,'attendance filter coerces');
assert.match(summary,/ids\.has\(String\(g\.data\?\.studentId\)\)/,'grades filter coerces');
assert.match(app,/new Set\(membershipsFor\(\)\.map\(m=>String\(m\.data\.studentId\)\)\)/,'renderStudents allowed set coerces');
assert.match(app,/allowed\.has\(String\(s\.id\)\)/,'renderStudents has coerces');
assert.match(app,/ids=new Set\(ms\.map\(m=>String\(m\.data\.studentId\)\)\)/,'summary-subject ids set coerces');
assert.match(app,/ids\.has\(String\(a\.data\.studentId\)\)/,'summary-subject attendance has coerces');
assert.match(app,/ids\.has\(String\(g\.data\.studentId\)\)/,'summary-subject grades has coerces');
assert.match(summary,/students\[d\.studentId\]/,'sessions students key untouched');
console.log('UX P26 set-coerce PASS');
