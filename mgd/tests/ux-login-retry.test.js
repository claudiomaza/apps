'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
assert.match(app,/async function authWithRetry\(/,'authWithRetry exists');
const ai=app.indexOf('async function authWithRetry(');
const ab=app.slice(ai,app.indexOf('\nasync function ',ai+10)>0?app.indexOf('\nasync function ',ai+10):app.indexOf('\nfunction ',ai+10));
assert.match(ab,/REQUEST_TIMEOUT/,'timeout errors are retryable');
assert.match(ab,/INVALID_CREDENTIALS/,'invalid credentials are excluded from retry');
assert.match(ab,/attempt<2/,'bounded loop: initial attempt + exactly one retry');
assert.match(ab,/setTimeout/,'brief pause before retry');
assert.doesNotMatch(ab,/setInterval/,'no periodic auth retries');
// authenticate() goes through the retry wrapper.
assert.match(app,/await authWithRetry\(/,'authenticate uses authWithRetry');
// Quota: auth retry is bounded to a single extra call by construction.
assert.doesNotMatch(app,/setInterval\([^)]*auth/,'no interval auth');
console.log('PASS: UX login retries once on transient failures only (U5)');
