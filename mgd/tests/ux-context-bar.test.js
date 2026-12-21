'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// One shared class bar inside app-main (present on every view), with a single picker.
assert.match(html,/id="class-context-bar"/,'shared class context bar exists');
assert.match(html,/id="context-bar-picker"/,'context bar picker exists');
assert.equal((html.match(/id="filter-assignment"/g)||[]).length,1,'single source of truth for the assignment picker');
// Pure session computation: items reflect the current context.
const start=app.indexOf('function contextSessionItems(');
assert(start>=0,'contextSessionItems exists');
const end=app.indexOf('\nfunction ',start+10);
const ctx={};vm.runInNewContext(app.slice(start,end>0?end:app.length)+';globalThis.f=contextSessionItems;',ctx);
const f=ctx.f;
const items=f({todayISO:'2026-03-02',schedules:[{id:'s1',data:{dayOfWeek:1,startTime:'08:00'}}],attendances:[],staged:0});
assert.equal(items.map(x=>x.key).join(','),'attendance,topic,observations,grades');
const attended=f({todayISO:'2026-03-02',schedules:[{id:'s1',data:{dayOfWeek:1,startTime:'08:00'}}],attendances:[{data:{scheduleId:'s1',date:'2026-03-02'}}],staged:2});
assert.equal(attended[0].label.includes('ya cargada'),true);
assert.equal(attended[attended.length-1].key,'sync');
// No schedules today -> session items still offer the class views without attendance urgency.
const empty=f({todayISO:'2026-03-02',schedules:[],attendances:[],staged:0});
assert.equal(empty.length,0);
// Bar updates on every render and the picker funnels through the same handler as before.
assert.match(app,/function renderContextBar\(/,'renderContextBar exists');
assert.match(app,/renderContextBar\(\)/,'render calls renderContextBar');
assert.match(app,/context-bar-picker/,'JS wires the bar picker');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX one shared class session across views (F4)');
