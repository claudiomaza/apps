'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// P8 (Claudio): "cuando hago clic en los botones no se despliega nada".
// Root cause: the P7 delegated handler for .mobile-nav-group-tab was never
// inserted (guard condition never matched), so tabs never opened a panel.
assert.match(app,/closest\('\.mobile-nav-group-tab'\)/,'delegated click handler for group tabs exists');
assert.match(app,/syncHorizontalGroups\(g\)/,'handler opens the tapped group via syncHorizontalGroups');
assert.match(app,/function syncHorizontalGroups\(group\)/,'syncHorizontalGroups helper present');
assert.match(app,/syncHorizontalGroups\(hGroup\)/,'syncSidebarNavigation syncs panel from visible tab via the same helper');
assert.match(app,/const hGroup=syncHorizontalNavGroup\(/,'hGroup derived from the visible tab');
// Behavior with a minimal fake DOM.
const el=(g)=>{const n={dataset:{navGroup:g},attrs:{},classList:{v:new Set(),toggle(k,on){on?this.v.add(k):this.v.delete(k)},contains(k){return this.v.has(k)}},setAttribute(k,v){this.attrs[k]=v}};return n};
const tabs=['today','daily','mine','info','admin'].map(el);
const panels=['today','daily','mine','info','admin'].map(g=>{const n=el(g);n.hidden=true;n.dataset.panelGroup=g;return n});
const ctx={}; vm.createContext(ctx);
const helper=app.match(/function syncHorizontalGroups\(group\)\{[\s\S]*?\n\}/);
assert.ok(helper,'helper extractable');
vm.runInContext(helper[0]+';this.f=syncHorizontalGroups;',Object.assign(ctx,{$$:q=>q.includes('group-tab')?tabs:panels}));
ctx.f('daily');
assert.deepEqual(tabs.map(t=>t.classList.contains('active')),[false,true,false,false,false],'Clase tab active');
assert.deepEqual(panels.map(p=>p.hidden),[true,false,true,true,true],'Clase panel open, others hidden');
assert.equal(tabs[1].attrs['aria-expanded'],'true','aria-expanded true on open tab');
ctx.f('admin');
assert.deepEqual(panels.map(p=>p.hidden),[true,true,true,true,false],'Admin panel open');
console.log('PASS: UX P8 group tabs open their panel on click (syncHorizontalGroups)');
