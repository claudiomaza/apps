const assert=require('assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const app=read('app.js'), summary=read('summary.js'), traj=read('trajectory.js'), code=read('apps-script/Code.gs');
// P24: auditoria completa (2026-12-23). Toda comparacion entre studentId
// (puede venir NUMBER desde Sheets) y un id de estudiante (string: r.id,
// dataset, o Set de ids) necesita String() en ambos lados.
const bad=(src,label)=>{const m=src.match(/\.data\.studentId===[^=]/g);assert(!m,`${label} still has strict studentId joins: ${m&&m.length}`)};
bad(app,'app.js'); bad(summary,'summary.js'); bad(traj,'trajectory.js');
// sitios puntuales conocidos
assert.match(app,/String\(m\.data\.studentId\)===String\(s\.id\)/,'renderStudents membership join coerces');
assert.match(app,/String\(r\.data\.studentId\)===String\(f\.student\)/,'summary filter student coerces');
assert.match(app,/String\(m\.data\.studentId\)===String\(studentId\)/,'studentBelongs coerces');
assert.match(summary,/String\(x\.data\?\.studentId\)===String\(id\)/,'summary.js cohortOf/schoolYears coerces');
assert.match(traj,/String\(r\.data\.studentId\)===String\(studentId\)/,'trajectory activeJourneys coerces');
assert.match(code,/String\(m\.studentId\)===String\(d\.studentId\)/,'backend attendanceHasMembership_ coerces');
assert.match(code,/String\(d\.studentId\)===String\(a\.studentId\)/,'backend duplicate attendance coerces');
console.log('UX P24 coercion audit PASS');
