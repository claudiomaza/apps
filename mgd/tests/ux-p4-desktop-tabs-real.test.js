'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P4 (correction, looked at with Moli): on desktop BOTH orientations must show the
// grouped tabs. The app's own mode machine (applyMobileNavigation) hides the
// sidebar in 'horizontal' and shows .mobile-primary-nav (overflow-x:auto) — that
// bar IS the horizontal scroll Claudio sees. On desktop we therefore:
//  - render grouped tabs in desktop-horizontal too (sidebar hidden, tabs visible),
//  - make the horizontal strip wrap instead of scrolling on desktop,
//  - never let the account popover stay open/cover the snap (it auto-opens in
//    headless runs; ensure it starts closed — it already does via <details>).
assert.match(css,/body\[data-mobile-nav="horizontal"\] \.desktop-tabs\{[^}]*display:flex[^}]*flex-wrap:wrap/,'desktop horizontal shows grouped tabs');
assert.match(css,/body\[data-mobile-nav="horizontal"\] \.mobile-primary-nav\{[^}]*flex-wrap:wrap[^}]*overflow-x:visible/,'desktop horizontal nav wraps, never scrolls');
assert.match(css,/body\[data-mobile-nav="horizontal"\] \.app-shell\{[^}]*grid-template-columns/,'horizontal shell keeps single column with tabs on top');
// Mobile keeps the scrollable chip strip (thumb swipe) — desktop-only change.
assert.match(css,/\.mobile-primary-nav\{[^}]*overflow-x:auto/,'mobile chip strip keeps horizontal scroll');
// Account popover must not cover the first snap: it is a <details> starting closed.
assert.doesNotMatch(html,/<details[^>]*id="account-menu"[^>]*\sopen/,'account menu starts closed');
console.log('PASS: UX P4 desktop grouped tabs in both orientations (no h-scroll bar)');
