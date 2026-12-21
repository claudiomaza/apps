'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P2-2: on narrow screens the roster-style tables become stacked cards (display:block),
// keeping the same cells/order (no DOM change, no JS). Scoped to lists where a card
// reads better than horizontal scrolling.
assert.match(css,/\.table-cards/,'opt-in card class defined');
assert.match(css,/@media\(max-width:760px\)\{[\s\S]*?\.table-cards[^{]*\{[^}]*display:block/,'narrow: table becomes block');
assert.match(css,/\.table-cards tbody tr\{[^}]*display:block/,'rows become blocks (cards)');
assert.match(css,/\.table-cards td\{[^}]*display:block/,'cells stack inside the card');
assert.match(css,/\.table-cards thead\{[^}]*position:absolute/,'header hidden without breaking a11y (sr-only)');
console.log('PASS: UX P2 stacked table cards on narrow screens (CSS only)');
