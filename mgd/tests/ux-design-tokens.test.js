'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// Single radius scale tokens.
for(const t of ['--radius-sm','--radius-md','--radius-lg','--radius-pill']){
  assert.match(css,new RegExp(t.replace(/-/g,'\\-')+':'),'token '+t+' defined in :root');
}
const dark=css.slice(css.indexOf('.theme-dark{'));
assert.match(dark,/--radius-sm:/,'dark theme also defines the radius scale');
// Core surfaces use the scale instead of ad-hoc radii in the new components.
assert.match(css,/\.sync-pill\{[^}]*border-radius:var\(--radius-pill\)/,'pill uses token radius');
assert.match(css,/\.student-search-result\{[^}]*border-radius:var\(--radius-md\)|#student-search-results\{[^}]*border-radius:var\(--radius-md\)/,'search results use token radius');
// Spacing rhythm: new components use 4px-multiple gaps.
assert.doesNotMatch(css,/\.sync-pill\{[^}]*gap:\s*[^;]*[16789]px/,'pill gap is on the 4px rhythm');
console.log('PASS: UX radius/spacing tokens are coherent (U-B)');
