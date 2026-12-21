'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// P1 band: calm "para mirar" suggestions computed locally (repeated absences, long-pending grades).
assert.match(html,/id="today-band"/,'today band exists');
assert.match(html,/id="today-band-list"/,'band list exists');
assert.match(app,/function todayBandItems\(/,'todayBandItems exists');
const start=app.indexOf('function todayBandItems(');
const end=app.indexOf('function contextSessionItems(',start);
assert(end>start,'band helpers contiguous');
const gStart=app.indexOf('function gradeIsPendingStatus(');
assert(gStart>=0,'gradeIsPendingStatus exists (P0)');
const gEnd=app.indexOf('\n',gStart);
const ctx={};vm.runInNewContext(app.slice(gStart,gEnd)+'\n'+app.slice(start,end)+';globalThis.f=todayBandItems;',ctx);
const A=(id,stu,status,date)=>({type:'attendance',id,data:{studentId:stu,status,date,schoolId:'SC',subjectId:'M',courseId:'C',divisionId:'D'}});
const G=(id,stu,st,att,date)=>({type:'grade',id,data:{studentId:stu,status:st,attendanceId:att||'',gradeDate:date||'2026-03-10'}});
const names={S1:'Ana García'};
let items=ctx.f({students:names,attendances:[A('a1','S1','absent','2026-03-02'),A('a2','S1','absent','2026-03-03'),A('a3','S1','absent','2026-03-04')],grades:[],asOfISO:'2026-03-10'});
assert.equal(items.length,1);
assert.equal(items[0].kind,'absences');
assert.match(items[0].label,/Ana García/);
assert.match(items[0].label,/3 ausencias/);
assert.equal(items[0].level,'watch');
// only two absences -> nothing
items=ctx.f({students:names,attendances:[A('a1','S1','absent','2026-03-02'),A('a2','S1','absent','2026-03-03')],grades:[],asOfISO:'2026-03-10'});
assert.equal(items.length,0);
// pending grade without present attendance for >7 days -> watch item
items=ctx.f({students:names,attendances:[],grades:[G('g1','S1','pending','','2026-03-01')],asOfISO:'2026-03-10'});
assert.equal(items.length,1);
assert.equal(items[0].kind,'pending-grade');
assert.match(items[0].label,/Ana García/);
// recent pending grade -> nothing yet
items=ctx.f({students:names,attendances:[],grades:[G('g1','S1','pending','','2026-03-09')],asOfISO:'2026-03-10'});
assert.equal(items.length,0);
// graded / absent / not_submitted never alert
items=ctx.f({students:names,attendances:[A('a1','S1','absent','2026-03-02')],grades:[G('g1','S1','graded','x1'),G('g2','S1','absent')],asOfISO:'2026-03-10'});
assert.equal(items.length,0);
// band is included in the Today panel render and stays calm (watch, not urgent)
assert.match(app,/todayBandItems\(/,'band wired');
assert.match(app,/renderTodayBand\(\)|today-band-list/,'band rendered');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync (quota)');
console.log('PASS: UX P1 calm watch band (local computation)');
