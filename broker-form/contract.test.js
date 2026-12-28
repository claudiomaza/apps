import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('./index.html',import.meta.url),'utf8');
const js=await readFile(new URL('./intake.js',import.meta.url),'utf8');
const css=await readFile(new URL('./intake.css',import.meta.url),'utf8');
const crypto=await readFile(new URL('./crypto.js',import.meta.url),'utf8');
const link=await readFile(new URL('./link.js',import.meta.url),'utf8');
test('standalone /apps/broker-form route reuses secure Broker intake and fails closed until key pin',()=>{
 assert.match(html,/<form id="intake-form" hidden/);
 assert.match(html,/src="intake.js\?v=[^"]+"/);
 assert.match(html,/href="base\.css\?v=[^"]*"/);assert.match(html,/href="\/apps\/"/);
 assert.match(js,/const KEY_ID = '[a-f0-9]{32}';\s*const PUBLIC_KEY_SPKI = '[A-Za-z0-9_-]+';/);
 assert.match(js,/importPinnedKey/);assert.match(crypto,/AES-GCM/);assert.match(link,/trycloudflare/);assert.ok(css.includes('.intake-card'));
 assert.match(js,/history\.replaceState\(null, '', location\.pathname\)/);
 assert.doesNotMatch(js,/\bcjm\b/i);assert.doesNotMatch(html,/\/broker\//);
});

test('alias can be chosen for add but remains bound for edits',()=>{
 assert.match(html,/<div id="alias-group" hidden>[\s\S]*<input id="alias"[^>]*maxlength="64"/);
 assert.match(js,/aliasGroup\.hidden = intake\.mode !== 'add'/);
 assert.match(js,/const submission=\{\.\.\.intake,alias\}/);
 assert.match(js,/intake\.mode==='add'\?aliasInput\.value\.trim\(\):intake\.alias/);
 assert.match(crypto,/alias:intake\.alias/);
 assert.match(js,/alias ya existe/);
});
