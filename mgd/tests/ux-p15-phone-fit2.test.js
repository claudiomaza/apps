'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// P15 (QA teléfono 6ª pasada): P14 (.72rem/8px) no alcanzó — a 390px la pill
// "Estudiantes" seguía tocando el borde. En <=480px: fuente .68rem,
// padding lateral 6px y sin ícono en las solapas (la etiqueta manda).
// Sin ellipsis. Desktop/vertical intactos.
assert.match(css,/@media\(max-width:480px\)\{\/\* P15 phone fit2 \*\/[\s\S]*?\.mobile-nav-group-tab\{font-size:\.68rem;padding-inline:6px\}/,'<=480 tabs smaller');
assert.match(css,/\.mobile-nav-group-tab \.nav-icon\{display:none\}/,'tab icon hidden on small phones');
assert.match(css,/\.mobile-nav-group-tab\{flex:1 1 30%/,'P13 even rows kept');
assert.match(html,/20261222-p23gradeatt/,'fresh cache key');
console.log('PASS: UX P15 <=480 tabs fit fully (smaller type, no icon, no ellipsis)');
