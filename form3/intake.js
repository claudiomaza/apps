import {importPinnedKey, encryptPayload} from './crypto.js?v=20261218b';
import {parseFragment} from './link.js?v=20261218b';

// Pin only after provisioning and reviewing the matching private key on VM1.
const KEY_ID = '76f3c6fb72755361c3654d0a7de66a19';
const PUBLIC_KEY_SPKI = 'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAp-y9QKxOu8D1ZgZqfHCkDsUyZG1qvAkBLQHlPaep-pj-SCUmiUE0719PgS3mxEL9E7q5vMXqrRMMcOK-pavppLqzk5G_gPsLdL4xRTeqFXhTpARsI6PP4HgZwO2c8QNWpjM9T2_YYRasH0GrSovJRPiweWiXC_Qo4JV4GmCBlQGNvYi3YwHTHB6cA2SVVsXzmJjT7xBQkyiQFISizBSHPxLs6za-g1aAgSxmyWjWBU_09RU5nN62lYpPj24klpZ3j24ILcZmcCn-OUmQUDviWgfLPYFD55DVPTs9eEyTQKeWE7EjXYVlYZQ0mTklO8ao-Q-7ZH_oqAMevBbQ6x80mPoueudvhDXTv9d3gZWaZg_dqVZS83EvukhFQLlf3FTBhjC9BckAnkwQE21aSyuNxrCV7lvQi3dmOYF2fZwM6OfOsMymz14PhBWZoz9ZGgrrr_hKQKZ6HpsE25zAqTVOxEYxOvb9Vi9rsWYQ6pPMZ__EFNNM9q-eJQLQ1j-xt_ENAgMBAAE';

const form = document.querySelector('#intake-form');
const fieldsRoot = document.querySelector('#fields');
const state = document.querySelector('#state');
const scopeSummary = document.querySelector('#scope');
const submit = document.querySelector('#submit');

function setState(message, kind = '') {
  state.textContent = message;
  state.dataset.kind = kind;
}
async function init() {
  if (!globalThis.isSecureContext || !globalThis.crypto?.subtle) throw new Error('Este navegador no ofrece WebCrypto en un contexto seguro. No ingreses credenciales.');
  const fragment = location.hash;
  history.replaceState(null, '', location.pathname);
  const intake = parseFragment(fragment);
  const publicKey = await importPinnedKey(KEY_ID,PUBLIC_KEY_SPKI);
  const aliasGroup = document.querySelector('#alias-group');
  const aliasInput = document.querySelector('#alias');
  aliasGroup.hidden = intake.mode !== 'add';
  aliasInput.required = intake.mode === 'add';
  aliasInput.value = intake.mode === 'edit' ? intake.alias : '';
  document.title = intake.mode === 'edit' ? `Carga ${intake.alias} · Broker` : 'Carga nueva · Broker';
  scopeSummary.textContent = `${intake.mode === 'edit' ? `Alias fijo: ${intake.alias}` : 'Elegí un alias nuevo'} · Campos: ${intake.fields.map(field => field.label || field.name).join(', ')}`;
  scopeSummary.hidden = false;
  intake.fields.sort((a,b)=>{const o={username:0,user:1,password:2,pass:3,clave:4};return (o[a.name]??50)-(o[b.name]??50);});
  for (const field of intake.fields) {
    const wrap=document.createElement('div'); wrap.className='intake-field';
    const label=document.createElement('label'); const input=document.createElement('input'); const id=`field-${field.name}`;
    label.htmlFor=id; label.textContent=field.label||field.name;
    input.id=id; input.name=field.name; input.required=true; input.autocomplete='off'; input.maxLength=2048; input.type=field.type==='secret'?'password':'text'; const eyeBtn=document.createElement('button'); eyeBtn.type='button'; eyeBtn.className='intake-eye'; eyeBtn.textContent='👁'; eyeBtn.setAttribute('aria-label','Mostrar u ocultar '+id); eyeBtn.addEventListener('click',()=>{const showNow=input.type==='password'; input.type=showNow?'text':(field.type==='secret'?'password':'text'); eyeBtn.textContent=showNow?'🙈':'👁'; eyeBtn.setAttribute('aria-pressed', String(showNow));}); wrap.append(eyeBtn);  const show=document.createElement('label'); show.className='intake-show'; const sbox=document.createElement('input'); sbox.type='checkbox'; sbox.setAttribute('aria-label','Mostrar '+id); const stx=document.createTextNode('Mostrar'); show.append(sbox,stx); sbox.addEventListener('change',()=>{input.type=sbox.checked?'text':(field.type==='secret'?'password':'text');}); wrap.append(show); 
    wrap.append(label,input); fieldsRoot.append(wrap);
  }
  form.hidden=false;
  setState(intake.mode === 'edit' ? `Carga solicitada para ${intake.alias}. El Broker validará el alcance al recibirla. El código y los valores se cifrarán antes del envío.` : 'Enlace válido. Elegí un alias nuevo y completá los campos: el código y los valores se cifran en este navegador antes del envío.');
  aliasInput.addEventListener('input',()=>{
    const alias=aliasInput.value.trim();
    if(/^[A-Za-z0-9._-]{1,64}$/u.test(alias)) scopeSummary.textContent=`Alias elegido: ${alias} · Campos: ${intake.fields.map(field => field.label || field.name).join(', ')}`;
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault(); if(!form.reportValidity()) return;
    const code=document.querySelector('#code').value.trim().toUpperCase();
    if(!/^[A-Z]{3}$/u.test(code)){setState('El código debe tener exactamente tres letras mayúsculas.','error');return;}
    const alias=intake.mode==='add'?aliasInput.value.trim():intake.alias;
    if(!/^[A-Za-z0-9._-]{1,64}$/u.test(alias)){aliasInput.setCustomValidity('Usá entre 1 y 64 letras, números, puntos, guiones o guiones bajos.');aliasInput.reportValidity();aliasInput.setCustomValidity('');return;}
    const inputs=[...fieldsRoot.querySelectorAll('input')];
    const values=inputs.map(input=>input.value);
    const submission={...intake,alias};
    submit.disabled=true; setState('Cifrando en este navegador y enviando solo contenido cifrado…');
    try {
      const envelope=await encryptPayload(publicKey,KEY_ID,submission,code,values);
      const response=await fetch(intake.endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(envelope)});
      if(!response.ok) throw new Error(response.status===409?'Ese alias ya existe. Elegí otro alias; no se sobrescribió ninguna credencial.':'El Broker rechazó la carga. El enlace pudo vencer o agotarse; solicitá otro desde el panel privado.');
      form.reset(); form.hidden=true; setState('Credencial guardada. Esto no autoriza accesos ni inicia sesión. Cerrá esta pestaña.','success');
    } catch(error) {
      setState(error instanceof TypeError?'No se pudo conectar con el receiver. No reenvíes los valores; revisá la conexión y pedí un enlace nuevo si hace falta.':error.message,'error'); submit.disabled=false;
    }
  });
}
init().catch(error=>setState(error.message||'No se pudo validar el enlace. No ingreses credenciales.','error'));
