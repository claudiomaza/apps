const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../styles.css'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// 1) "¿Qué clase tenés hoy?" big cards (pure helper + render + click applies context).
assert.match(app,/function todayClassCards\(/, 'pure today-class-cards helper');
assert.match(app,/¿Qué clase tenés hoy\?/, 'greeting question on Home');
assert.match(app,/function renderTodayClassCards\(/, 'renderer exists');
assert.match(app,/data-today-class-card/, 'cards carry context key');
assert.match(app,/function applyClassContext\(/, 'single apply-context helper');
assert.match(app,/\$\('#today-class-cards'\)\?\.addEventListener\('click'/, 'card click wired');
assert.match(html,/id="today-class-cards"/, 'cards container in Home');
// 2) Quick capture becomes big buttons, visible without full context (no intimidation gate).
const quick=pick(app,'function quickCaptureItems(','function studentProfileItems(');
assert.match(quick,/64px|big|grande/, 'quick capture is big');
assert.doesNotMatch(quick,/if\(!hasContext\)return \[\]/, 'quick capture not gated by full context');
// 3) Record dialog is a full-screen chat sheet on phones, with inline saved state.
assert.match(css,/#record-dialog\{[^}]*inset:0/, 'record dialog full-screen inset');
assert.match(css,/#record-dialog\{[^}]*100dvh|height:100dvh/, 'record dialog full height');
assert.match(app,/function updateRecordDraftStatus\(/, 'inline draft-status helper');
assert.match(app,/Guardado en tu teléfono/, 'inline saved wording');
assert.match(html,/id="record-draft-status"/, 'draft status element exists');
// 4) Permanent post-save confirmation (attendance + grades), not only a passing toast.
assert.match(app,/function markViewSaved\(/, 'persistent saved-state helper');
assert.match(html+' '+app,/guardada en tu teléfono|guardadas en tu teléfono/, 'persistent saved confirmation wording');
// 5) Human sync review labels.
assert.match(html,/Revisá antes de enviar/, 'sync review human title');
assert.match(html,/Enviar seleccionados/, 'sync review submit human label');
// 6) Quota guard + fresh cache.
assert.doesNotMatch(app,/setInterval\([^)]*sync|setInterval\([^)]*loadRemote/, 'no sync timer (quota)');
assert.match(html,/20261222-p23gradeatt/, 'fresh cache key');
console.log('UX P17 today class PASS');
