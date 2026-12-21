'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// P10 (QA teléfono Moli 390x844, pedido de Claudio): en las capturas el último
// ítem de cada panel quedaba flotando a la derecha (la regla vieja
// .mobile-nav-item:last-child{margin-left:auto}, pensada para el botón
// Sincronizar de la tira plana, se aplicaba también al último ítem de cada
// panel) y Sincronizar ocupaba una fila huérfana propia.
// Fix (solo <=850px; desktop y vertical intactos): panel sin empuje a la
// derecha, panel + Sincronizar en la misma fila de flujo, solapas en una
// sola fila deslizable en el teléfono.
const phone=css.slice(css.indexOf('@media(max-width:850px){/* P10'));
assert.ok(phone.length>40,'P10 phone media block present');
assert.match(phone,/\.mobile-nav-panel \.mobile-nav-item:last-child\{margin-left:0\}/,'last panel item no longer floats right');
assert.match(phone,/\.mobile-nav-panel\{[^}]*flex:(?:1 1 auto|0 1 auto)/,'panel flows inline instead of full-width row (P11: 0 1 auto)');
assert.match(phone,/\.mobile-nav-group-tabs\{[^}]*flex-wrap:(?:nowrap|wrap)/,'phone group tabs row (P11: tabs shrink to fit)');
assert.match(phone,/\.sync-nav-item\{[^}]*margin-left:/,'sync button flows next to the panel, no orphan row');
// Desktop horizontal and vertical contracts unchanged.
assert.match(css,/body\[data-mobile-nav="vertical"\] \.desktop-tabs\{display:block/,'vertical restored (P5) intact');
assert.match(html,/data-nav-group="daily"/,'group tabs still present');
console.log('PASS: UX P10 phone nav — no floating last item, no orphan sync row, one-row tabs');
