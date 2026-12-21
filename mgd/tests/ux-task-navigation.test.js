'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const nav=html.slice(html.indexOf('sidebar-nav'),html.indexOf('</nav>',html.indexOf('sidebar-nav')));
// Task groups replace entity groups; every destination still exists exactly once in the sidebar nav.
const groups=[...nav.matchAll(/<summary>([\s\S]*?)<\/summary>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim());
assert.deepEqual(groups.slice(0,4),['≡ Hoy','▦ Clase','👥 Estudiantes','▤ Informes'], 'task groups: Hoy/Clase/Estudiantes/Informes (got '+JSON.stringify(groups)+')');
for(const tab of ['attendance','grades','assessments','topic','observations','students','statistics','libreta','admin','users','trajectory','trash']){
  assert.equal((nav.match(new RegExp('data-tab="'+tab+'"','g'))||[]).length,1,'sidebar has exactly one '+tab);
}
// Clase group holds the daily-work tabs in order.
const clase=nav.slice(nav.indexOf('▦ Clase'));
assert.deepEqual([...clase.matchAll(/data-tab="([^"]+)"/g)].slice(0,5).map(m=>m[1]),
  ['attendance','grades','topic','observations','assessments']);
// Desktop group labels + today entry pinned first inside Hoy is the summary link itself (Inicio).
assert.match(nav,/data-tab="summary"/,'Inicio (Hoy) destination kept');
// Admin-only destinations stay gated.
assert.match(html,/data-admin-only/,'admin gating kept');
assert.match(app,/data-admin-only/,'admin gating applied in JS');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX navigation is by task (F3)');
