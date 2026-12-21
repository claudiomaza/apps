'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const start=app.indexOf('function emptyState(');
assert(start>=0,'emptyState helper exists');
const end=app.indexOf('\nfunction ',start+10);
const ctx={document:{addEventListener(){}},esc:x=>String(x)};vm.runInNewContext(app.slice(start,end>0?end:app.length)+';globalThis.e=emptyState;',ctx);
const e=ctx.e;
// Message + optional action button with data-action.
const html=e('Todavía no hay clases registradas.','Crear la primera clase','new-class');
assert.match(html,/empty-state/,'carries empty-state class');
assert.match(html,/Todavía no hay clases registradas/,'shows the message');
assert.match(html,/data-action="new-class"/,'carries the action hook');
assert.match(html,/Crear la primera clase/,'shows the action label');
// Without action: message only, no button.
assert.doesNotMatch(e('Sin resultados para estos filtros.'),/<button/);
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX empty states carry a next step (F6)');
