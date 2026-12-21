'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// Extract the context memory helpers and run them against a fake storage.
const start=app.indexOf('CONTEXT_MEMORY_KEY=');
assert(start>=0,'CONTEXT_MEMORY_KEY declaration exists');
const end=app.indexOf('\nfunction ',app.indexOf('function rememberContext(',start)+10);
const src=app.slice(start,end>0?end:app.length);
const store=new Map();
const ctx={localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))},console};
vm.runInNewContext(src+';globalThis.api={loadRememberedContext,rememberContext,savedContextKey};',ctx);
const {loadRememberedContext,rememberContext,savedContextKey}=ctx.api;
assert.equal(typeof loadRememberedContext,'function');
assert.equal(typeof rememberContext,'function');
// Round trip: what was remembered is what loads back.
rememberContext('claudio', {school:'ESC1',subject:'MAT1',course:'C1',division:'D1',cutoff:'',subgroup:'',cohort:''});
const loaded=loadRememberedContext('claudio');
assert.equal(loaded.school,'ESC1');assert.equal(loaded.subject,'MAT1');assert.equal(loaded.course,'C1');assert.equal(loaded.division,'D1');
// Per-user isolation.
rememberContext('otra', {school:'ESC2',subject:'MAT2',course:'C2',division:'D2',cutoff:'',subgroup:'',cohort:''});
assert.equal(loadRememberedContext('claudio').school,'ESC1');
assert.equal(loadRememberedContext('otra').school,'ESC2');
// Empty/missing user is safe.
assert.equal(loadRememberedContext(''),null);
assert.equal(loadRememberedContext('nunca'),null);
// Refresh on the filters wires remembering + recall.
assert.match(app,/rememberContext\(currentUsername/,'filter changes remember the context');
assert.match(app,/loadRememberedContext\(typeof currentUsername==='string'\?currentUsername:''\)/,'context recall happens after login');
// Remembered values only seed refreshFilters, never replace its validity checks.
const rf=app.slice(app.indexOf('function refreshFilters('),app.indexOf('function refreshFilters(')+2600);
assert.match(rf,/savedContext/,'refreshFilters consults the remembered context');
// Quota guard: strictly local.
assert.doesNotMatch(src,/apiRequest|fetch\(/,'context memory never touches the network');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX class context is remembered per user, locally (F2)');
void savedContextKey;
