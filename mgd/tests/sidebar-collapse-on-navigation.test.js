'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
function extractFunction(name){
  const start=app.indexOf(`function ${name}(`);assert.notEqual(start,-1,`${name} exists`);
  const open=app.indexOf('{',start);let depth=0;
  for(let i=open;i<app.length;i++){
    if(app[i]==='{')depth++;
    else if(app[i]==='}'&&--depth===0)return app.slice(start,i+1);
  }
  throw new Error(`unterminated ${name}`);
}
function runClose(initial,desktop){
  const state=new Set(initial),calls=[];
  const classList={contains:x=>state.has(x),add:x=>state.add(x),remove:x=>state.delete(x)};
  const shell={classList};
  const fn=new Function('document','matchMedia','syncSidebarNavigation',`return (${extractFunction('closeAppSidebar')})`)(
    {querySelector:selector=>selector==='.app-shell'?shell:null},
    ()=>({matches:desktop}),
    ()=>calls.push('sync'),
  );
  fn();return {state,calls};
}
let result=runClose([],true);
assert(!result.state.has('sidebar-collapsed'),'choosing a destination in desktop vertical mode must keep the sidebar available for the next navigation');
assert.deepEqual(result.calls,['sync']);
result=runClose(['sidebar-collapsed','sidebar-popup-open'],true);
assert(result.state.has('sidebar-collapsed'),'closing a desktop popup must keep the collapsed layout');
assert(!result.state.has('sidebar-popup-open'),'navigation from the popup closes only the popup');
result=runClose(['sidebar-open'],false);
assert(!result.state.has('sidebar-open'),'mobile navigation closes its drawer');
assert.deepEqual(result.calls,['sync']);
console.log('Sidebar remains usable after desktop section navigation; popup/mobile overlays close PASS');
