'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync(__dirname+'/app.js','utf8'),backend=fs.readFileSync(__dirname+'/apps-script/Code.gs','utf8'),pagesHtml=fs.readFileSync(__dirname+'/index.html','utf8'),appsScriptHtml=fs.readFileSync(__dirname+'/apps-script/Agenda.html','utf8');
const auth=backend.match(/if\(body\.action==='auth'\)[^\n]*/)?.[0]||'';
for(const [name,html] of [["Pages",pagesHtml],["Apps Script",appsScriptHtml]])assert.match(html,/<form\b(?=[^>]*\bid="login-form")(?=[^>]*\bmethod="post")[^>]*>/i,`${name} login form must declare POST for the broker login guard`);
assert.match(auth,/const result=authenticate_\(/);assert.match(auth,/if\(body\.includeCalendarSnapshot===true\)result\.initialData=bootstrapCalendar_\(/);assert.doesNotMatch(app.match(/async function authenticate\(\)[\s\S]*?\nfunction /)?.[0]||'',/includeCalendarSnapshot/);
const client=app.match(/async function authenticate\(\)[\s\S]*?\nfunction /)?.[0]||app.slice(app.indexOf('async function authenticate()'),app.indexOf('\nfunction ',app.indexOf('async function authenticate()')));
assert.match(client,/api\('auth',\{user:[^}]+pass:[^}]+\},30000\)/);assert.doesNotMatch(client,/includeInitialList/);assert.match(app,/async function initializeAfterLogin\(month\)/);assert.ok(client.indexOf("$('#login-panel').hidden=true")<client.indexOf('initializeAfterLogin(month)'),'show authenticated app state before the separate event load');
console.log('Login fast-path contract PASS: auth verifies credentials only; calendar initialization is separate');
