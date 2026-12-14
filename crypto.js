const AAD_PREFIX = 'secret-broker-quick-intake-v1';

export function decodeBase64URL(value) {
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/');
  return Uint8Array.from(atob(normalized + '='.repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
}
function encodeBase64URL(value) {
  return btoa(String.fromCharCode(...new Uint8Array(value))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}
export async function importPinnedKey(keyID, publicKeySPKI) {
  if (!/^[a-f0-9]{32}$/u.test(keyID) || !publicKeySPKI) throw new Error('La clave pública fijada todavía no está configurada. No ingreses ni envíes credenciales.');
  const spki = decodeBase64URL(publicKeySPKI);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', spki));
  const actualID = [...hash.slice(0,16)].map(v => v.toString(16).padStart(2,'0')).join('');
  if (actualID !== keyID) throw new Error('La clave fijada no coincide con su identificador. No ingreses credenciales.');
  return crypto.subtle.importKey('spki', spki, {name:'RSA-OAEP',hash:'SHA-256'}, false, ['encrypt']);
}
export async function encryptPayload(publicKey, keyID, intake, code, values) {
  if (!publicKey || values.length !== intake.fields.length || !/^[A-Z]{3}$/u.test(code)) throw new Error('El formulario no coincide con el alcance autorizado.');
  const context = new TextEncoder().encode(intake.context), id = new TextEncoder().encode(keyID), prefix = new TextEncoder().encode(`${AAD_PREFIX}\0`);
  const aad = new Uint8Array(prefix.length+context.length+1+id.length); aad.set(prefix); aad.set(context,prefix.length); aad[prefix.length+context.length]=0; aad.set(id,prefix.length+context.length+1);
  const aesKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']), rawKey=await crypto.subtle.exportKey('raw',aesKey);
  try {
    const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP',label:aad},publicKey,rawKey), nonce=crypto.getRandomValues(new Uint8Array(12));
    const plaintext=new TextEncoder().encode(JSON.stringify({code,alias:intake.alias,mode:intake.mode,fields:intake.fields.map((field,index)=>({name:field.name,value:values[index],type:field.type}))}));
    try {
      const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:aad,tagLength:128},aesKey,plaintext);
      return {context:intake.context,key_id:keyID,wrapped_key:encodeBase64URL(wrapped),nonce:encodeBase64URL(nonce),ciphertext:encodeBase64URL(ciphertext)};
    } finally { plaintext.fill(0); }
  } finally { new Uint8Array(rawKey).fill(0); }
}
