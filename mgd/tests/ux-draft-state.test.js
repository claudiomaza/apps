'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const start=app.indexOf('function updateSyncUI');
assert(start>=0,'updateSyncUI exists');
const end=app.indexOf('\nfunction ',start+10);
const body=app.slice(start,end>0?end:app.length);
// U2a: dirty state explains drafts live on this device until sync.
assert.match(body,/guardad[oa]\(s\) en este dispositivo/,'dirty label says drafts are saved on this device');
assert.match(body,/pendiente\(s\) de sincronizar/,'dirty label says pending sync');
// U2b: leaving with unsynced drafts triggers only the browser's local warning (no network).
assert.match(app,/addEventListener\('beforeunload'/,'beforeunload guard registered');
const guardIdx=app.indexOf("addEventListener('beforeunload'");
const guard=app.slice(guardIdx,guardIdx+600);
assert.match(guard,/stagedRecords\.size/,'guard checks pending drafts');
assert.match(guard,/preventDefault\(\)/,'guard calls preventDefault');
assert.doesNotMatch(guard,/apiRequest|fetch\(|syncStagedChanges\(/,'beforeunload guard never touches the network');
// Quota guard: no periodic sync anywhere.
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX draft state is explicit and exit-safe locally (U2)');
