# Chat por palabras clave (`chat-keywords`)

Asistente tipo chat que responde buscando por **palabras clave / coincidencia textual** sobre una base de conocimiento versionada en el repo. Es la evolución del chatbot v1.2.2 de Drive (Fuse.js + Google Sheets + Apps Script) a **full frontend**: la base vive en `knowledge-base.json`, se indexa en el navegador con índice invertido + TF/IDF y respuestas con citas/fuente (tema + pregunta origen).

| Decisión | Full frontend (elegido) | Backend Apps Script |
|---|---|---|
| Base RAG | `knowledge-base.json` en el repo (chica) | Sheet compartida |
| Búsqueda | Índice invertido en memoria (este repo) + Fuse.js CDN como librería histórica | GAS por request |
| Red | Solo `fetch` inicial de la KB al abrir (acción del usuario); cero polling/timers | 1 invocación por carga |
| Cuota Apps Script | **0** | Consume cuota del dueño por llamada |
| Cuándo convendría backend | — | Si la KB deja de entrar en JSON o se comparte estado entre usuarios |

**Regla aplicada:** full frontend por defecto; backend solo si hace falta estado compartido, caché costosa para todos o modelo que no corre en el navegador. Acá no hace falta.

## Arquitectura

- `index.html` + `styles.css` — UI reutilizada del material de Drive (tabs, menú, destacados, dark mode, exportar), con assets `?v=1` (cache-busting).
- `search.js` — índice invertido, normalización sin acentos, stemming simple ES, IDF, ranking y bonus por frase. Sin dependencias, testeable en Node.
- `app.js` — carga/caché local (`localStorage`, clave `chat-keywords:kb:v1`), comandos `/temas` y `/tema X`, variables `{{columna}}`, “Ver más”, sugerencias.
- `knowledge-base.json` — documentos `{pregunta, respuesta, tema, intenciones, palabras_clave}` (mismo esquema de Drive). Hoy contiene **datos de ejemplo** extraídos del README/SCHEMA de Drive (no había filas de datos en las carpetas).
- `apps-script/` — backend **opcional/manual**: `doGet` devuelve la KB desde la Sheet y cachea con `CacheService` (clave = hash de la hoja+versión, TTL 1 h). **Claudio lo pega y redespliega manualmente; el agente no lo despliega.** La app actual no lo usa (apunta a `knowledge-base.json`).
- `tests/search.test.mjs` — `node tests/search.test.mjs`.

## Local-first / cero red por timer

- Estado del chat en `localStorage`. La KB se cachea localmente tras la primera carga.
- **No hay** `setInterval`, polling ni sync automática. Solo red al cargar la página (fetch de la KB) o acción explícita del usuario.

## Cómo actualizar la base RAG

1. Editá `knowledge-base.json` (agregá documentos con el esquema de arriba; columnas `_...` se ignoran).
2. Subí la versión en el JSON (`"version"`), la clave de caché en `app.js` (`chat-keywords:kb:vN`) y el `?v=` de `index.html`/`app.js`/`search.js`.
3. Commit + push a `main` → GitHub Pages publica solo.

## Limitaciones

- Búsqueda léxica: sinónimos fuera de `intenciones`/`palabras_clave` pueden no matchear (para eso está `chat-semantic/`).
- Stemming simple ES; textos muy largos ralentizan la comparación por frase (acotado: solo pregunta+intenciones).
- Sin backend: la KB es pública en Pages (no guardar datos sensibles).

## Deploy

- Frontend: automático vía GitHub Pages desde `main` (`https://claudiomaza.github.io/apps/chat-keywords/`).
- Backend Apps Script (opcional): pegar `apps-script/Code.gs`, crear `appsscript.json` si falta, desplegar como Web App y —recién ahí— apuntar `CONFIG.kbUrl` a la URL `/exec`. **No desplegado por el agente.**
