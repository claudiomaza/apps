# Chat por palabras clave (`chat-keywords`) — Producto 1

Asistente de preguntas frecuentes que busca **solo por palabras clave** (sin significado). Producto distinto e independiente de `chat-keyword-semantic/`: este no descarga ningún modelo de IA.

| Decisión | Full frontend (elegido) | Backend Apps Script (opcional) |
|---|---|---|
| Base | `knowledge-base.json` versionado | Sheet vía `Code.gs` |
| Búsqueda | BM25 + índice invertido (`../shared/engines.js`) | Match textual en GAS + `CacheService` |
| Red | Solo carga inicial | Solo si activás `CONFIG.backendUrl` |
| Cuota GAS | 0 por defecto | 1 invocación por búsqueda remota |

## Archivos

- `index.html`, `styles.css`, `app.js` — UI compartida desde `../shared/` (chat-ui + chat.css copiados como base común; ver nota de consolidación abajo).
- `knowledge-base.json` — esquema Drive: `pregunta, respuesta, tema, intenciones, palabras_clave` (`_*` ignorado). Hoy **datos de ejemplo**.
- `tests/keywords.test.mjs` — `node chat-keywords/tests/keywords.test.mjs`.

> Nota UI compartida: esta entrega copia la base común a cada app (`styles.css`/`app.js` incluyen el código compartido de Drive) y centraliza los motores en `shared/engines.js`. La consolidación a un único `shared/chat-ui.js` cargado por ambas se deja como refactor siguiente para no romper los handlers `onclick` históricos en una sola pasada.

## Actualizar la base (pipeline)

```bash
node tools/build-kb.mjs --in mi-base.csv --out chat-keywords/knowledge-base.json
```
Subir `"version"`, `CONFIG.cacheKey` y los `?v=`; commit + push a `main` → Pages.

Limitaciones: léxico puro (sin sinónimos no previstos no encuentra). Backend: ver `apps-script/DESC.md` — **manual, no desplegado**.
