'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P12 (3ª pasada QA teléfono 390x844): P11 salió mal — las solapas quedaron
// recortadas («Estuc», «Admini») y Sincronizar siguió en su propia fila.
// Veredicto de diseño: (a) solapas en UNA fila deslizable (nowrap +
// overflow-x:auto, etiquetas completas, sin ellipsis) — el scroll horizontal
// en la solapa es aceptable porque la fila del panel queda a la vista;
// (b) en móvil el botón Sincronizar de la barra duplica el grande del
// panel de sync: se oculta (queda el del panel, a todo ancho como antes);
// en la pantalla de inicio el panel de sync ya está visible junto a los
// filtros, así que podés sincronizar en la misma vista.
// Solo <=850px. Desktop y vertical intactos.
const phone=css.slice(css.indexOf('@media(max-width:850px){/* P10'));
assert.ok(phone.length>40,'phone block present');
assert.match(phone,/\.mobile-nav-group-tabs\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto/,'tabs: one swipeable row, no wrap');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*flex:0 0 auto/,'tabs keep full labels (no shrink/ellipsis)');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*text-overflow:clip/,'tabs show full labels, ellipsis reverted (P11)');
assert.match(phone,/\.mobile-primary-nav \.sync-nav-item\{[^}]*display:none/,'duplicated sync hidden on phone (panel sync remains)');
assert.match(phone,/\.mobile-nav-panel \.mobile-nav-item:last-child\{margin-left:0\}/,'no floating last item (kept)');
console.log('PASS: UX P12 phone — swipeable tab row with full labels; single sync affordance');
