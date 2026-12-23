const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../styles.css'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// 1) Human helpers, WhatsApp wording, no system wall.
assert.match(app,/function gradeSessionHintText\(/, 'human session hint helper');
assert.match(app,/function gradeNextStepText\(/, 'human next-step helper');
assert.match(app,/Todavía no hay horario para esa fecha/, 'hint names the problem in plain words');
assert.match(app,/Ir a asistencia/, 'next step points to attendance');
assert.match(app,/Guardado en tu teléfono/, 'saved-on-phone confirmation language');
assert.doesNotMatch(app,/Sesión válida:/, 'no system "Sesión válida" wall text');
// 2) renderGradeEntry uses the helpers.
const grade=pick(app,'function renderGradeEntry()','function renderObservations()');
assert.match(grade,/gradeSessionHintText\(/, 'grade entry uses human hint');
assert.match(grade,/gradeNextStepText\(/, 'grade rows use human next step');
assert.match(grade,/data-grade-help/, 'per-row help marker');
// 3) Hoy pending lands in Notas with Solo pendientes on.
assert.match(app,/function openGradesPending\(/, 'dedicated open-grades-pending helper');
assert.match(app,/openGradesPending\(\)/, 'helper is wired');
const todayHandler=pick(app,"closest('[data-today-tab]')","closest('[data-action]')");
assert.match(todayHandler,/openGradesPending/, 'today pending goes through pending filter');
// 4) Human sync wording.
assert.match(app,/Enviar a la planilla/, 'send-to-sheet wording');
const syncSlice=pick(app,'function syncActionLabel','function updateSyncUI');assert.match(syncSlice,/Enviar/, 'syncActionLabel uses Enviar wording');
assert.match(app,/Enviando…/, 'sending state wording');
// 5) Cards everywhere it matters at 390px.
assert.match(css,/@media\(max-width:760px\)\{[^}]*\.table-cards/, 'cards media query exists');
assert.match(html,/class="admin-table table-cards"[^>]*><thead><tr><th>Fecha<\/th><th>Tema/, 'topic table uses cards');
assert.match(html,/class="admin-table table-cards"[^>]*><thead><tr><th>Fecha<\/th><th>Destino/, 'observation table uses cards');
assert.match(html,/id="grade-entry-list" class="[^"]*table-cards/, 'grade entry uses cards');
// 6) Quota guard + fresh cache.
assert.doesNotMatch(app,/setInterval\([^)]*sync|setInterval\([^)]*loadRemote/, 'no sync timer (quota)');
assert.match(html,/20261222-p23gradeatt/, 'fresh cache key');
console.log('UX P16 teacher flow PASS');
