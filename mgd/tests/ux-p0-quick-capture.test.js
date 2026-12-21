'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// Quick capture strip: contextual actions, no new screens.
assert.match(html,/id="quick-capture"/,'quick capture strip exists');
// buttons are rendered by renderQuickCapture from quickCaptureItems (never hardcoded in HTML)
for(const tab of ['attendance','topic','observations','grades']){
  assert(app.includes(`tab:'${tab}'`),`quick capture offers ${tab}`);
}
assert.match(app,/data-quick-tab=/,'rendered buttons carry data-quick-tab');
assert.match(css,/\.quick-capture/,'quick capture styled');
// Pure item list respects context: nothing offered without a class context.
const start=app.indexOf('function quickCaptureItems(');
assert(start>=0,'quickCaptureItems helper exists');
const end=app.indexOf('\nfunction ',start+10);
const ctx={};vm.runInNewContext(app.slice(start,end>0?end:undefined)+';globalThis.f=quickCaptureItems;',ctx);
assert.equal(ctx.f(false).map(x=>x.tab).join(','),'attendance,topic,observations,grades','P17: quick actions shown even before choosing the class (no intimidation gate)');
assert.equal(ctx.f(true).map(x=>x.tab).join(','),'attendance,topic,observations,grades');
assert.equal(ctx.f(true)[0].label,'Asistencia');
// Wired to the existing tab navigation (context + date already preselected by the views).
assert.match(app,/data-quick-tab/,'quick capture clicks navigate to tabs');
assert.doesNotMatch(app.slice(start,end),/apiRequest|fetch\(/,'quickCaptureItems stays local');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync (quota)');
console.log('PASS: UX P0 contextual quick capture');
