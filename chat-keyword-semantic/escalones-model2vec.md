# Posibles mejoras del motor de búsqueda (escalones de evolución)

Documento de planificación. **No cambia el comportamiento actual**: el chat sigue
siendo ligero (BM25 + semántico léxico local, sin WASM, sin red por consulta).
Estos dos escalones se aplicarían **solo si la base crece mucho** o si las
consultas reales empiezan a fallar por sinónimos no cubiertos.

## Estado actual (referencia)

- Motor: `shared/engines.js` (~9 KB). Dos señales fusionadas por RRF (`k=60`):
  - **KeywordEngine BM25** sobre `pregunta/intenciones/palabras_clave/tema`
    (pesos 3 / 2,5 / 2 / 1,5; bonus +5 por frase textual).
  - **SemanticLocal**: vector disperso de tokens (stemming ES simple) +
    12 grupos de sinónimos ES + trigramas de caracteres (peso 0,35) + coseno.
    No hay IDF en esta rama (conteos crudos).
- Umbral de confianza `CONFIG.minConfidence = 0.022` sobre el score RRF
  (gibberish ≈ 0.016; consulta válida ≈ 0.033).
- Base: 1 sola llamada al abrir (Apps Script multi-hoja → JSON v2); búsqueda
  100% local, cero red por consulta, cero timers.
- La rama neuronal de `engines.js` (embeddings / `queryEmbedding`) existe pero
  está **apagada** en este chat (`buildHybrid(DATABASE, {})`, búsqueda con
  `null`). Los escalones de abajo encajan ahí sin rehacer la app.

## Escalón A — Model2Vec ultraliviano recortado (semántica real ≤500 KB)

**Idea:** vectores **densos** destilados de un transformer (Model2Vec), pero
recortados a ≤500 KB en vez de cargar la red o el modelo completo (~30 MB).

Cómo se construye (offline, **una sola vez**, fuera del navegador):

1. Tomar un modelo destilado tipo Model2Vec `potion-base-8M` (~30 MB en disco,
   256 dims, multilingüe) como maestro.
2. Quedarse **solo con los vectores de los tokens del vocabulario de la base**
   (poda de vocabulario: lo que no aparece en la planilla no se incluye).
3. Reducir dimensiones (p. ej. 256 → 64) y cuantizar a int8.
4. Publicar la tabla como asset del chat (≤500 KB estimados: ~64 bytes/token ×
   vocabulario relevante; con 1.500-3.000 tokens ≈ 100-200 KB).

En el navegador (sin WASM, sin red):

- Cada término de la consulta busca su vector en la tabla; la consulta se
  vectoriza **promediando** los vectores de sus tokens (así trabaja Model2Vec:
  no corre la red al inferir, solo lookup + promedio).
- Coseno denso contra cada fila → **sinónimos no escritos a mano** quedan
  cerca aunque no compartan ningún término (“boleta” ≈ “documento”).

### Cuándo conviene

- La base crece (cientos/miles de filas) y mantener sinónimos a mano deja de
  escalar, **o** el registro de consultas reales muestra fallos repetidos por
  vocabulario no cubierto.
- Se quiere aproximación por significado sin pagar una red neuronal en el
  cliente ni llamadas por consulta al backend.

### Costos / límites

- Hay que **portar el tokenizer** del modelo a JS (no trivial) y regenerar la
  tabla cuando el vocabulario de la base cambie mucho.
- Término nuevo fuera del vocabulario podado → sin vector (cae a BM25/trigramas
  como hoy; no rompe nada).
- Calidad menor que el modelo completo/mayor; suficiente para un dominio
  cerrado de FAQs, no es un embedding general.
- Integración: tercer motor en `buildHybrid` fusionado por RRF (la rama de
  embeddings ya existe), sin tocar UI ni contrato JSON de la API.

### Validación sugerida antes de adoptar

1. Generar la tabla con el vocabulario actual de la planilla y medir peso real.
2. Batería comparativa contra el motor actual con las consultas ya probadas
   (gibberish, “papeles para el CENS”, 16 años, EaD) **más** casos con sinónimos
   fuera de los 12 grupos (“boleta”, “matricularme”, typos).
3. Adoptar solo si mejora casos reales sin romper los actuales; el umbral
   `minConfidence` se recalibraría con los scores observados.

## Escalón B — Model2Vec shimmer (sparse, reemplazo de BM25)

**Idea:** `shimmer` es el modelo **sparse** de Model2Vec: <1 MB, ~76k
parámetros, pensado como reemplazo drop-in de BM25 (índice invertido con
pesos por término aprendidos de un transformer, no conteos crudos).

### Cuándo conviene

- La base crece mucho y el ranking por palabras clave exactas empieza a
  quedarse corto (muchos empates, términos frecuentes que confunden), pero
  todavía **no** hace falta semántica densa.
- Quiere una mejora incremental con el menor cambio posible: sigue siendo
  búsqueda léxica/dispersa, sin vectores densos ni tokenizer complejo de
  embeddings.

### Costos / límites

- Sigue dependiendo de **overlap de términos** (con expansión sparse aprendida):
  no resuelve “boleta ≈ documento” si el modelo no lo expande; para eso está
  el Escalón A.
- Requiere portar/integrar el modelo sparse en JS y recalibrar pesos/umbrales;
  la ganancia sobre un BM25 bien ponderado hay que **medirla** con consultas
  reales antes de adoptar (puede ser marginal en una base chica).

### Orden sugerido

1. Primero **B (shimmer)** si el problema es ranking léxico con base grande.
2. Después **A (ultraliviano recortado)** si el problema es significado/sinónimos.
3. Ambos son escalones opcionales: el motor actual queda como base estable y
   cada escalón se adopta solo con evidencia (batería comparativa + QA en los
   3 navegadores, como hasta ahora).

## Referencias

- Model2Vec (Minish Lab): <https://github.com/MinishLab/model2vec>
- Docs Model2Vec: <https://minish.ai/packages/model2vec/introduction/>
  (tabla: mejor modelo denso ~30 MB; modelo sparse `shimmer` <1 MB / 76k params;
  cuantización y poda de vocabulario documentadas en “How Model2Vec works”).
- `potion-base-8M` (maestro sugerido para el recorte): disco ~30 MB, 256 dims.
