'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// One-shot close backup: guarded, single attempt, no timers.
assert.match(app,/let closeSyncAttempted=/,'close-sync guard flag exists');
assert.match(app,/async function attemptCloseSync\(/,'attemptCloseSync exists');
const ai=app.indexOf('async function attemptCloseSync(');
const ab=app.slice(ai,app.indexOf('\nasync function ',ai+10)>0?app.indexOf('\nasync function ',ai+10):app.indexOf('\nfunction ',ai+10));
assert.match(ab,/closeSyncAttempted=true/,'guard is set before attempting');
assert.match(ab,/!sessionToken/,'no session -> local only');
assert.match(ab,/stagedRecords\.size===0/,'nothing pending -> no network call');
assert.match(ab,/syncStagedChanges\(\)/,'reuses the manual sync path');
assert.doesNotMatch(ab,/setInterval|setTimeout\([^,]+,\s*\d{3,}\)/,'no periodic/timer sync inside attemptCloseSync (quota)');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync anywhere');
// Wired to pagehide (close) and to signOut only.
assert.match(app,/addEventListener\('pagehide'/,'pagehide hook registered');
assert.match(app,/pagehide[^;]{0,80}attemptCloseSync\(\)/,'pagehide triggers the one-shot backup');
const so=app.slice(app.indexOf('function signOut('),app.indexOf('function signOut(')+1200);
assert.match(so,/attemptCloseSync\(\)/,'signOut also offers the one-shot backup');
console.log('PASS: UX one-shot close backup without quota drain (U4)');
