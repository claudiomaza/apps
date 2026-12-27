# Apps Script — API de datos (manual, modelo MGD)

`Code.gs` expone la tabla como API JSON de solo lectura. **No está desplegado**:
lo pegás y redesplegás vos (Claudio), como en MGD. El agente no despliega nada.

## Contrato

- `GET` (sin parámetros, o `?hoja=Base`) → una sola carga:
  `{ version, updated, source, documents: [ {id, pregunta, respuesta, tema, intenciones, palabras_clave, ...} ] }`
- Encabezados normalizados (minúsculas, espacios → `_`). Columnas que empiezan
  con `_` son de control y **no** salen en la API. Filas sin `pregunta` se descartan;
  sin `id` se genera `fila-<n>`.
- `?mode=search&q=...` → respaldo opcional `{results:[...]}` con caché por consulta.
  El arranque **no** lo usa: el chat carga la base 1 vez y busca en local.

## Deploy (manual)

1. Pegar `Code.gs` en el proyecto Apps Script vinculado a la planilla
   (o completar `SHEET_ID`).
2. Desplegar como Web App: **Ejecutar como: Yo** · **Acceso: Cualquiera**.
3. Pegar la URL `.../exec` en `CONFIG.apiUrl` de `app.js` y subir `?v=`.

Mientras `apiUrl` esté vacía, el frontend usa el `knowledge-base.json` local
de respaldo (mismo contrato). Cero red por timer en ambos casos.

## Botones en la hoja y pre-cálculo de vectores (modelo óptimo)

Apps Script **no puede** correr Transformers.js/ONNX (sin runtime WASM viable,
límites de memoria/tiempo): el vector neuronal no se calcula adentro de GAS.
El modelo óptimo es **híbrido**: la hoja manda, GitHub Actions calcula una vez,
Apps Script persiste.

1. **Inicializar** (menú `Chat KB → Inicializar columnas` en la hoja): crea la
   hoja `Base` si falta y asegura las columnas
   `id, pregunta, respuesta, tema, intenciones, palabras_clave, _embedding, _hash, _actualizado`.
2. Completás la tabla. Cada fila con `pregunta` es un documento.
3. **Calcular** (`Chat KB → Calcular vectores`): detecta vectores faltantes o
   vencidos (hash SHA-256 del texto buscable ≠ `_hash`) y dispara GitHub Actions
   si `GITHUB_ACTIONS_WEBHOOK_URL` está configurada; si no, el menú te deja el
   paso a paso. También podés correrlo manual: Actions → *Calcular embeddings*
   → Run workflow, o `node tools/calc-embeddings.mjs --api <URL> --post <URL> --token <TOKEN>`.
4. La Action trae la base por la API, calcula **solo lo que falta** con el mismo
   modelo de la consulta (`Xenova/paraphrase-multilingual-MiniLM-L12-v2`, 384 dims)
   y devuelve los vectores por `doPost` (header `X-KB-Token`): el script los
   escribe en `_embedding` + `_hash` + `_actualizado` e invalida la caché.
5. El frontend carga contenido + vectores en una sola llamada y matchea la
   consulta por coseno contra esa base precalculada (más BM25 + semántico local).

Secrets en GitHub (Settings → Secrets and variables → Actions):
`KB_API_URL`, `KB_POST_URL` (misma URL `/exec`), `KB_WRITE_TOKEN`
(el valor de `KB_WRITE_TOKEN` en *Propiedades del script* de Apps Script;
el menú lo crea si no existe — copialo de ahí).

Sin URL `apiUrl` configurada, el frontend sigue con el `knowledge-base.json`
local de respaldo y la semántica calcula los vectores en el navegador.
