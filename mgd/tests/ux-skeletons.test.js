'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// Skeleton blocks inside the loading overlay.
assert.match(html,/class="[^"]*skeleton/,'skeleton markup exists');
assert.match(css,/\.skeleton\{/,'skeleton style exists');
assert.match(css,/\.skeleton[^\{]*\{[^}]*animation:/,'skeleton shimmer animation exists');
// Reduced-motion users get a static skeleton (no shimmer).
const rm=css.slice(css.indexOf('prefers-reduced-motion'));
assert.match(rm,/\.skeleton\{[^}]*animation:\s*none/,'reduced-motion disables the shimmer');
console.log('PASS: UX loading skeleton with reduced-motion fallback (U-C)');
