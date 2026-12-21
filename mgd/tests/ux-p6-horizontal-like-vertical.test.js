'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P6 (Claudio): "hagamso que asi como quedo el menu vertical sea el horizontal."
// Horizontal earns the vertical's grouped structure: group labels (Hoy / Clase /
// Estudiantes / Informes / Administración) as visible headings, links under them,
// grouped in the horizontal appbar. Vertical (P5) stays untouched.
for(const g of ['≡ Hoy','▦ Clase','👥 Estudiantes','▤ Informes','Administración'])
  assert.match(html,new RegExp('data-nav-group="[^"]+"[^>]*>'+g.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'</button>'),'group tab present (P7): '+g);
assert.match(html,/data-nav-group="daily"[^>]*>▦ Clase<\/button>/,'daily group is a visible tab (P7)');
assert.match(html,/data-nav-group="daily"/,'daily group tab in horizontal nav (P7)');
assert.match(html,/data-nav-group="admin"/,'admin group tab in horizontal nav (P7)');
// The horizontal nav is a wrapping grouped layout on desktop, not a flat scroll strip.
assert.match(css,/body\[data-mobile-nav="horizontal"\] \.mobile-primary-nav\{[^}]*flex-wrap:wrap/,'horizontal nav wraps');
assert.match(css,/\.mobile-nav-group-tabs\{[^}]*display:flex[^}]*flex-wrap:wrap/,'group tabs row (P7)');
assert.match(css,/\.mobile-nav-panel\[hidden\]/,'collapsed panel hidden (P7)');
assert.match(css,/\.mobile-nav-group-tab\.active/,'active group tab marked (P7)');
// Vertical untouched: its tab rules stay horizontal-only, restoration rules stay.
assert.match(css,/body\[data-mobile-nav="vertical"\] \.desktop-tabs\{[^}]*display:block/,'vertical restored (P5) intact');
assert.doesNotMatch(css,/body\[data-mobile-nav="vertical"\][^{]*\.mobile-nav-group\{[^}]*display:none/,'no rule hides horizontal groups in vertical by breaking it');
// Mobile: groups stack vertically with labels (same wrapper, narrow layout) —
// handled by the same flex-wrap rules within max-width, so no mobile regression.
console.log('PASS: UX P6 horizontal mirrors vertical groups (labels + grouped links)');
