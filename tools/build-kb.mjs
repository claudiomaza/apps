// tools/build-kb.mjs — Pipeline Planilla/fuentes -> knowledge-base.json + embeddings opcionales.
// Uso:
//   node tools/build-kb.mjs --in docs.csv --out chat-keywords/knowledge-base.json
//   node tools/build-kb.mjs --in docs.json --out chat-keyword-semantic/knowledge-base.json --embeddings chat-keyword-semantic/embeddings.json
// Entrada CSV: encabezados pregunta,respuesta,tema,intenciones,palabras_clave (columnas _* se omiten).
// Entrada JSON: array de documentos o {documents:[...]}.
// Embeddings: si hay --embeddings y el entorno tiene @xenova/transformers, los generaria;
// en este sandbox no se instalan dependencias: se valida y se deja el archivo de embeddings
// existente si lo hubiera. La generacion neuronal real se documenta en el README (paso manual en VM1).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert';
const args = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { if (a[i].startsWith('--')) args[a[i].slice(2)] = a[i + 1]; } }
function parseCSV(text){
  const rows=[]; let row=[], cur='', q=false;
  for(let i=0;i<text.length;i++){ const c=text[i];
    if(q){ if(c==='"'){ if(text[i+1]==='"'){cur+='"';i++;} else q=false; } else cur+=c; }
    else if(c==='"') q=true;
    else if(c===','){ row.push(cur); cur=''; }
    else if(c==='\n'){ row.push(cur); rows.push(row); row=[]; cur=''; }
    else if(c!=='\r') cur+=c;
  }
  if(cur||row.length){ row.push(cur); rows.push(row); }
  const head=rows[0].map(h=>h.trim());
  return rows.slice(1).filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(head.map((h,i)=>[h,(r[i]||'').trim()])));
}
function validate(docs){
  const seen=new Set();
  docs.forEach((d,i)=>{
    assert.ok(d.pregunta, `doc ${i}: falta pregunta`);
    assert.ok(d.respuesta, `doc ${i} (${d.pregunta}): falta respuesta`);
    assert.ok(!seen.has(d.pregunta.toLowerCase()), `doc ${i}: pregunta duplicada: ${d.pregunta}`);
    seen.add(d.pregunta.toLowerCase());
    Object.keys(d).forEach(k=>{ if(k.startsWith('_')) delete d[k]; });
    d.tema=d.tema||''; d.intenciones=d.intenciones||''; d.palabras_clave=d.palabras_clave||'';
  });
  return docs;
}
const input=args.in, out=args.out;
assert.ok(input && out, 'uso: node tools/build-kb.mjs --in <csv|json> --out <knowledge-base.json> [--embeddings <embeddings.json>]');
const raw=readFileSync(input,'utf8');
let docs = input.endsWith('.csv') ? parseCSV(raw) : (JSON.parse(raw).documents || JSON.parse(raw));
docs=validate(docs);
const kb={ version:1, updated:new Date().toISOString().slice(0,10), source:`Generado por tools/build-kb.mjs desde ${input}`, documents:docs };
writeFileSync(out, JSON.stringify(kb,null,2)+'\n');
console.log(`OK ${docs.length} documentos -> ${out}`);
if(args.embeddings){
  if(existsSync(args.embeddings)){ console.log(`embeddings existentes conservados: ${args.embeddings}`); }
  else { writeFileSync(args.embeddings, JSON.stringify({model:'Xenova/paraphrase-multilingual-MiniLM-L12-v2', dimensions:384, updated:kb.updated, vectors:{}},null,2)+'\n'); console.log(`embeddings vacios creados en ${args.embeddings} (generar en VM1 con Transformers.js; ver README)`); }
}
