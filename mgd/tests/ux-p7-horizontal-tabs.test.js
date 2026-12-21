'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// P7 (Claudio): "la idea es que tenga en horizontal Hoy Clase Estudiantes
// Informes Administración y cuando seleccionas aparezcan las opciones debajo
// como hace en el menu vertical." -> group tabs on top; options panel below;
// the active tab's group is the open one (like the vertical <details open>).
for(const g of ['today','daily','mine','info','admin'])
  assert.match(html,new RegExp('data-nav-group="'+g+'"'),'group tab: '+g);
for(const lbl of ['≡ Hoy','▦ Clase','👥 Estudiantes','▤ Informes','Administración'])
  assert.match(html,new RegExp('data-nav-group="[^"]+"[^>]*>'+lbl.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'</button>'),'group tab label: '+lbl);
assert.match(html,/class="mobile-nav-panel" id="mobile-nav-panel"/,'options panel below the tabs');
assert.match(html,/data-panel-group="daily"/,'panel for daily group');
assert.match(html,/data-panel-group="admin"/,'panel for admin group');
assert.match(html,/id="sync-nav-button"[^>]*>[\s\S]*?synced|id="sync-nav-button" class="mobile-nav-item sync-nav-item"/,'quick-sync kept');
// panels are hidden unless their group is the open one (JS-driven .open class; CSS contract)
assert.match(css,/\.mobile-nav-panel\[hidden\]\{display:none/,'collapsed panel hidden');
assert.match(css,/body\[data-mobile-nav="horizontal"\] \.mobile-nav-group-tabs\{[^}]*display:flex/,'tabs row');
assert.match(css,/\.mobile-nav-group-tab\.active/,'active group tab marked');
// vertical untouched by P7
assert.match(css,/body\[data-mobile-nav="vertical"\] \.desktop-tabs\{display:block/,'vertical restored (P5) intact');
// Behavior: sync the exposed group from the visible tab (pure helper if present)
const m=app.match(/function syncHorizontalNavGroup\(activeTab\)\{[\s\S]*?\n\}/);
assert.ok(m,'syncHorizontalNavGroup helper present');
const ctx={}; vm.createContext(ctx); vm.runInContext(m[0]+';this.f=syncHorizontalNavGroup;',ctx);
assert.equal(ctx.f('attendance'),'daily','attendance opens Clase');
assert.equal(ctx.f('grades'),'daily');
assert.equal(ctx.f('summary'),'today','summary opens Hoy (Inicio panel)');
assert.equal(ctx.f('students'),'mine');
assert.equal(ctx.f('statistics'),'info');
assert.equal(ctx.f('trash'),'admin');
assert.equal(ctx.f('whatever'),'today','unknown falls back to Hoy');
console.log('PASS: UX P7 horizontal group tabs + options below (like vertical)');
