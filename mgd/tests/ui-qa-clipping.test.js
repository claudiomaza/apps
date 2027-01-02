'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const qa = css.slice(css.indexOf('UI QA 2027-01-01'));
assert.ok(qa.length > 0, 'bloque UI QA presente al final de styles.css');
// P1: nav inferior mobile sin clamp ni nowrap; envuelve en 2+ lineas
assert.match(qa, /\.mobile-bottom-nav \.mobile-nav-item small\{[^}]*white-space:normal/, 'nav inferior: etiqueta envuelve');
assert.match(qa, /\.mobile-bottom-nav \.mobile-nav-item small\{[^}]*overflow:visible/, 'nav inferior: sin recorte');
// P1: icono sin caja fija
assert.match(qa, /\.mobile-nav-item>span\{height:auto/, 'icono nav sin alto fijo');
// P1: ruta de clase / perfil sin ellipsis mudo
assert.match(qa, /\.mobile-class-route,[^{]*\{[^}]*text-overflow:clip/, 'ruta de clase sin ellipsis');
// P2: nombre en resumen sin ellipsis
assert.match(qa, /\.summary-grade-item strong\{[^}]*white-space:normal/, 'resumen: nombre envuelve');
// P2: grids de 2 col con minmax(0,1fr) + hijos min-width:0
assert.match(qa, /\.two-col,.grade-entry-fields\{grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)\}/, 'grids seguros');
// P2: panel no amputa (clip en vez de hidden)
assert.match(qa, /\.app-main>\.panel\{overflow:clip\}/, 'panel overflow clip');
// P3: targets tactiles 44px
assert.match(qa, /\.row-actions button,[^{]*\{min-height:44px\}/, 'botones de fila 44px');
assert.match(qa, /\.student-actions button\{min-height:44px\}/, 'botones estudiante 44px');
console.log('PASS: UI QA clipping fixes (P1-P3)');
