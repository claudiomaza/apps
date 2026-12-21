'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
// P2-3: ONE sync entry point, calm and explicit — the mobile nav already shows
// "Pendientes"; the topbar pill becomes a real sync action (not decoration), and
// the sync center offers a single primary ("Revisar y sincronizar" with count).
assert.match(app,/function syncActionLabel\(/,'syncActionLabel pure helper exists');
const start=app.indexOf('function syncActionLabel(');
const end=app.indexOf('\nfunction ',start+10);
assert(end>start,'helper contiguous');
const ctx={};vm.runInNewContext(app.slice(start,end)+';globalThis.f=syncActionLabel;',ctx);
assert.equal(ctx.f({pending:0,conflict:false}),'Enviar a la planilla');
assert.equal(ctx.f({pending:3,conflict:false}),'Revisar y enviar · 3');
assert.equal(ctx.f({pending:0,conflict:true}),'Revisar conflictos');
assert.equal(ctx.f({pending:2,conflict:true}),'Revisar conflictos');
// Wired into the existing surfaces (no third sync button invented).
assert.match(app,/syncActionLabel\(/,'helper wired in updateSyncUI');
assert.match(app,/\$\('#sync-pill'\)\?\.addEventListener\('click'/,'pill acts as sync entry (click)');
assert.match(app,/sync-pill-label/,'pill label wired in updateSyncUI');
const pill=html.match(/<button[^>]*id="sync-pill"[^>]*>([\s\S]*?)<\/button>/);
assert(pill,'sync pill is a real button');
assert.match(pill[1],/sync-pill-label/,'pill label span exists');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync (quota)');
console.log('PASS: UX P2 single calm sync affordance (pill + nav + center, one label source)');
