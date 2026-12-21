'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// Inline help next to the attendance picker in the grade form.
const i=app.indexOf("selectField('attendanceId'");
assert(i>=0,'attendanceId picker exists');
const around=app.slice(i,i+700);
assert.match(around,/gradeNoAttendanceHelp\(data\)/,'help is rendered right after the picker');
assert.match(app,/grade-help-text/,'help text carries the grade-help-text class');
assert.match(app,/Para poner una nota numérica/,'help explains the present-attendance requirement');
// When the student has no present attendance to pick, guidance appears instead of a bare empty select.
assert.match(app,/gradeNoAttendanceHelp/,'empty-attendance guidance helper exists');
// Quota guard: this is all local rendering, no new network calls.
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX grade form explains the present-attendance requirement (U6)');
