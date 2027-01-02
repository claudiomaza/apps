'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const qa=css.slice(css.indexOf('UI E2E 2027-01-01'));
assert.ok(qa.length>0,'bloque UI E2E presente');
// Registros de la escuela (admin) como tarjetas en mobile
assert.match(html,/<table class="admin-table table-cards">[\s\S]{0,400}id="admin-records"/,'registros con table-cards');
// Clase actual legible en oscuro
assert.match(qa,/body\.theme-dark \.class-context-current\{background:var\(--card\);color:var\(--ink\)\}/,'clase actual oscuro');
// Titulo de carga con color explicito en ambos temas
assert.match(qa,/\.app-loading strong\{color:var\(--ink\)\}/,'loading strong color');
assert.match(qa,/body\.theme-dark \.app-loading strong\{color:var\(--ink\)\}/,'loading strong oscuro');
// Celdas vacias / colspan en tarjetas: ancho completo, sin colapso vertical
assert.match(qa,/\.table-cards td\.empty,\.table-cards td\[colspan\]\{[^}]*width:100%/, 'empty full width');
assert.match(qa,/\.table-cards td\.empty,\.table-cards td\[colspan\]\{[^}]*white-space:normal/, 'empty envuelve');
// En tarjetas no va sticky ni ancho minimo de acciones
assert.match(qa,/\.table-wrap:has\(\.table-cards\) \.admin-table td:last-child\{position:static/, 'acciones sin sticky en tarjetas');
assert.match(qa,/body\.theme-dark h1,body\.theme-dark h2,body\.theme-dark h3\{color:var\(--ink\)\}/,'titulos oscuro');
assert.match(qa,/body\.theme-dark \.helper\{background:var\(--card\);color:var\(--muted\)\}/,'helper oscuro sin fondo claro');
assert.match(qa,/body\.theme-dark input,body\.theme-dark select,body\.theme-dark textarea\{[^}]*color:var\(--ink\)/,'inputs oscuro');
assert.match(qa,/body\.theme-dark \.app-main \.sync-help\{background:var\(--card\)/, 'sync-help oscuro sin fondo claro');
assert.match(qa,/body\.theme-dark \.privacy-note\{background:var\(--card\)/, 'privacy oscuro');
const sutil=css.slice(css.indexOf('UI sutil 2027-01-01'));
assert.ok(sutil.length>0,'bloque UI sutil presente');
assert.match(sutil,/\.toast\{[^}]*background:var\(--card\)!important/, 'toast sutil tarjeta');
assert.match(sutil,/\.toast\[data-state=error\]\{[^}]*background:#fdf0ee/, 'toast error suave');
const darkToast=sutil.slice(sutil.indexOf('body.theme-dark .toast{'));
assert.match(darkToast,/body\.theme-dark \.toast\{background:var\(--card\)!important/, 'toast oscuro sutil');
assert.match(sutil,/\.app-sidebar\{background:var\(--card\)/, 'barra vertical tarjeta');
assert.match(sutil,/body\[data-mobile-nav=.vertical.\] \.desktop-tabs \.sidebar-link\{border:0;background:transparent/, 'links vertical sin pill');
assert.match(sutil,/\.sidebar-link\.active[^}]*background:var\(--mint\)/, 'activo mint sutil');
const fotos=css.slice(css.indexOf('UI fotos 2027-01-02'));
assert.ok(fotos.length>0,'bloque UI fotos presente');
assert.match(fotos,/\.sync-pill\[hidden\]\{display:none!important\}/,'pill sync oculta antes del login');
assert.match(fotos,/body\.app-loading-active #app-loading\{margin:14px auto 0\}/,'carga pegada al login');
assert.match(fotos,/\.toast\{top:auto;bottom:/,'toast abajo liviano');
assert.match(fotos,/#sync-refresh\{[^}]*white-space:nowrap/,'Actualizar sin corte de palabra');
assert.match(fotos,/\.attendance-rows>tr>td[^}]*min-width:0!important/,'asistencia sin min-width que corta');
assert.match(fotos,/\.trajectory-structure \.record-filters[^}]*grid-template-columns:minmax\(0,1fr\)/,'trayectoria 1 columna mobile');
assert.match(fotos,/body\.theme-dark \.trajectory-structure[^}]*background:var\(--card\)/,'trayectoria oscura sin caja blanca');
assert.match(fotos,/\.admin-step>summary\{display:flex/,'pasos admin flex');
assert.match(fotos,/\.step-number\{[^}]*border-radius:50%/,'step-number circulo');
assert.match(fotos,/\.admin-step>summary>span:nth-child\(2\)\{display:flex;flex-direction:column/,'paso titulo/sub separado');
const toastFin=css.slice(css.indexOf('Toast compacto final 2027-01-02'));
assert.match(toastFin,/\.toast\{[^}]*max-height:120px!important/, 'toast final compacto');
assert.match(html,/styles\.css\?v=20270102-nocache1/, 'css cache-bust nuevo');
const carga=css.slice(css.indexOf('Carga compacta 2027-01-02'));
assert.match(carga,/body\.app-loading-active #app-loading\.app-loading\{[^}]*max-width:min\(360px/, 'carga compacta sin caja grande');
assert.match(carga,/\.app-loading-skeletons\{display:none/, 'skeletons fuera de la carga');
assert.doesNotMatch(css,/Appbar vertical 2027-01-02/, 'appbar vertical revertido por pedido de Claudio');
assert.match(app,/mobile-primary-nav \[data-tab\][\s\S]*?syncHorizontalGroups\(null\)/, 'colapsa el panel horizontal al elegir opcion');
const nocache=css.slice(css.indexOf('Sin cache total 2027-01-02'));
assert.match(nocache,/#attendance-list tr>td[^}]*background:var\\(--card\\)/, 'asistencia/notas sin fondo blanco fijo');
assert.match(nocache,/#sync-sidebar-label\\{[^}]*overflow:visible/, 'enviar a la planilla visible en vertical');
console.log('PASS: UI E2E admin movil + oscuro (registros, vacios, contraste)');
