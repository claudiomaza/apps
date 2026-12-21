'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P3 (Claudio): the login loading card squeezed the skeletons beside the text
// ("skeleton que no es donde va el texto"). Restructure: icon + title + status
// on top, skeletons as a full-width block UNDER the text, mirroring the app
// shell (toolbar row, then content rows) the user is about to see.
assert.match(html,/class="app-loading-copy"/,'loading copy wrapper exists');
assert.match(html,/class="app-loading-skeletons"/,'skeletons block exists');
const copyIdx=html.indexOf('app-loading-copy'),skelIdx=html.indexOf('app-loading-skeletons');
assert(copyIdx>=0&&skelIdx>copyIdx,'skeletons render after (below) the copy');
assert.match(css,/\.app-loading\{[^}]*flex-direction:column[^}]*align-items:stretch/,'loading card stacks vertically, aligned to content width');
assert.match(css,/\.app-loading-skeletons\{[^}]*width:100%/,'skeletons span the card width');
assert.match(css,/\.app-loading-head\{[^}]*display:flex/,'head row (glyph+text) is a flex row');
console.log('PASS: UX P3 loading card: text on top, skeletons below full-width');
