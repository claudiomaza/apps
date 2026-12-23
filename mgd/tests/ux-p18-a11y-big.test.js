const assert=require('assert'),fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../styles.css'),'utf8');
const pick=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`slice ${a}`);return src.slice(i,j)};
// 1) Inputs/selects/textarea at >=16px on touch (no iOS zoom, presbyopia).
assert.match(css,/@media\(pointer:coarse\)\{[^}]*input[^}]*font-size:1rem/, 'coarse inputs >=16px');
assert.match(css,/textarea\{[^}]*font-size:1rem|font-size:1rem[^}]*textarea/, 'textarea >=16px on coarse');
// 2) Chips and Edit actions are big on touch.
assert.match(css,/\.chip\{[^}]*min-height:52px/, 'chips >=52px on coarse');
assert.match(css,/\.chip\{[^}]*font-size:1rem/, 'chips >=16px text');
assert.match(css,/(data-edit-observation|data-edit-topic|\[data-edit)[^}]*min-height:48px|quiet-button[^}]*min-height:48px/, 'edit actions >=48px on coarse');
// 3) Card rows keep a generous tap area (today items / class cards stay >=56px).
assert.match(css,/\.today-class-card\{[^}]*min-height:64px/, 'today class cards >=64px');
// 4) Focus visible (renovada): thick outline on keyboard focus.
assert.match(css,/:focus-visible\{[^}]*outline:3px/, 'visible focus >=3px');
// 5) Reduced motion respected for the new big-press feedback (no transform bounce).
assert.match(css,/prefers-reduced-motion[^}]*transform:none|transform:none[^}]*prefers-reduced-motion/, 'reduced-motion kills press transform');
// 6) User keeps a text-size preference (single knob, localStorage, no network).
assert.match(app,/function textScaleApply\(/, 'text scale helper');
assert.match(html,/id="text-scale"/, 'text scale control exists');
assert.match(app,/mgd-text-scale:/, 'text scale persisted per device');
assert.doesNotMatch(app,/setInterval\([^)]*sync|setInterval\([^)]*loadRemote/, 'no sync timer (quota)');
assert.match(html,/20261222-p23gradeatt/, 'fresh cache key');
console.log('UX P18 a11y big PASS');
