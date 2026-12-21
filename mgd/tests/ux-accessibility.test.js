'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
// aria-current on the active nav link, alongside the .active class.
assert.match(app,/if\(isActive\)link\.setAttribute\('aria-current','page'\);else link\.removeAttribute\('aria-current'\)/,'active tab gets aria-current');
// Muted text meets AA (4.5:1) on the paper background in both themes.
function lum(hex){const c=hex.replace('#','');const rgb=[0,2,4].map(i=>parseInt(c.substr(i,2),16)/255).map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4));return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);}
const rootBlock=css.match(/:root\{([^}]+)\}/)[1];
const mutedLight=(rootBlock.match(/--muted:(#[0-9a-fA-F]{6})/)||[])[1];
const paperLight=(rootBlock.match(/--paper:(#[0-9a-fA-F]{6})/)||[])[1];
assert(mutedLight,'light --muted token found');
assert(contrast(mutedLight,paperLight)>=4.5,'light muted/paper contrast >= 4.5 (got '+contrast(mutedLight,paperLight).toFixed(2)+')');
const darkBlock=css.slice(css.indexOf('.theme-dark{'),css.indexOf('.theme-dark{')+1200);
const mutedDark=(darkBlock.match(/--muted:(#[0-9a-fA-F]{6})/)||[])[1];
const paperDark=(darkBlock.match(/--paper:(#[0-9a-fA-F]{6})/)||[])[1];
assert(mutedDark&&paperDark,'dark muted/paper tokens found');
assert(contrast(mutedDark,paperDark)>=4.5,'dark muted/paper contrast >= 4.5 (got '+contrast(mutedDark,paperDark).toFixed(2)+')');
// Visible focus ring (not color-only).
assert.match(css,/:focus-visible\{[^}]*outline:/,'focus-visible outline exists');
assert.doesNotMatch(app,/setInterval\([^)]*sync/,'no interval sync');
console.log('PASS: UX accessibility AA basics (U-D)');
