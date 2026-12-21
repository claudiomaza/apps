'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),backend=fs.readFileSync(path.join(root,'apps-script/Code.gs'),'utf8');
// Extract the named functions verbatim and execute them.
function extract(name){
  const start=backend.indexOf('function '+name+'(');
  assert(start>=0,name+' exists');
  let depth=0,inStr=null,esc=false,end=-1;
  for(let i=backend.indexOf('{',start);i<backend.length;i++){
    const ch=backend[i];
    if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch===inStr)inStr=null;continue;}
    if(ch==='"'||ch==="'"||ch==='`'){inStr=ch;continue;}
    if(ch==='{')depth++;
    else if(ch==='}'){depth--;if(depth===0){end=i+1;break;}}
  }
  assert(end>0,name+' braces balanced');
  return backend.slice(start,end);
}
function loadWithStubs(extra){
  const ctx={CONFIG:{},console,setTimeout,clearTimeout};
  vm.runInNewContext(extra+';globalThis.__fns={'+['validateSchoolGroupHierarchy_','validateAssessmentResources_','scopedAssessment_','validateGradeAttendance_','hasMissingParents_','attendanceHasMembership_','hasActiveDependents_','validateRecord_','itemType_','itemId_','rowData_','scopeMatches_'].map(n=>'\"'+n+'\":'+n).join(',')+'};',ctx);
  return ctx.__fns;
}
const stubs=[
 'function rowData_(r){try{return JSON.parse(r[3]);}catch(_){return {};}}',
 'function scopeMatches_(d,scopes){return (scopes||[]).some(s=>s.schoolId===d.schoolId&&s.subjectId===d.subjectId&&s.courseId===d.courseId&&s.divisionId===d.divisionId);}',
 'function itemType_(x){return x.type||x.value?.type;}',
 'function itemId_(x){return x.id||x.value?.id;}',
 'function validateRecord_(x){return {type:x.type,id:String(x.id),recordId:x.recordId,dataJson:JSON.stringify(x.data||{}),value:x};}',
].join('\n');
const fnsSrc=['validateSchoolGroupHierarchy_','validateAssessmentResources_','scopedAssessment_','validateGradeAttendance_','hasMissingParents_','attendanceHasMembership_','hasActiveDependents_','validateRecord_','itemType_','itemId_'].map(extract).join('\n');
const F=loadWithStubs(stubs+'\n'+fnsSrc);
// Row as Sheets getValues() returns it: entityId cell coerced to NUMBER for all-digit IDs.
function row(recordId,type,id,data){return [recordId,type,id,JSON.stringify(data),1,'ACTIVE','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'];}
function numericRow(recordId,type,idNum,data){return [recordId,type,idNum,JSON.stringify(data),1,'ACTIVE','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'];}
const throwsCode=(fn,code)=>{try{fn();}catch(e){assert.equal(e.message,code);return;}assert.fail('expected '+code);};
const ok=fn=>{fn();};

// 1) validateSchoolGroupHierarchy_: parent() must find a numeric-coerced school row.
{
  const rows=[numericRow('school::9901','school',9901,{name:'Escuela'})];
  ok(()=>F.validateSchoolGroupHierarchy_('course',{schoolId:'9901'},[],rows));
  // batch-parent path still works
  ok(()=>F.validateSchoolGroupHierarchy_('course',{schoolId:'9901'},[{type:'school',id:'9901',data:{}}],[]));
  // genuinely missing parent still throws
  throwsCode(()=>F.validateSchoolGroupHierarchy_('course',{schoolId:'9999'},[],rows),'RECORD_PARENT_DELETED');
  // text-id regression: non-numeric school id still found
  ok(()=>F.validateSchoolGroupHierarchy_('course',{schoolId:'ESC-1'},[],[row('school::ESC-1','school','ESC-1',{name:'E'})]));
}
// 2) validateAssessmentResources_: cutoff/scale lookup with numeric cell.
{
  const rows=[numericRow('cutoff::77','cutoff',77,{schoolId:'S1',subjectId:'M1',courseId:'C1',divisionId:'D1'}),numericRow('scale::88','scale',88,{schoolId:'S1',subjectId:'M1',courseId:'C1',divisionId:'D1'})];
  ok(()=>F.validateAssessmentResources_({cutoffId:'77',scaleId:'88',schoolId:'S1',subjectId:'M1',courseId:'C1',divisionId:'D1'},rows,[]));
  throwsCode(()=>F.validateAssessmentResources_({cutoffId:'99',scaleId:'88',schoolId:'S1',subjectId:'M1',courseId:'C1',divisionId:'D1'},rows,[]),'RECORD_PARENT_DELETED');
}
// 3) scopedAssessment_: numeric assessment entityId.
{
  const rows=[numericRow('assessment::555','assessment',555,{schoolId:'S1',subjectId:'M1',courseId:'C1',divisionId:'D1'})];
  const scopes=[{schoolId:'S1',subjectId:'M1',courseId:'C1',divisionId:'D1'}];
  const got=F.scopedAssessment_('555',scopes,rows);
  assert(got&&got.schoolId==='S1','scopedAssessment_ finds numeric-coerced assessment');
  assert.equal(F.scopedAssessment_('556',scopes,rows),null);
}
// 4) validateGradeAttendance_: attendance/assessment/schedule rows with numeric entityIds.
{
  const scope={schoolId:'S1',subjectId:'M1',courseId:'C1',divisionId:'D1'};
  const rows=[
    row('attendance::99000001::2026-03-02::sch1','attendance','99000001::2026-03-02::sch1',{studentId:'99000001',...scope,scheduleId:'sch1',date:'2026-03-02',status:'present'}),
    numericRow('assessment::555','assessment',555,{...scope,date:'2026-03-02'}),
    numericRow('schedule::sch1','schedule','sch1',{...scope,dayOfWeek:1,startTime:'08:00',endTime:'09:00'}),
  ];
  const grade={studentId:'99000001',assessmentId:'555',attendanceId:'99000001::2026-03-02::sch1' /* backend: String(r[2])===String(d.attendanceId) (entityId) */,scheduleId:'sch1',gradeDate:'2026-03-02',status:'graded',value:9};
  ok(()=>F.validateGradeAttendance_(grade,rows,[]));
  throwsCode(()=>F.validateGradeAttendance_({...grade,assessmentId:'999'},rows,[]),'GRADE_REQUIRES_PRESENT_ATTENDANCE');
}
// 5) hasMissingParents_: attendance refs use String() already; student-less attendance variant must not false-positive on numeric school id.
{
  const scope={schoolId:'9901',subjectId:'M1',courseId:'C1',divisionId:'D1'};
  const rows=[
    numericRow('school::9901','school',9901,{name:'E'}),
    row('subject::M1','subject','M1',{}),row('course::C1','course','C1',{}),row('division::D1','division','D1',{}),
    numericRow('student::99000001','student',99000001,{studentId:'99000001'}),
    row('membership::99000001::S','membership','mem1',{studentId:'99000001',...scope}),
  ];
  const rec={type:'attendance',data:{studentId:'99000001',...scope,scheduleId:'sch1',date:'2026-03-02',status:'present'}};
  ok(()=>{if(F.hasMissingParents_(rec,rows))throw Error('MISSING');});
  const bad={type:'attendance',data:{...rec.data,schoolId:'7777'}};
  assert.equal(F.hasMissingParents_(bad,rows),true);
}
// 6) SaveBatch parents loop regression (the 40a8fff fix site stays intact).
assert.match(backend,/String\(r\[2\]\)===parentId/,'saveBatch_ parents loop coerces entityId cell');
console.log('PASS: Code.gs numeric-coerced parent/entity lookups (Code.gs readiness)');
