'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P5 (Claudio): "el menu vertical esta bien como estaba y el horizontal esta
// bien como esta ahora. Ahora se rompio el vertical."
// The P3/P4 tab-strip rules were scoped only by width (@media min-width:851px),
// so they also hit the VERTICAL sidebar (the nav carries .desktop-tabs), turning
// its grouped <details> into pills and breaking it. Fix: the tab-strip treatment
// applies ONLY in horizontal mode; vertical keeps its original grouped sidebar.
assert.match(css,/body\[data-mobile-nav="horizontal"\] \.desktop-tabs\{[^}]*display:flex/,'tabs strip only in horizontal');
assert.match(css,/body\[data-mobile-nav="horizontal"\] \.mobile-primary-nav\{[^}]*flex-wrap:wrap[^}]*overflow-x:visible/,'horizontal strip wraps (P4 kept)');
// Every .desktop-tabs rule must be gated by an orientation on body
// (horizontal -> tabs, vertical -> restored). No width-only tab rule may remain.
const tabRules=[...css.matchAll(/([^{};]*\.desktop-tabs[^{}]*\{[^}]+\})/g)].map(m=>m[1]);
for(const r of tabRules)assert.match(r,/data-mobile-nav="(horizontal|vertical)"/,'every .desktop-tabs rule is orientation-gated: '+r.slice(0,80));
assert(tabRules.length>=4,'tab rules present but gated');
assert.match(css,/body\[data-mobile-nav="vertical"\] \.desktop-tabs[^{]*\{[^}]*display:block|body\[data-mobile-nav="vertical"\][^{]*\.sidebar-group\{[^}]*display:block/,'vertical nav explicitly restored to block/grouped layout');
assert.match(html,/id="navigation-mode"[\s\S]*value="horizontal"[\s\S]*value="vertical"/,'orientation selector intact (both modes remain)');
console.log('PASS: UX P5 vertical menu restored (tabs only in horizontal)');
