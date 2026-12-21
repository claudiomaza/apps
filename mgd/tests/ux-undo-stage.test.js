'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
// toast must accept an optional action (button) rendered inside #toast.
const ti=app.indexOf('function toast('); assert(ti>=0,'toast exists');
const tb=app.slice(ti,app.indexOf('\n',ti));
assert.match(tb,/action/,'toast signature accepts an action');
const tstart=ti, tend=app.indexOf('\nfunction ',ti+10);
const tbody=app.slice(tstart,tend>0?tend:app.length);
assert.match(tbody,/createElement\('button'\)/,'toast renders a real button for the action');
assert.match(tbody,/toast-action/,'action button carries toast-action class');
// Undo helper exists and only touches local staged state.
assert.match(app,/async function undoStagedRecord\(/,'undoStagedRecord exists');
const ui=app.indexOf('async function undoStagedRecord(');
const ub=app.slice(ui,app.indexOf('\nasync function ',ui+10)>0?app.indexOf('\nasync function ',ui+10):app.indexOf('\nfunction ',ui+10));
assert.match(ub,/stagedRecords\.delete\(/,'undo removes the staged record');
assert.match(ub,/persistStage\(\)/,'undo persists the stage locally');
assert.doesNotMatch(ub,/apiRequest|fetch\(/,'undo never touches the network (quota)');
// stageRecord offers undo through the success toast of the staged change.
assert.match(app,/toast\('Cambio preparado[^)]*\{label:'Deshacer'/,'staged-change toast offers Deshacer');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX staged changes can be undone locally (U3)');
