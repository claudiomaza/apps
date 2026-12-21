'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P9 (QA phone 390x844 con Moli): el popover "Mi perfil" tapaba todo el menú.
// Causa: .account-popover no tenía regla de ocultamiento; dependía del UA
// (<details> cerrado). En motores que no lo aplican, el popover se ve abierto.
// Fix: ocultarlo explícitamente cuando el menú no está abierto.
assert.match(css,/\.account-menu:not\(\[open\]\) \.account-popover\{display:none/,'closed account popover explicitly hidden');
assert.match(css,/\.account-popover\{[^}]*position:absolute/,'open popover keeps absolute positioning');
// The phone layout of the horizontal nav itself (visible in QA captures):
assert.match(html,/class="mobile-nav-group-tabs"/,'phone: group tabs row present');
assert.match(css,/\.mobile-nav-group-tab\{[^}]*min-height:40px/,'phone tabs at least 40px tall');
assert.match(css,/\.mobile-nav-panel\[hidden\]\{display:none/,'phone: collapsed panel hidden');
console.log('PASS: UX P9 closed profile popover hidden; phone nav contract intact');
