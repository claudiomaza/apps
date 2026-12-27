# Chat por palabras clave (`chat-keywords`) — Producto 1

Asistente de preguntas frecuentes que busca **solo por palabras clave** (sin significado). Producto distinto e independiente de `chat-keyword-semantic/`: este no descarga ningún modelo de IA.

| Decisión | Full frontend (elegido) | Backend Apps Script (opcional) |
|---|---|---|
| Base | `knowledge-base.json` versionado | Sheet vía `Code.gs` |
| Búsqueda | BM25 + índice invertido (`../shared/engines.js`) | Match textual en GAS + `CacheService` |
| Red | Solo carga inicial | Solo si activás `CONFIG.backendUrl` |
| Cuota GAS | 0 por defecto | 1 invocación por búsqueda remota |

## Archivos

- `index.html`, `styles.css`, `app.js` — UI simple desde `../shared/simple-ui.js` (+ `simple-body.html`/`simple.css`); la UI completa vive en `../chat/`.
- `knowledge-base.json` — esquema Drive: `pregunta, respuesta, tema, intenciones, palabras_clave` (`_*` ignorado). Hoy **datos de ejemplo**.
- `tests/keywords.test.mjs` — `node chat-keywords/tests/keywords.test.mjs`.

> Nota UI compartida: esta entrega copia la base común a cada app (`styles.css`/`app.js` incluyen el código compartido de Drive) y centraliza los motores en `shared/engines.js`. La consolidación a un único `shared/chat-ui.js` cargado por ambas se deja como refactor siguiente para no romper los handlers `onclick` históricos en una sola pasada.



> **UI simple (desde esta entrega):** esta app usa la UI simple compartida
> (`shared/simple-ui.js` + `shared/simple-body.html` + `shared/simple.css`): una sola
> conversación, píldora de entrada y las acciones esenciales sobre cada mensaje
> (tocar un mensaje → 🔍 Buscar en el chat · 📤 Compartir · 📌 Fijar · 🗑️ Eliminar · ❌ Cancelar),
> más menú ☰ con buscar, fijados, compartir chat, limpiar y tema. Sin pestañas, sin bloc
> de notas y sin vista de tarjetas. La UI completa quedó en `chat/`.
> Motor conservado: BM25 (solo palabras clave). Tests: ver abajo.

## Actualizar la base (pipeline)

```bash
node tools/build-kb.mjs --in mi-base.csv --out chat-keywords/knowledge-base.json
```
Subir `"version"`, `CONFIG.cacheKey` y los `?v=`; commit + push a `main` → Pages.

Limitaciones: léxico puro (sin sinónimos no previstos no encuentra). Backend: ver `apps-script/DESC.md` — **manual, no desplegado**.
## Base desde Apps Script (modelo MGD)

La base ya no vive solo en el frontend: `apps-script/Code.gs` expone la tabla
como API JSON de solo lectura. El chat la carga **una sola vez** al abrir
(`CONFIG.apiUrl` en `app.js`) y después busca 100% en local — cero red por
consulta y cero red por timer. Mientras `apiUrl` esté vacía, se usa el
`knowledge-base.json` local de respaldo con el mismo contrato.
Deploy manual de Claudio (pegar, desplegar como Web App, pegar la URL `/exec`):
ver `apps-script/DESC.md`. El agente no despliega el backend.
