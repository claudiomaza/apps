'use strict';
// Login lockout: server LOGIN_LOCKED surface + frontend local lock + users cache.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const code = fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8');

// --- backend: lockout thresholds + flow + allowlist ---
assert.match(code, /LOGIN_MAX_FAILURES:5/, '5 failures');
assert.match(code, /LOGIN_LOCK_SECONDS:900/, '15 min lock');
assert.match(code, /throw Error\('LOGIN_LOCKED'\)/, 'backend emits LOGIN_LOCKED');
assert.match(code, /'LOGIN_LOCKED','UNAUTHORIZED'/, 'LOGIN_LOCKED survives publicError_');
assert.match(code, /registerLoginFailure_\(normalized\)/, 'failures counted');
assert.match(code, /clearLoginFailures_\(normalized\)/, 'success clears');
// lock check happens BEFORE the (expensive) users_() sheet read
const authFn = code.slice(code.indexOf('function authenticate_('), code.indexOf('function authenticate_(') + 1200);
assert(authFn.indexOf('loginLockState_') < authFn.indexOf('users_().find'), 'lock check precedes users_ read');

// --- backend: users_() 30s cache, invalidated on teacher save ---
assert.match(code, /USERS_CACHE_SECONDS:30/, 'users cache 30s');
assert.match(code, /auth:users:v1/, 'users cache key');
assert.match(code, /invalidateUsersCache_\(\);return\{ok:true,user:/, 'saveTeacher invalidates users cache');

// --- frontend: helper surface ---
for (const name of ['loginLocalRegisterFailure_', 'loginLocalClear_', 'loginLocalUntil_',
                    'loginLocalRefreshGate_', 'loginLocalNoteAttempt_', 'loginLocalRemainingText_']) {
  assert(app.includes('function ' + name), 'missing ' + name);
}
assert.match(app, /LOGIN_LOCAL_MAX=5/, 'front max 5');
assert.match(app, /LOGIN_LOCAL_LOCK_MS=15\*60\*1000/, 'front lock 15 min');
assert.match(app, /localStorage\.setItem\(key,JSON\.stringify\(st\)\)/, 'front persists lock state');
// entry gate: blocked user never reaches the network
assert.match(app, /loginLocalNoteAttempt_\(gateUser\)\)\{loginLocalRefreshGate_\(\);return;\}/,
  'authenticate short-circuits when locally locked');
// failures counted in catch; lock message shown
assert.match(app, /loginLocalRegisterFailure_\(user\)/, 'catch registers local failure');
assert.match(app, /Cuenta bloqueada temporalmente en este navegador/, 'lock toast');
// server lock also engages the local gate
assert.match(app, /e\.message==='LOGIN_LOCKED'/, 'server LOGIN_LOCKED handled');
assert.match(app, /Cuenta bloqueada temporalmente por intentos fallidos/, 'server-lock toast');
// LOGIN_LOCKED is not retried and is in the human error table
assert.match(app, /code!=='LOGIN_LOCKED'/, 'no retry on LOGIN_LOCKED');
assert.match(app, /LOGIN_LOCKED:'Cuenta bloqueada temporalmente/, 'human message registered');
// quota guard: no interval-based auth polling added
assert.doesNotMatch(app, /setInterval\([^)]*auth/i, 'no interval auth');
console.log('PASS: login lockout (backend + frontend local gate) + users cache');
