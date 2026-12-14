'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=__dirname;
const cases=[
  {name:'Pages',html:fs.readFileSync(path.join(dir,'index.html'),'utf8'),js:fs.readFileSync(path.join(dir,'app.js'),'utf8')},
  {name:'Apps Script HtmlService',html:fs.readFileSync(path.join(dir,'apps-script','Agenda.html'),'utf8'),js:fs.readFileSync(path.join(dir,'apps-script','Agenda.html'),'utf8')}
];
for(const item of cases){
  const start=item.html.indexOf('<form id="login-form"');
  assert.notEqual(start,-1,`${item.name}: login controls need a real form`);
  const end=item.html.indexOf('</form>',start);
  assert.notEqual(end,-1,`${item.name}: login form must close`);
  const form=item.html.slice(start,end);
  assert.ok(form.includes('id="access-user"'),`${item.name}: username input must be inside the login form`);
  assert.ok(form.includes('id="access-pass"'),`${item.name}: password input must be inside the login form`);
  assert.ok(form.includes('id="login-button"')&&form.includes('type="submit"'),`${item.name}: login button must submit the form`);
  assert.ok(item.js.includes("$('#login-form').addEventListener('submit',ev=>{ev.preventDefault();authenticate();});"),`${item.name}: submit must prevent navigation and run authentication`);
  assert.ok(!item.js.includes("$('#login-button').onclick=authenticate"),`${item.name}: login must not rely on click-only handling`);
  assert.ok(!item.js.includes("$('#access-pass').addEventListener('keydown'"),`${item.name}: Enter must use native form submission`);
}
console.log('Agenda Moli login form and submit handling PASS');
