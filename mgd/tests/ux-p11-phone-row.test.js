'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P11 (QA teléfono 2ª pasada, 390x844): tras P10 el ítem flotante se fue, pero
// Sincronizar seguía en su propia fila a la derecha (el panel es flex:1 y
// ocupa la fila entera) y las solapas partían en 2+3 (nowrap no aplicó: otra
// regla .mobile-primary-nav con overflow-x:auto + wrap previo ganaba).
// Fix P11 (solo <=850px): panel a ancho natural con Sincronizar pegado a su
// derecha en una sola fila; solapas 5-en-una-fila que encogen (texto reducido
// en <=480px). Desktop y vertical intactos.
const phone=css.slice(css.indexOf('@media(max-width:850px){/* P10'));
assert.ok(phone.length>40,'phone block present');
assert.match(phone,/\.mobile-nav-panel\{[^}]*flex:0 1 auto/,'panel natural width (sync shares its row)');
assert.match(phone,/\.mobile-nav-panel \.mobile-nav-item:last-child\{margin-left:0\}/,'no floating last item (kept)');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*flex:1 1 0[^}]*overflow:hidden/,'tabs shrink to fit one row');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*text-overflow:ellipsis/,'tab labels ellipsized before overflowing');
assert.match(phone,/\.mobile-primary-nav \.sync-nav-item\{[^}]*margin-left:auto/,'sync pinned right on the panel row');
console.log('PASS: UX P11 phone — sync shares the panel row; tabs fit in one row');
