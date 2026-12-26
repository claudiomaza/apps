# Chat semántico / RAG (`chat-semantic`)

Asistente tipo chat que busca **por significado**, no solo por palabras exactas. Reutiliza la librería del material de Drive: **Transformers.js (`Xenova/all-MiniLM-L6-v2`, 384 dims) + Orama** vectorial, con un **fallback semántico local** (TF-IDF + sinónimos ES + trigramas, cosine) para que la app funcione offline aunque el modelo neuronal (~22 MB) no descargue.

| Decisión | Full frontend (elegido) | Backend Apps Script |
|---|---|---|
| Base RAG/vectorial | `knowledge-base.json` + embeddings en el navegador | Sheet + GAS |
| Modelo | Transformers.js en el cliente (privado, sin cuota) | No corre en GAS (V8 sin WASM pesado) |
| Búsqueda | Orama vectorial; fallback `semantic-core.js` | Léxica en GAS (perdería lo semántico) |
| Caché costosa compartida | Embeddings se cachean en el navegador (Cache Storage del modelo) | `CacheService` por consulta normalizada |
| Cuándo convendría backend | — | Si hubiera que compartir caché de respuestas entre usuarios o la KB no entrara en JSON |

**Regla:** backend solo si hace falta estado compartido, caché costosa para todos o modelo que no corre en frontend. El modelo **sí** corre en frontend (es el diseño de Drive v2.0), así que full frontend.

## Arquitectura

- `index.html` + `styles.css` — UI de Drive v2.0 (overlay de carga con progreso, badge de relevancia, tabs, dark mode), assets con `?v=1`.
- `semantic-core.js` — fallback local 100% offline: tokens normalizados con stemming, grupos de sinónimos ES, trigramas y cosine similarity. Testeable en Node sin descargar el modelo.
- `app.js` — intenta motor neuronal (Orama + Transformers.js, umbral 0.70 del original); si falla por red/timeout, sigue con el local (umbral 0.12 sobre cosine TF-IDF). Comandos `/temas`, `/tema X`, variables `{{columna}}`, “Ver más”, sugerencias semánticas.
- `knowledge-base.json` — mismo esquema de Drive (`pregunta, respuesta, tema, intenciones, palabras_clave`; `_...` ignorado). Hoy con **datos de ejemplo** del README/SCHEMA (no había filas en Drive).
- `apps-script/` — backend **opcional/manual**: devuelve la KB y cachea respuestas por clave derivada de la consulta normalizada (`CacheService`, TTL 1 h, sin datos sensibles). **Claudio lo pega y redespliega manualmente; el agente no lo despliega.** No interviene en la búsqueda semántica actual.
- `tests/semantic.test.mjs` — `node tests/semantic.test.mjs` (valida el fallback local: matchea por significado sin palabras exactas).

## Local-first / cero red por timer

- KB y conversaciones en `localStorage`; modelo cacheado por el navegador.
- **No hay** `setInterval`, polling ni sync automática a Apps Script. Red solo al abrir (KB + modelo neuronal) o por acción explícita.

## Cómo actualizar la base RAG

1. Editá `knowledge-base.json`; subí `"version"`, la clave `chat-semantic:kb:vN` en `app.js` y los `?v=` en `index.html`.
2. Al cambiar documentos, los embeddings se recalculan en el navegador al abrir (para KB grande, precomputarlos y versionarlos en un `embeddings.json` es la mejora siguiente).
3. Commit + push a `main` → GitHub Pages.

## Limitaciones

- Primera carga neuronal pesada (~22 MB) y lenta en equipos con poca RAM; por eso existe el fallback local instantáneo.
- El fallback local es TF-IDF con sinónimos curados, no un LLM: fuera de esos grupos se apoya en trigramas/token overlap.
- Sin backend: KB pública en Pages (no guardar datos sensibles).

## Deploy

- Frontend: automático vía GitHub Pages desde `main` (`https://claudiomaza.github.io/apps/chat-semantic/`).
- Backend Apps Script (opcional): pegar `apps-script/Code.gs` y redesplegar manualmente vos. **No desplegado por el agente.**
