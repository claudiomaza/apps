'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Markup: today panel inside the teacher home context, before the filters grid.
const home=html.slice(html.indexOf('id="view-summary"'),html.indexOf('id="view-statistics"'));
assert.match(home,/id="today-panel"/,'today panel exists on Inicio');
assert.match(home,/id="today-list"/,'today list exists');
assert(home.indexOf('id="today-panel"')<home.indexOf('id="filter-school"'),'today panel precedes the context filters');
// Pure computation extracted and executed.
const start=app.indexOf('function todayAgenda(');
assert(start>=0,'todayAgenda exists');
const end=app.indexOf('\nfunction ',start+10);
const ctx={};vm.runInNewContext(app.slice(start,end>0?end:app.length)+';globalThis.f=todayAgenda;',ctx);
const f=ctx.f;
// 2026-03-02 is a Monday (getUTCDay()===1). Schedule on Monday 08:00.
const schedule={id:'sch1',data:{dayOfWeek:1,startTime:'08:00',endTime:'09:00',subjectId:'MAT1'}};
const noSchedules=f({schedules:[],attendances:[],pendingGrades:0,pendingChanges:0,todayISO:'2026-03-02'});
assert.equal(noSchedules.length,0);
const withClass=f({schedules:[schedule],attendances:[],pendingGrades:2,pendingChanges:3,todayISO:'2026-03-02'});
assert.equal(withClass.length,3);
assert.equal(withClass.map(x=>x.key).join(','),'attendance,grades,sync');
assert.match(withClass[0].label,/08:00/);
assert.equal(withClass[0].tab,'attendance');
assert.equal(withClass[0].urgent,true);
assert.equal(withClass[1].tab,'grades');
assert.equal(withClass[2].tab,'summary');
// Attendance already loaded for today removes the urgency (still listed, not urgent).
const loaded=f({schedules:[schedule],attendances:[{data:{date:'2026-03-02',scheduleId:'sch1'}}],pendingGrades:0,pendingChanges:0,todayISO:'2026-03-02'});
assert.equal(loaded[0].urgent,false);
// No class today (Tuesday schedule on a Monday) -> only the week hint.
const tue=f({schedules:[{id:'sch2',data:{dayOfWeek:2,startTime:'10:00'}}],attendances:[],pendingGrades:0,pendingChanges:0,todayISO:'2026-03-02'});
assert.equal(tue.map(x=>x.key).join(','),'week');
// renderTodayPanel wired into the render path and stays local.
assert.match(app,/function renderTodayPanel\(/,'renderTodayPanel exists');
assert.match(app,/renderTodayPanel\(\)/,'render calls renderTodayPanel');
assert.doesNotMatch(app.slice(start,end),/apiRequest|fetch\(/,'todayAgenda never touches the network');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX Inicio shows a Today agenda by role (F1)');
