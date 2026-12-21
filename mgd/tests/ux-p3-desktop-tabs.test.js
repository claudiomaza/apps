'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P3 (Claudio): on desktop the section buttons must read as grouped tabs — like the
// vertical sidebar — not as a row that overflows horizontally. The sidebar already
// groups Hoy/Clase/Estudiantes/Informes/Administración; on desktop those groups
// render as a tab strip (no horizontal scroll), and grouped actions wrap instead.
assert.match(html,/class="sidebar-nav desktop-tabs"/,'sidebar nav doubles as desktop tab strip');
assert.match(css,/\.desktop-tabs/,'desktop-tabs styling defined');
assert.match(css,/\.desktop-tabs\s*\{[^}]*flex-wrap:wrap/,'tab strip wraps (no horizontal scroll)');
assert.match(css,/\.desktop-tabs\s*\{[^}]*overflow-x:visible/,'tab strip never scrolls sideways');
assert.match(css,/@media\(min-width:851px\)\{[\s\S]*?\.desktop-tabs/,'tab-strip behaviour scoped to desktop');
assert.match(css,/\.desktop-tabs \.sidebar-group\{[^}]*display:contents/,'group wrappers dissolve so links flow as tabs');
assert.match(css,/\.desktop-tabs \.sidebar-group>summary\{[^}]*display:none/,'group summaries (details) hidden in tab-strip mode');
assert.match(css,/\.toolbar-actions\{[^}]*flex-wrap:wrap/,'view action buttons wrap instead of overflowing');
assert.doesNotMatch(css,/\.section-heading[^{]*\{[^}]*overflow-x:auto/,'section headings never scroll sideways');
console.log('PASS: UX P3 desktop grouped tabs (sidebar groups as tabs, no horizontal scroll)');
