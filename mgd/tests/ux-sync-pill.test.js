'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Fixed pill in the shell header/topbar area.
assert.match(html,/id="sync-pill"/,'sync pill element exists');
assert.match(html,/id="sync-pill-count"/,'pill count exists');
// Update logic extracted and executed against a fake DOM node.
const start=app.indexOf('function syncPillState(');
assert(start>=0,'syncPillState exists');
const end=app.indexOf('\nfunction ',start+10);
const ctx={};vm.runInNewContext(app.slice(start,end>0?end:app.length)+';globalThis.s=syncPillState;',ctx);
const s=ctx.s;
assert.equal(s({pending:0,conflict:false,offline:false}),'clean');
assert.equal(s({pending:3,conflict:false,offline:false}),'pending');
assert.equal(s({pending:3,conflict:true,offline:false}),'conflict');
assert.equal(s({pending:0,conflict:false,offline:true}),'offline');
assert.equal(s({pending:2,conflict:false,offline:true}),'offline');
// updateSyncUI drives the pill too.
const ui=app.slice(app.indexOf('function updateSyncUI('),app.indexOf('function updateSyncUI(')+3200);
assert.match(ui,/sync-pill/,'updateSyncUI updates the pill');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX sync state is always visible (F7)');
