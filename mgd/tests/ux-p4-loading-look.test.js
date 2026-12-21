'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// P4 (correction): the loading card must LOOK like the app it precedes.
// - skeletons mirror the real shell: a toolbar row (title + action) then content rows.
// - the shimmer must actually animate (a later .skeleton{animation:none} override
//   from reduced-motion duplicates killed it) — keep the keyframes, drop the kill
//   outside the reduced-motion query.
assert.match(html,/class="app-loading-skeletons"/,'skeletons present');
assert.match(css,/\.app-loading-skeletons\{[^}]*width:100%/,'skeletons full width');
assert.match(css,/\.skeleton\{[^}]*animation:skeleton-shimmer/,'skeleton shimmer animates');
// The unconditional kill-switch must be gone (only inside prefers-reduced-motion).
const kills=[...css.matchAll(/\.skeleton\{animation:none[^}]*\}/g)];
for(const k of kills){const before=css.slice(Math.max(0,k.index-120),k.index);assert.match(before,/prefers-reduced-motion/,'skeleton animation kill only under reduced-motion');}
assert.match(css,/@keyframes skeleton-shimmer/,'shimmer keyframes defined');
assert.match(html,/app-loading-head[\s\S]*app-loading-copy[\s\S]*app-loading-skeletons/,'head/copy then skeletons below');
console.log('PASS: UX P4 loading skeletons mirror the app shell and actually shimmer');
