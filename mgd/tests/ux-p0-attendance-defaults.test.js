'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Pure helpers: attendance by exception (default present, touch only absences).
const start=app.indexOf('function attendanceEffectiveStatus(');
assert(start>=0,'attendanceEffectiveStatus helper exists');
const end=app.indexOf('function renderTodayPanel(',start);
assert(end>start,'helpers sit before renderTodayPanel');
const ctx={};vm.runInNewContext(app.slice(start,end)+';globalThis.e=attendanceEffectiveStatus;globalThis.s=attendanceSummaryText;globalThis.x=attendanceIsException;globalThis.g=gradeIsPendingStatus;',ctx);
assert.equal(ctx.e('',''),'present','unmarked defaults to present');
assert.equal(ctx.e('absent',''),'absent','saved absent stays absent');
assert.equal(ctx.e('present','absent'),'absent','draft absent wins (the exception)');
assert.equal(ctx.e('absent','present'),'present','draft present wins');
assert.equal(ctx.x({savedStatus:'absent'}),true);
assert.equal(ctx.x({savedStatus:'present'}),false);
assert.equal(ctx.x({savedStatus:'',draftStatus:'absent'}),true);
assert.equal(ctx.x({}),false,'default present is not an exception');
assert.match(ctx.s({total:28,present:26,absent:1}),/28 estudiantes/);
assert.match(ctx.s({total:28,present:26,absent:1}),/27 presente\(s\) por defecto/);
assert.equal(ctx.g('pending'),true);
assert.equal(ctx.g(''),true);
assert.equal(ctx.g(undefined),true);
assert.equal(ctx.g('graded'),false);
// Markup: live summary + only-exceptions / only-pending toggles.
assert.match(html,/id="attendance-summary"/,'attendance summary placeholder exists');
assert.match(html,/id="attendance-only-exceptions"/,'only-exceptions toggle exists');
assert.match(html,/Solo ausencias/,'toggle label is calm and specific');
assert.match(html,/id="grades-status-filter"/,'existing grades status filter retained');
assert.match(html,/id="grades-only-pending"/,'only-pending toggle exists');
assert.match(html,/Solo pendientes/,'grades toggle label');
// Render uses the effective (default-present) status and updates the summary.
assert.match(app,/attendanceEffectiveStatus\(/,'renderAttendance uses the default');
assert.match(app,/attendanceSummaryText\(/,'renderAttendance updates the summary');
assert.match(app,/attendance-only-exceptions/,'toggle wired in app');
assert.match(app,/grades-only-pending/,'grades toggle wired in app');
// Saving a session persists the default presents for unmarked students:
// the save path must not require an explicit draft for unmarked rows.
const saveAt=app.indexOf("$('#save-attendance-session').onclick");
assert(saveAt>=0,'save attendance handler exists');
const saveSeg=app.slice(saveAt,saveAt+2200);
assert.match(saveSeg,/!old\?'present':''|!old\?\"present\"/,'unmarked rows save as present by default');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync (quota)');
assert.doesNotMatch(app.slice(start,end),/apiRequest|fetch\(/,'helpers never touch the network');
console.log('PASS: UX P0 attendance by exception + only-missing views');
