// tools/calc-embeddings.mjs — Precalcula embeddings faltantes SIN tocar el repo.
// 1) GET a la API Apps Script (misma base que consume el frontend).
// 2) Calcula solo los vectores que faltan o estan vencidos (hash del texto
//    searchable != _hash guardado) con el MISMO modelo que usa la consulta:
//    Xenova/paraphrase-multilingual-MiniLM-L12-v2 (384 dims, pooling mean,
//    normalize) via @huggingface/transformers (sucesor de @xenova/transformers).
// 3) POST de vuelta a Apps Script (doPost, header X-KB-Token): escribe
//    _embedding + _hash + _actualizado en la hoja. El frontend ya los lee.
//
// Uso local:
//   node tools/calc-embeddings.mjs --api <URL_API> --post <URL_POST> --token <TOKEN> [--dry-run]
// En GitHub Actions: ver .github/workflows/calc-embeddings.yml (secrets:
//   KB_API_URL, KB_POST_URL, KB_WRITE_TOKEN). Sin vectores faltantes: no postea.
//
// NOTA: Apps Script no puede correr ONNX/Transformers (sin runtime viable),
// por eso el calculo vive aca y Apps Script solo persiste (write-back).
import { createHash } from 'node:crypto';

const args = {};
{ const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { if (a[i].startsWith('--')) { const k = a[i].slice(2); if (k === 'dry-run') args[k] = true; else args[k] = a[i + 1]; } } }
const apiUrl = args.api || process.env.KB_API_URL || '';
const postUrl = args.post || process.env.KB_POST_URL || '';
const token = args.token || process.env.KB_WRITE_TOKEN || '';
const dryRun = !!args['dry-run'];
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain && !apiUrl) { console.error('Falta --api <URL_API> (o env KB_API_URL)'); process.exit(2); }
if (isMain && !dryRun && (!postUrl || !token)) { console.error('Falta --post <URL_POST> y --token <TOKEN> (o env KB_POST_URL/KB_WRITE_TOKEN). Usa --dry-run para solo listar.'); process.exit(2); }

export const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const DIMENSIONS = 384;
export const SEARCH_FIELDS = ['pregunta', 'tema', 'intenciones', 'palabras_clave'];

export function hashOf(doc) {
  const texto = SEARCH_FIELDS.map(f => String(doc[f] || '')).join('. ');
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}
export function pendingDocs(docs) {
  return (docs || []).filter(doc => {
    const emb = doc.embedding;
    const ok = Array.isArray(emb) && emb.length === DIMENSIONS && doc._hash === hashOf(doc);
    return !ok;
  });
}

async function main() {
  const resp = await fetch(apiUrl);
  if (!resp.ok) throw new Error('API HTTP ' + resp.status);
  const kb = await resp.json();
  const docs = kb.documents || kb;
  if (!Array.isArray(docs)) throw new Error('La API no devolvio documents[]');
  const pending = pendingDocs(docs);
  console.log(`Documentos: ${docs.length} | pendientes: ${pending.length}`);
  if (!pending.length) { console.log('Nada para calcular.'); return; }
  if (dryRun) {
    pending.forEach(d => console.log(' - pendiente:', d.id, '-', String(d.pregunta || '').slice(0, 60)));
    return;
  }
  const { pipeline } = await import('@huggingface/transformers');
  const embedder = await pipeline('feature-extraction', MODEL, { quantized: true });
  const items = [];
  for (const doc of pending) {
    const texto = SEARCH_FIELDS.map(f => String(doc[f] || '')).filter(Boolean).join('. ') || String(doc.pregunta || '');
    const out = await embedder(texto, { pooling: 'mean', normalize: true });
    const vec = Array.from(out.data);
    if (vec.length !== DIMENSIONS) throw new Error(`Vector inesperado (${vec.length} dims) en ${doc.id}`);
    items.push({ id: String(doc.id), embedding: vec, hash: hashOf(doc) });
    console.log('vector ok:', doc.id);
  }
  const postResp = await fetch(postUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-KB-Token': token },
    body: JSON.stringify({ action: 'calc-embeddings', model: MODEL, dimensions: DIMENSIONS, items })
  });
  const body = await postResp.text();
  console.log('POST ->', postResp.status, body.slice(0, 300));
  if (!postResp.ok) process.exit(1);
}

if (isMain) {
  main().catch(e => { console.error(e); process.exit(1); });
}
