import {importPinnedKey, encryptPayload} from './crypto.js';
import {parseFragment} from './link.js';

// Pin only after provisioning and reviewing the matching private key on VM1.
const KEY_ID = 'd4ac6d29b0127e45382cd3f02e86469d';
const PUBLIC_KEY_SPKI = 'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAtJx8jX14fzXfXwcQ1GtPXoWA0f_Qp9Cqn_TwHz-zsryG4Vd0AwwPyCOOommxOHm9brSAx5QtdIJIwWWlrAPQW14ktzFVqawX388EvSijzl4VmbvvyAryIGEE1eaY25PR2v5iXJkeEUj3yjnqdCnHA_vte6P9TH0gAmnM8I9KNqD2S2XG2XmATlwsEeuBA6-vqihzYvB5G49a0ZW7v4lhMI7CPkN87fl02NaM_25GRxB5OLQ65WNIHdsy73PXBRgquRiBlFdTBISqBebJ_ePQG3BpXiGoVS2w2k_W222PYAodEHamojfqTtR0b5S9KDviVNiShAm7uG4BoLNZAXm7NVNgCHoSPGWWM06tY6Xm0elA1iK_KlmN4xycH9GhBkHHZMzYu9-788zFiY3LPYNZKQoKUXpKeOuGaqkUcMBurdjc-48r3A1eKeqn4mbHEvmEOE2Eaa7MtM_VyP2KaySgjT7JGyMLGNtaZ1dnjpAdhvvhoGJA9E5wDSKS7G5SJNTNAgMBAAE';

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
  aliasInput.value = intake.alias;
  document.title = `Carga ${intake.alias} · Broker`;
  scopeSummary.textContent = `${intake.mode === 'edit' ? `Alias fijo: ${intake.alias}` : 'Elegí un alias nuevo'} · Campos: ${intake.fields.map(field => field.label || field.name).join(', ')}`;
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
