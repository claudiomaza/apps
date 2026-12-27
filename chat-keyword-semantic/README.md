# Chat keywords + semántico (`chat-keyword-semantic`) — Producto 2

Producto **distinto** de `chat-keywords/`: busca por palabras clave **y** por significado. Es un híbrido, no solo semántico.

```text
Planilla/fuentes → tools/build-kb.mjs → knowledge-base.json + embeddings.json
→ GitHub Pages → UI compartida
   ├─ KeywordEngine BM25
   ├─ SemanticLocal (TF-IDF + sinónimos ES + trigramas)
   └─ Motor neuronal multilingüe en segundo plano (Transformers.js, bajo demanda)
   (fusión RRF; embeddings precomputados suman como señal extra)
```

| Decisión | Full frontend (elegido) | Backend Apps Script (opcional) |
|---|---|---|
| Embeddings | `embeddings.json` versionado y/o calculados en el navegador | Mismos embeddings pegados en `Code.gs` |
| IA en GAS | — | **Transformers.js/ONNX no corre en GAS** (V8 sin runtime WASM pesado, límites de memoria/tiempo). En GAS solo cosine sobre embeddings + `CacheService` |
| Modelo elegido | `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (384 dims, multilingüe, mejor en español que el `all-MiniLM-L6-v2` inglés de Drive) | — |
| Arranque | Abre con híbrido local; el neuronal carga después sin bloquear | — |

## Archivos

- `index.html` (importmap Orama + Transformers.js CDN, overlay), `styles.css`, `app.js` (híbrido, genera vector de consulta si el neuronal está listo y fusiona con BM25/local/embeddings).
- `knowledge-base.json` — **datos de ejemplo** (mismo esquema Drive).
- `embeddings.json` — vectores por `id` (hoy `{}`); generarlos en VM1/navegador con el modelo multilingüe y versionarlos evita recalcularlos en cada visita.
- `tests/hybrid.test.mjs` — `node chat-keyword-semantic/tests/hybrid.test.mjs`.


> **UI simple (desde esta entrega):** esta app usa la UI simple compartida
> (`shared/simple-ui.js` + `shared/simple-body.html` + `shared/simple.css`): una sola
> conversación, píldora de entrada y las acciones esenciales sobre cada mensaje
> (tocar un mensaje → 🔍 Buscar en el chat · 📤 Compartir · 📌 Fijar · 🗑️ Eliminar · ❌ Cancelar),
> más menú ☰ con buscar, fijados, compartir chat, limpiar y tema. Sin pestañas, sin bloc
> de notas y sin vista de tarjetas. La UI completa quedó en `chat/`.
> Motor conservado: híbrido BM25 + semántico local + neuronal multilingüe.

## Pipeline recomendado

```bash
node tools/build-kb.mjs --in mi-base.csv --out chat-keyword-semantic/knowledge-base.json --embeddings chat-keyword-semantic/embeddings.json
```
Hoy el script valida/exporta y conserva/crea el `embeddings.json`; **la generación neuronal de embeddings es un paso manual en VM1** (descargar `paraphrase-multilingual-MiniLM-L12-v2` una vez, vectorizar y commitear el JSON), documentado acá a propósito para no prometer una corrida que este entorno no hizo.

## Backend Apps Script: qué sí y qué no puede hacer

- **No puede** ejecutar Transformers.js/ONNX (la librería de IA neuronal de Drive) dentro de GAS.
- **Sí puede**: cosine similarity en JS puro sobre `embeddings.json` precomputados + caché por consulta normalizada (`CacheService`, TTL 1 h). Hoy el frontend ni siquiera necesita ese respaldo.
- `apps-script/Code.gs` implementa eso. **Manual: lo pegás y redesplegás vos; el agente no lo despliega.**

Limitaciones: primera descarga neuronal ~decenas de MB (mitigada con híbrido local inmediato); embeddings vacíos = la señal neuronal queda solo en el motor de la página.
## Base desde Apps Script (modelo MGD)

La base ya no vive solo en el frontend: `apps-script/Code.gs` expone la tabla
como API JSON de solo lectura. El chat la carga **una sola vez** al abrir
(`CONFIG.apiUrl` en `app.js`) y después busca 100% en local — cero red por
consulta y cero red por timer. Mientras `apiUrl` esté vacía, se usa el
`knowledge-base.json` local de respaldo con el mismo contrato.
Deploy manual de Claudio (pegar, desplegar como Web App, pegar la URL `/exec`):
ver `apps-script/DESC.md`. El agente no despliega el backend.
