'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P14 (QA teléfono, 5ª pasada): con P13 (filas 3+2) la solapa "Estudiantes"
// desbordaba el borde derecho a 390px. Ajuste solo <=480px: solapas con
// fuente y padding laterales reducidos para que la etiqueta completa entre.
// Sin ellipsis (se mantiene texto completo) y sin tocar desktop/vertical.
assert.match(css,/@media\(max-width:480px\)\{\/\* P14 phone fit \*\/[\s\S]*?\.mobile-nav-group-tab\{font-size:\.72rem;padding-inline:8px\}/,'phone <=480 tabs shrink font/padding');
assert.match(css,/\.mobile-nav-group-tab\{flex:1 1 30%/,'P13 even rows kept');
assert.match(css,/\.mobile-nav-group-tab\{[^}]*text-overflow:clip/,'full labels, no ellipsis (kept)');
console.log('PASS: UX P14 phone <=480 tabs fit fully (Estudiantes within the pill)');
