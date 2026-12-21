'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// One student profile: attendance + grades + observations in a single pure view model.
assert.match(app,/function studentProfileItems\(/,'studentProfileItems exists');
assert.match(html,/id="student-profile"/,'profile section exists');
assert.match(html,/id="student-profile-list"/,'profile list exists');
assert.match(html,/id="student-profile-summary"/,'profile summary exists');
const start=app.indexOf('function studentProfileItems(');
const end=app.indexOf('function renderTodayPanel(',start);
assert(end>start,'profile helpers contiguous');
// gradeIsPendingStatus (P0 helper) used by the summary
const gStart=app.indexOf('function gradeIsPendingStatus(');
assert(gStart>=0,'gradeIsPendingStatus exists (P0)');
const gEnd=app.indexOf('\n',gStart);
const ctx={};vm.runInNewContext(app.slice(gStart,gEnd)+'\n'+app.slice(start,end)+';globalThis.f=studentProfileItems;globalThis.s=studentProfileSummary;',ctx);
const att=id=>({type:'attendance',id,data:{studentId:'S1',date:'2026-03-02',status:'absent',schoolId:'SC',subjectId:'M',courseId:'C',divisionId:'D',scheduleId:'sch1'}});
const grd=(id,st,val,date)=>({type:'grade',id,data:{studentId:'S1',status:st,value:val||'',gradeDate:date||'2026-03-03',assessmentId:'A1'}});
const obs=(id,date,text)=>({type:'observation',id,data:{studentId:'S1',date,text}});
const items=ctx.f({attendances:[att('a2')],grades:[grd('g2','pending','','2026-03-04'),grd('g1','graded',9,'2026-03-01')],observations:[obs('o1','2026-03-05','Buen progreso')]});
assert.equal(items.map(x=>x.kind).join(','),'observation,grade,attendance,grade','sorted newest first across kinds');
assert.match(items[3].label,/9/);
assert.equal(ctx.s({attendances:[att('a1')],grades:[grd('g1','pending')],observations:[]}),'1 ausencias · 1 nota(s) pendiente(s) · 0 observaciones');
assert.equal(ctx.s({attendances:[],grades:[],observations:[]}),'Sin novedades registradas');
assert.match(ctx.s({attendances:[att('a1'),att('a2')],grades:[],observations:[obs('o1','2026-03-01','x')]}),/2 ausencias/);
assert.doesNotMatch(app.slice(start,end),/apiRequest|fetch\(|setInterval/,'profile helpers stay local');
// openStudentProfile derives items from live data and renders the panel (no new dialog).
assert.match(app,/function openStudentProfile\(/,'openStudentProfile exists');
assert.match(app,/studentProfileItems\(/,'profile wired to live data');
assert.match(app,/data-student-profile/,'profile renders student rows with a profile action');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync (quota)');
console.log('PASS: UX P1 single student profile (attendance+grades+observations)');
