'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P2-1: one primary action per view — the sticky action bar reuses the EXISTING
// primary button (attendance save / grades-session save) on small screens, without
// duplicating ids nor adding any new primary-styled button.
assert.match(html,/class="primary-action-bar"/,'sticky action bar exists');
assert.match(html,/id="save-attendance-session"/,'attendance save stays the single instance');
assert.equal((html.match(/id="save-attendance-session"/g)||[]).length,1,'no duplicated attendance save id');
assert.equal((html.match(/id="save-grade-session"/g)||[]).length,1,'no duplicated grade save id');
assert.match(html,/id="view-attendance"[\s\S]*?class="primary-action-bar"[\s\S]*?id="save-attendance-session"/,'attendance bar wraps its save button');
assert.match(html,/id="view-grades"[\s\S]*?class="primary-action-bar"[\s\S]*?id="save-grade-session"/,'grades bar wraps its save button');
// Sticky bottom, thumb-friendly, respects the iPhone safe area; inert on desktop.
assert.match(css,/\.primary-action-bar\{[^}]*position:sticky[^}]*bottom:calc\(env\(safe-area-inset-bottom\)/,'sticky with safe-area inset');
assert.match(css,/\.primary-action-bar\{[^}]*position:sticky/,'bar is sticky');
assert.match(css,/@media\(min-width:851px\)\{[^}]*\.primary-action-bar\{[^}]*display:block[^}]*position:static/,'bar is a plain inline block on desktop (button keeps its place)');
// The bar holds ONLY the existing primary (no second primary-styled control inside it).
const barBlocks=[...html.matchAll(/<div class="primary-action-bar"[^>]*>([\s\S]*?)<\/div>/g)].map(m=>m[1]);
assert(barBlocks.length>=2,'both bars found');
for(const b of barBlocks)assert.equal((b.match(/primary-button/g)||[]).length,1,'exactly one primary inside each bar');
console.log('PASS: UX P2 one primary action, sticky on mobile (reused button, no new primary)');
