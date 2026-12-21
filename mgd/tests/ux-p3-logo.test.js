'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P3 (Claudio): the "MGD" monogram is redundant (topbar brand + sidebar mark +
// loading mark all say MGD). Replace the sidebar/loading monogram with a clean
// inline glyph (book/gradebook stroke icon, aria-hidden) and keep the full name
// text next to it; remove the literal "MGD" monogram text nodes.
assert.doesNotMatch(html,/<span class="sidebar-mark"[^>]*>\s*MGD\s*<\/span>/,'sidebar MGD monogram removed');
assert.doesNotMatch(html,/<span class="loading-mark"[^>]*>\s*MGD\s*<\/span>/,'loading MGD monogram removed');
assert.match(html,/class="sidebar-mark"[^>]*><svg[^>]*aria-hidden="true"/,'sidebar mark is now an svg glyph');
assert.match(html,/class="loading-mark"[^>]*><svg[^>]*aria-hidden="true"/,'loading mark is now an svg glyph');
assert.match(html,/sidebar-brand-copy">Módulo de gestión docente/,'full name kept beside the glyph');
assert.match(css,/\.sidebar-mark svg,[^{]*\{[^}]*(width|height):(20|22|24)px/,'glyph sized in sidebar mark');
console.log('PASS: UX P3 logo glyph replaces redundant MGD monogram (sidebar + loading)');
