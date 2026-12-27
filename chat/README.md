# Chat completo (`chat/`)

La **UI completa** del chat (la que antes usaban `chat-keywords/` y `chat-keyword-semantic/`),
conservada tal cual: pestañas fijadas (📌 Bloc de notas), vista de pestañas barra/lista/tarjetas
configurable, bloc de notas local CRUD (IndexedDB), menú con buscar en chat, destacados,
nueva conversación, administrar chats, exportar, limpiar y tema oscuro. Acciones sobre cada
mensaje al tocarlo: 📌 destacar/fijar · 📤 compartir · 🗑️ eliminar · ❌ cancelar.

| Decisión | Full frontend (elegido) | Backend Apps Script (opcional) |
|---|---|---|
| Base | `knowledge-base.json` versionado | Sheet vía `Code.gs` |
| Búsqueda | BM25 + índice invertido (`../shared/engines.js`) | Match textual en GAS + `CacheService` |
| Red | Solo carga inicial | Solo si activás `CONFIG.backendUrl` |
| Cuota GAS | 0 por defecto | 1 invocación por búsqueda remota |

- `tests/keywords.test.mjs` — `node chat/tests/keywords.test.mjs`.
- Las apps de búsqueda (`../chat-keywords/`, `../chat-keyword-semantic/`) usan ahora una
  **UI simple** (`../shared/simple-ui.js`); esta carpeta conserva la experiencia completa.
- Backend Apps Script: ver `apps-script/DESC.md` — **manual, no desplegado**.
