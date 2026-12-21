'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P13 (4ª pasada QA teléfono 390x844): P10/P11/P12 intentaron nowrap+scroll y
// shrink+ellipsis; en Moli las solapas SIEMPRE parten 3+2. Físicamente no
// entran las 5 etiquetas completas en 390px sin recorte. Decisión final:
// dos filas parejas y legibles (wrap con flex 1 1 30%), sin ellipsis, sin
// scroll horizontal. Se asume la fila partida como diseño (3+2 alineadas a
// la izquierda, como botones de filtro). Sincronizar duplicado oculto en
// móvil se mantiene (P12). Solo <=850px; desktop y vertical intactos.
const phone=css.slice(css.indexOf('@media(max-width:850px){/* P10'));
assert.ok(phone.length>40,'phone block present');
assert.match(phone,/\.mobile-nav-group-tabs\{[^}]*flex-wrap:wrap/,'tabs wrap in two even rows (accepted)');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*flex:1 1 30%/,'tabs share rows evenly (3+2)');
assert.match(phone,/\.mobile-nav-group-tab\{[^}]*text-overflow:clip/,'full labels, no ellipsis (kept)');
assert.match(phone,/\.mobile-primary-nav \.sync-nav-item\{[^}]*display:none/,'single sync affordance (kept)');
console.log('PASS: UX P13 phone — two even full-label tab rows; no ellipsis, no h-scroll');
