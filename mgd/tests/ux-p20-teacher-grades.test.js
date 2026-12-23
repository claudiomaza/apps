const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../styles.css'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// 1) Helper puro de P20: clase unica de hoy o ultima usada, sin contexto -> boton grande.
assert.match(app,/function gradeContextShortcut\(/, 'grade context shortcut helper exists');
assert.match(app,/todayClassCards\(/, 'shortcut reuses today class cards helper');
const shortcut=pick(app,'function gradeContextShortcut(','function renderGradeEntry()');
assert.match(shortcut,/groupContexts\(\)/, 'shortcut reads group contexts');
assert.match(shortcut,/remembered/, 'shortcut can fall back to remembered context');
// 2) renderGradeEntry lo muestra solo sin contexto completo, con boton grande.
const grade=pick(app,'function renderGradeEntry()','function renderObservations()');
assert.match(grade,/grade-context-shortcut/, 'grades render uses shortcut container');
assert.match(grade,/gradeContextShortcut\(\)/, 'grades render calls shortcut helper');
// 3) Markup: contenedor + boton + contador en el toggle.
assert.match(html,/id="grade-context-shortcut"/, 'shortcut container in markup');
assert.match(html,/id="grade-context-shortcut-button"/, 'shortcut big button in markup');
assert.match(html,/id="grades-pending-count"/, 'pending counter in markup');
assert.match(html,/Solo pendientes/, 'pending toggle label kept');
// 4) Contador vivo: helper que cuenta pendientes y actualiza el toggle.
assert.match(app,/function updateGradesPendingCount\(/, 'pending counter updater exists');
assert.match(app,/grades-pending-count/, 'counter updater writes pending count');
const counter=pick(app,'function updateGradesPendingCount(','function renderGradeEntry()');
assert.match(counter,/gradeIsPendingStatus/, 'counter counts pending statuses');
// 5) CSS: boton grande tactil + contador visible.
assert.match(css,/\.grade-context-shortcut-button/, 'shortcut button styled');
assert.match(css,/\.grades-pending-count/, 'pending counter styled');
// 6) Cuota + cache fresca.
assert.doesNotMatch(app,/setInterval\([^)]*sync|setInterval\([^)]*loadRemote/, 'no sync timer (quota)');
assert.match(html,/20261222-p23gradeatt/, 'fresh cache key P20');
console.log('UX P20 teacher grades PASS');
