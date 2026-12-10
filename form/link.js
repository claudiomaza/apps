import {decodeBase64URL} from './crypto.js';

export function parseFragment(fragment) {
  const match = fragment.match(/^#([A-Za-z0-9_-]{32,64})@([a-z0-9-]+\.trycloudflare\.com)\.([A-Za-z0-9_-]+)$/u);
  if (!match || match[2].startsWith('-') || match[2].split('.')[0].endsWith('-') || match[2].split('.')[0].length > 63) throw new Error('El enlace no tiene el formato de carga esperado. Abrí el enlace original de Telegram.');
  let scope;
  try { scope=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decodeBase64URL(match[3]))); }
  catch { throw new Error('El alcance del enlace no es válido. Pedí un enlace nuevo desde el Broker.'); }
  if (!scope || !/^[A-Za-z0-9._-]{1,64}$/u.test(scope.alias) || !['add','edit'].includes(scope.mode) || !Array.isArray(scope.fields) || scope.fields.length < 1 || scope.fields.length > 8) throw new Error('El alcance del enlace no es válido. Pedí un enlace nuevo desde el Broker.');
  const seen=new Set();
  for (const field of scope.fields) {
    if (!field || !/^[A-Za-z0-9._-]{1,64}$/u.test(field.name) || !['text','secret'].includes(field.type) || typeof field.label !== 'string' || new TextEncoder().encode(field.label).length > 80 || seen.has(field.name)) throw new Error('El formulario recibido no es válido. Pedí un enlace nuevo.');
    seen.add(field.name);
  }
  // Ignore extra fragment properties; they must never override the constrained origin or context.
  return {alias:scope.alias,mode:scope.mode,fields:scope.fields.map(({name,label,type})=>({name,label,type})),context:match[1],endpoint:`https://${match[2]}/v1/upload`};
}
