'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Coarse pointers get >=44px targets on the interactive primitives.
assert.match(css,/\(pointer: coarse\)/,'coarse-pointer media query exists');
const coarse=css.slice(css.indexOf('(pointer: coarse)'));
assert.match(coarse,/min-height:\s*44px/,'coarse targets are at least 44px');
assert.match(coarse,/button[^{]*\{[^}]*min-height:\s*44px|button,[^{]*\{[^}]*min-height:\s*44px/,'buttons grow on coarse pointers');
assert.match(coarse,/\.sidebar-link/,'sidebar links covered');
// No horizontal overflow risk: wide tables keep their scroll container.
assert.match(css,/\.table-wrap\{[^}]*overflow-x:\s*auto/,'tables scroll inside their wrap');
// Viewport already correct.
assert.match(html,/name="viewport"[^>]*width=device-width/,'viewport meta present');
console.log('PASS: UX coarse-pointer touch targets and no-overflow tables (F8)');
