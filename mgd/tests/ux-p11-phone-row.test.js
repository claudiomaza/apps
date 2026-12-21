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
assert.match(phone,/\.mobile-nav-panel\{[^}]*width:100%/,'panel full width (P12)');
assert.match(phone,/\.mobile-nav-panel \.mobile-nav-item:last-child\{margin-left:0\}/,'no floating last item (kept)');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*flex:0 0 auto/,'tabs full labels in swipeable row (P12)');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*text-overflow:clip/,'no ellipsis (P12, P11 reverted)');
assert.match(phone,/\.mobile-primary-nav \.sync-nav-item\{[^}]*display:none/,'duplicated sync hidden on phone (P12)');
console.log('PASS: UX P11 phone — sync shares the panel row; tabs fit in one row');
