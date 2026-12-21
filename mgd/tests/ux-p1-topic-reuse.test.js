'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// Reuse last topic/activity: pure lookup over the (already loaded) topic records.
assert.match(app,/function lastTopicForReuse\(/,'lastTopicForReuse exists');
const start=app.indexOf('function lastTopicForReuse(');
const end=app.indexOf('\nfunction ',start+10);
assert(end>start,'reuse helper contiguous');
const ctx={};vm.runInNewContext(app.slice(start,end)+';globalThis.f=lastTopicForReuse;',ctx);
const T=(id,date,topic,activity,scope)=>({type:'topic',id,data:{date,topic,activity,schoolId:'SC1',subjectId:'M1',courseId:'C1',divisionId:'D1',...(scope||{})}});
const topics=[T('t1','2026-03-02','Fracciones','Ejercicios p. 12'),T('t2','2026-03-09','Decimales','Trabajo en grupo')];
const last=ctx.f(topics,{schoolId:'SC1',subjectId:'M1',courseId:'C1',divisionId:'D1'});
assert.equal(last.id,'t2','most recent matching topic wins');
assert.equal(ctx.f(topics,{schoolId:'OTRA'}),null,'different scope -> null');
assert.equal(ctx.f([],{schoolId:'SC1'}),null,'empty -> null');
assert.equal(ctx.f(topics,{})?.id,'t2','no scope fields -> latest overall');
// The topic form pre-fills topic/activity for a NEW record only, with a calm hint.
assert.match(app,/lastTopicForReuse\(/,'openForm/formMarkup wired to reuse');
assert.match(app,/Reutiliza el último tema/,'hint text present');
assert.match(app,/Como el tema anterior/,'reuse button/label present');
assert.doesNotMatch(app.slice(start,end),/apiRequest|fetch\(|setInterval/,'reuse helper stays local');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync (quota)');
console.log('PASS: UX P1 reuse last topic/activity (local only)');
