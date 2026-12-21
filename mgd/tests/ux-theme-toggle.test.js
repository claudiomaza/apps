'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// Visible toggle button in the account popover.
assert.match(html,/id="theme-toggle"/,'theme toggle button exists in markup');
assert.match(html,/id="theme-icon"/,'theme icon exists');
assert.match(html,/id="theme-label"/,'theme label exists');
assert.match(html,/aria-pressed="false"/,'toggle exposes aria-pressed');
// System preference is honored only when the user never chose.
assert.match(app,/prefers-color-scheme: dark/,'system dark preference is consulted');
assert.match(app,/localStorage\.getItem\('notasTheme'\)/,'stored choice wins over system');
assert.match(app,/matchMedia/,'matchMedia used for the system check');
// Initial theme resolution is a pure, testable decision.
const start=app.indexOf('function initialTheme(');
assert(start>=0,'initialTheme exists');
const end=app.indexOf('\nfunction ',start+10);
const ctx={matchMedia:q=>({matches:q.includes('dark'),media:q})};
vm.runInNewContext(app.slice(start,end>0?end:app.length)+';globalThis.f=initialTheme;',ctx);
assert.equal(ctx.f(null,true),'dark');
assert.equal(ctx.f(null,false),'light');
assert.equal(ctx.f('light',true),'light');
assert.equal(ctx.f('dark',false),'dark');
// Dark token set exists (28+ token overrides already in stylesheet).
assert.match(css,/\.theme-dark\{/,'theme-dark token block exists');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX dark mode is reachable and respects the system (U-A)');
