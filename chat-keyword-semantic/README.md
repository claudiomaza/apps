# Chat keywords + semántico (`chat-keyword-semantic`) — Producto 2

Producto **distinto** de `chat-keywords/`: busca por palabras clave **y** por significado. Es un híbrido, no solo semántico.

```text
Planilla/fuentes → tools/build-kb.mjs → knowledge-base.json + embeddings.json
→ GitHub Pages → UI compartida
   ├─ KeywordEngine BM25
   ├─ SemanticLocal (TF-IDF + sinónimos ES + trigramas)
   └─ Ligero sin WASM: cero descarga de modelo; todo local (BM25 + sinónimos/TF-IDF)
   (fusión RRF; embeddings precomputados suman como señal extra)
```

| Decisión | Full frontend (elegido) | Backend Apps Script (opcional) |
|---|---|---|
| Embeddings | `embeddings.json` versionado y/o calculados en el navegador | Mismos embeddings pegados en `Code.gs` |
| IA en GAS | — | **Transformers.js/ONNX no corre en GAS** (sin runtime viable). GAS solo expone la tabla; el cálculo neuronal, si se usa, vive en GitHub Actions y el resultado (`_embedding`) hoy no se usa en el cliente ligero |
| Modelo (solo pre-cálculo en Actions) | `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (384 dims, onnx cuantizado ~118 MB + tokenizer ~17 MB). **No se descarga en el navegador** en modo ligero | — |
| Arranque | Abre y responde al instante con el híbrido local; sin overlay, sin WASM, sin esperas | — |

## Archivos

- `index.html` (sin Orama ni Transformers; solo marked + DOMPurify), `styles.css`, `app.js` (híbrido local: BM25 + sinónimos ES + TF-IDF/trigramas; sin vector de consulta neuronal).
- `knowledge-base.json` — **datos de ejemplo** (mismo esquema Drive).
- `embeddings.json` — vectores por `id` (hoy `{}`); generarlos en VM1/navegador con el modelo multilingüe y versionarlos evita recalcularlos en cada visita.
- `tests/hybrid.test.mjs` — `node chat-keyword-semantic/tests/hybrid.test.mjs`.


> **UI simple (desde esta entrega):** esta app usa la UI simple compartida
> (`shared/simple-ui.js` + `shared/simple-body.html` + `shared/simple.css`): una sola
> conversación, píldora de entrada y las acciones esenciales sobre cada mensaje
> (tocar un mensaje → 🔍 Buscar en el chat · 📤 Compartir · 📌 Fijar · 🗑️ Eliminar · ❌ Cancelar),
> más menú ☰ con buscar, fijados, compartir chat, limpiar y tema. Sin pestañas, sin bloc
> de notas y sin vista de tarjetas. La UI completa quedó en `chat/`.
> Motor actual: híbrido local ligero (BM25 + semántico local), sin WASM. Los vectores precalculados de Actions quedan en la base sin uso hasta adoptar la vía servidor.

## Pipeline recomendado

```bash
node tools/build-kb.mjs --in mi-base.csv --out chat-keyword-semantic/knowledge-base.json --embeddings chat-keyword-semantic/embeddings.json
```
El pre-cálculo neuronal lo hace GitHub Actions (`tools/calc-embeddings.mjs`, mismo modelo) y lo devuelve a la hoja por `doPost`. En modo ligero el frontend **no lo usa** (sin vector de consulta no hay coseno útil): queda persistido para una futura vía servidor.

## Backend Apps Script: qué sí y qué no puede hacer

- **No puede** ejecutar Transformers.js/ONNX (la librería de IA neuronal de Drive) dentro de GAS.
- **Sí puede**: cosine similarity en JS puro sobre `embeddings.json` precomputados + caché por consulta normalizada (`CacheService`, TTL 1 h). Hoy el frontend ni siquiera necesita ese respaldo.
- `apps-script/Code.gs` implementa eso. **Manual: lo pegás y redesplegás vos; el agente no lo despliega.**

Limitaciones: sin red neuronal en el cliente, el «semántico» es el local (sinónimos/TF-IDF). El peso al abrir es la web liviana (~50 KB gzip con la KB de ejemplo); la KB real suma según documentos.
## Base desde Apps Script (modelo MGD)

La base ya no vive solo en el frontend: `apps-script/Code.gs` expone la tabla
como API JSON de solo lectura. El chat la carga **una sola vez** al abrir
(`CONFIG.apiUrl` en `app.js`) y después busca 100% en local — cero red por
consulta y cero red por timer. Mientras `apiUrl` esté vacía, se usa el
`knowledge-base.json` local de respaldo con el mismo contrato.
Deploy manual de Claudio (pegar, desplegar como Web App, pegar la URL `/exec`):
ver `apps-script/DESC.md`. El agente no despliega el backend.
