const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../styles.css'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// 1) Empty-roster attendance never reads as zeros.
assert.match(app,/function attendanceSummaryText\(/, 'summary helper');
assert.match(app,/Todavía no hay estudiantes en esta clase/, 'empty roster human text');
assert.doesNotMatch(app,/0 estudiantes · 0 ausente/, 'no zero-summary for empty roster');
const att=pick(app,'function renderAttendance()','function renderStudents()');
assert.match(att,/students\.length|sessionRoster/, 'attendance render uses roster length');
const sumFn=pick(app,'function attendanceSummaryText(','function gradeIsPendingStatus');
assert.match(sumFn,/if\(!total\)/, 'summary helper guards empty roster');
// 2) Sticky primary bar never covers content: spacer on the views that use it.
assert.match(css,/\.primary-action-bar\{[^}]*position:sticky/, 'primary bar sticky kept');
assert.match(html,/id="attendance-list"[^>]*>[\s\S]{0,400}primary-action-spacer|class="primary-action-spacer"/, 'spacer exists in attendance view');
assert.match(css,/\.primary-action-spacer\{[^}]*min-height:72px/, 'spacer reserves thumb-bar height mobile');
// 3) Long text wraps fully inside cards (no right-clipped lines at 390px).
assert.match(css,/@media\(max-width:760px\)\{[^}]*\.table-cards[^{]*\{[^}]*overflow-wrap:anywhere|overflow-wrap:anywhere[^}]*\.table-cards/, 'cards wrap anywhere');
assert.match(css,/\.table-cards \.wrap-cell\{[^}]*min-width:0/, 'wrap-cell unclamped inside cards');
// 4) Human eyebrows: task words, no system labels.
assert.doesNotMatch(html,/<p class="eyebrow">PRESENTISMO<\/p>/, 'no PRESENTISMO eyebrow');
assert.doesNotMatch(html,/<p class="eyebrow">REGISTROS INDEPENDIENTES<\/p>/, 'no REGISTROS INDEPENDIENTES eyebrow');
assert.match(html,/Asistencia del grupo/, 'attendance heading kept');
// 5) Topic export leaves the class toolbar on mobile (still exists for desktop/reports).
assert.match(html,/id="export-topic-xlsx"/, 'export still exists');
assert.match(css,/#export-topic-xlsx\{display:none\}/, 'export hidden on phone toolbar (P19 block)');
// 6) One simple search label on phones for the register tables.
assert.match(app,/refreshAllTableTools|Buscar en esta tabla/, 'table search exists');
assert.match(css,/\.table-tools \.table-tools-bycol\{display:none\}/, 'mobile table tools simplified (by-column hidden)');
assert.doesNotMatch(app,/setInterval\([^)]*sync|setInterval\([^)]*loadRemote/, 'no sync timer (quota)');
assert.match(html,/20261222-p23gradeatt/, 'fresh cache key');
console.log('UX P19 final adjust PASS');
