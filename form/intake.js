import {importPinnedKey, encryptPayload} from './crypto.js';
import {parseFragment} from './link.js';

// Pin only after provisioning and reviewing the matching private key on VM1.
const KEY_ID = '';
const PUBLIC_KEY_SPKI = '';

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
  document.title = `Carga ${intake.alias} · Broker`;
  scopeSummary.textContent = `Alias: ${intake.alias} · Acción: ${intake.mode === 'edit' ? 'actualizar' : 'agregar'} · Campos: ${intake.fields.map(field => field.label || field.name).join(', ')}`;
  scopeSummary.hidden = false;
  for (const field of intake.fields) {
    const wrap=document.createElement('div'); wrap.className='intake-field';
    const label=document.createElement('label'); const input=document.createElement('input'); const id=`field-${field.name}`;
    label.htmlFor=id; label.textContent=field.label||field.name;
    input.id=id; input.name=field.name; input.required=true; input.autocomplete='off'; input.maxLength=2048; input.type=field.type==='secret'?'password':'text';
    wrap.append(label,input); fieldsRoot.append(wrap);
  }
  form.hidden=false;
  setState(`Carga solicitada para ${intake.alias}. El Broker validará el alcance al recibirla. El código y los valores se cifrarán antes del envío.`);
  form.addEventListener('submit',async event=>{
    event.preventDefault(); if(!form.reportValidity()) return;
    const code=document.querySelector('#code').value.trim().toUpperCase();
    if(!/^[A-Z]{3}$/u.test(code)){setState('El código debe tener exactamente tres letras mayúsculas.','error');return;}
    const inputs=[...fieldsRoot.querySelectorAll('input')];
    const values=inputs.map(input=>input.value);
    submit.disabled=true; setState('Cifrando en este navegador y enviando solo contenido cifrado…');
    try {
      const envelope=await encryptPayload(publicKey,KEY_ID,intake,code,values);
      const response=await fetch(intake.endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(envelope)});
      if(!response.ok) throw new Error('El Broker rechazó la carga. El enlace pudo vencer o agotarse; solicitá otro desde el panel privado.');
      form.reset(); form.hidden=true; setState('Credencial guardada. Esto no autoriza accesos ni inicia sesión. Cerrá esta pestaña.','success');
    } catch(error) {
      setState(error instanceof TypeError?'No se pudo conectar con el receiver. No reenvíes los valores; revisá la conexión y pedí un enlace nuevo si hace falta.':error.message,'error'); submit.disabled=false;
    }
  });
}
init().catch(error=>setState(error.message||'No se pudo validar el enlace. No ingreses credenciales.','error'));
