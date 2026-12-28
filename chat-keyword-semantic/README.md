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
| IA en GAS | — | GAS solo expone la tabla como JSON (sin cálculo neuronal). La búsqueda corre 100% en local |
| Modelo neuronal | — (ninguno en modo ligero: sin WASM, sin descarga de ~136 MB) | — |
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
> Motor actual: híbrido local ligero (BM25 + semántico local), sin WASM y sin vectores precalculados.

## Pipeline recomendado

```bash
node tools/build-kb.mjs --in mi-base.csv --out chat-keyword-semantic/knowledge-base.json --embeddings chat-keyword-semantic/embeddings.json
```
No hay pre-cálculo: Apps Script convierte la tabla en JSON y el chat busca en local. El workflow de Actions y `tools/calc-embeddings.mjs` fueron retirados.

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


## Interacción del mensaje (v26)

- El menú *Buscar en chat / Compartir / Fijar / Eliminar* **no** se abre con un toque común: va solo con el botón **⋮** de cada burbuja (un toque común no abre nada) y trae únicamente **Copiar · Eliminar · Cancelar**.
- **Ver más** es un botón real (azul, pill) que despliega el resto de la respuesta **dentro de la misma burbuja** y alterna a *Ver menos*; la vista previa muestra título/subtítulo y el inicio útil del texto.
- El menú contextual se posiciona dentro del viewport (con clamp por tamaño) y se cierra al scrollear el chat o con Escape.

- v28: se retiró el botón ⋮; las opciones Buscar/Compartir/Fijar del mensaje ya no se ofrecen.
- v30: vuelven los tres puntos (decisión final de Claudio); sin pulsación larga.
- v31: la burbuja ya no se selecciona al tocarla (sin cursor pointer); el menú ⋮ es un popover compacto de 168px anclado al botón.
- v32: el menú ⋮ se ancla a la burbuja (arriba-derecha, clamp al viewport); antes dependía de la geometría del botón y en click sintético salía lejos.

## Modernización v33

- **CSS reescrito** (superficies planas, sombra suave, radios 20px, targets ≥44px, tipografía del sistema, dark mode con variables).
- **Ver más unificado:** mensajes viejos guardados con `<a class=view-more-link>` (texto subrayado) se convierten al botón píldora al abrir (`migrateLegacyMessages` + `normalizeRenderedMsg`); el toggle es idéntico para ambos formatos.
- **Sin selección al tocar:** `.msg{ user-select:none; -webkit-touch-callout:none; touch-action:manipulation }` (Copiar sigue funcionando desde el menú ⋮).
- **Menú ⋮ anclado dentro de la burbuja** (popover absoluto, sin depender de `getBoundingClientRect`).

## v34 — ⋮ por delegación, menús FSM y estilo Gemini

- **Tres puntos en todo globo:** el ⋮ se abre por *delegación global* (un solo handler en `document`), ya no por `onclick` del botón; los globos re-renderizados desde `localStorage` también lo tienen activo. Antes el `onclick` se perdía al re-renderizar y el bot quedaba mudo.
- **Un solo estado para los dos menús (`MenuFSM`):** `closed | msg | hamburger`. Abrir uno cierra el otro; tocar el mismo ⋮/☰ lo alterna. **Tocar fuera** de la ventana abierta lo cierra en `pointerdown` (antes de que el elemento de abajo reciba la acción). Escape y scroll también cierran el de mensaje.
- **`formatMsg` a prueba de `**` literales:** renderiza con `marked` y limpia residuos `**` de los nodos de texto (excepto en `code`); `stripMarkdown` (Copiar/Exportar) renderiza y extrae texto limpio. Mismo tratamiento para mensajes guardados viejos.
- **Estilo Gemini:** header transparente, globo del bot sin caja (texto plano), pill de usuario suave, input pill grande con sombra y foco azul, enviar con degradado Gemini, “Ver más” suave, badge como chip. Dark mode con las mismas variables.

## v35 — diagnóstico ⋮ + selección por pulsación larga

- **Tres puntos:** el menú contextual dejó de montarse *dentro* de la burbuja (`position:absolute` + `appendChild`): pasa a `position:fixed` en `body` (z-index alto), posicionado bajo el botón con clamp al viewport. En algunos navegadores el popover dentro del globo quedaba fuera del área visible/táctil. Los ítems Copiar/Eliminar/Cancelar se despachan por **delegación** (`data-act`), sin `onclick` inline. El botón ⋮ crece a 44px con fondo visible.
- **Selección con pulsación larga:** se revierte el bloqueo v31 — `.msg{ user-select:text; -webkit-touch-callout:default }` — tocar rápido no selecciona nada (no hay selección sin gesto), pero mantener presionado selecciona el texto del globo como en cualquier chat (Gemini/WhatsApp). Copiar sigue disponible desde el ⋮.

## v36 — menú anclado en la burbuja (sin depender de mediciones)

La v35 pasó el menú a `position:fixed` en `body` posicionado por `getBoundingClientRect()`: en entornos donde esas mediciones dan 0 el menú caía en una esquina (visto en captura QA). Vuelve el popover **absoluto dentro de la burbuja** (CSS puro, sin mediciones), con `overflow:visible`, ítems por delegación (`data-act`), botón ⋮ de 44px visible y selección de texto por pulsación larga de la v35.

## v37 — ⋮ del bot confiable + fuera el badge de relevancia

- **Badge retirado:** las respuestas nuevas ya no anteponen `✦ 3% relevancia · híbrido local · ligero sin WASM`; los mensajes viejos guardados lo pierden al renderizar (`formatMsg` elimina `.confidence-badge`) y al copiar/exportar (`stripMarkdown`). Red de seguridad CSS: `.confidence-badge{display:none}`.
- **⋮ en la respuesta del bot:** el botón suma listener directo (además de la delegación global, con corte de propagación para no togglear dos veces) y queda sin callout de selección. El menú pasa a **fixed en el viewport** cuando el navegador da medidas reales (teléfono): vive en `body`, bajo el botón, siempre visible y tocable; en entornos sin layout medible cae al modo absoluto dentro de la burbuja. Se elimina el cierre por scroll del contenedor (podía cerrar el menú recién abierto al ajustar el scroll tras el toque). El tuyo sigue igual de bien.

## v38 — causa raíz del (⋮) mudo en el globo del bot

La v37 agregó un listener *directo* en el botón ⋮ además de la delegación global: un solo toque disparaba `showContextMenu` dos veces y la segunda toggleaba el menú recién abierto → se veía muerto (en el globo del usuario no había listener directo, por eso ahí andaba). Corrección: **solo delegación** + veto anti doble-disparo por `event.timeStamp` en `showContextMenu`. El badge de relevancia sigue retirado.

## v39 — (⋮) del bot: pointerup + guardias

Diagnóstico v38: en el entorno de prueba el hit-test del botón del bot daba `null` (fuera del viewport de QA, no reproducible como bug). Refuerzo transversal: el (⋮) también responde a `pointerup` (con el veto anti doble-disparo para no togglear dos veces), el cierre-por-fuera ignora todo `pointerdown` sobre un (⋮), y el botón declara `pointer-events:auto`. Aplica igual a tu globo y al del bot.

## v40 — un solo disparador para el (⋮)

La v39 sumó apertura por `pointerup` además del `click`: el mismo toque abría con pointerup y cerraba con el click siguiente (doble toggle confirmado por instrumentación evento-por-evento). Se retira el handler de `pointerup` y el veto pasa a ser por índice+ventana temporal (800ms): un gesto = una sola apertura; el toque siguiente legitimo sí alterna. Queda solo el click delegado.

## v41 — selección de texto bien visible

El `::selection` usaba `--primary-soft` (`#e8f0fe`, azul casi blanco): sobre el fondo claro del chat la selección apenas se distinguía (visto en capturas de Claudio, claro y oscuro). Nueva variable dedicada `--sel-bg/--sel-fg`: azul pleno `#1a73e8` con texto blanco en claro, y `#8ab4f8` con texto oscuro en dark. Aplica a todo el chat y con peso 650 dentro de los globos. Las manijas azules del sistema (arrastre de selección) no son controlables por CSS — son del navegador/teléfono.

## v42 — enlaces siempre en ventana nueva

Todo enlace `http(s)` dentro de un mensaje se renderiza con `target=_blank rel="noopener noreferrer"` en `formatMsg`, con red de seguridad en `normalizeRenderedMsg` y en el click delegado global (para mensajes ya pintados). Los enlaces internos (`#`) o `javascript:` pierden el `href` (no navegan). El botón Ver más y los botones de sugerencia no son enlaces: siguen sin navegar.

## v43 — enlaces: interceptación de click (ventana nueva garantizada)

El enlace suelto `https://forms.gle/...` de la fila `secundaria-distancia` ya salía con `target=_blank` en las pruebas, pero en el teléfono de Claudio no abrió en ventana nueva (probable versión vieja en memoria/caché del navegador). v43 no depende del atributo: el click delegado intercepta todo `a[href]` http(s) dentro de `.msg`, hace `preventDefault` y `window.open(href,'_blank','noopener,noreferrer')`; si el popup es bloqueado, cae a `location` como último recurso. Internos `#`/`javascript:` se cancelan sin navegar.

## v44 — QA intenso (diagnose): umbral de confianza + Ver más persistente

Batería E2E `qaA/B/C/D` (Moli, v43): seguridad sólida (XSS de usuario/planilla/tema neutralizado, 0 errores). Defectos confirmados y corregidos: (1) **sin umbral**: gibberish (`asdf qwer…`, score RRF 0.016) y saludos cortos (`hola`, `sí`) contestaban cualquier fila; válida ~0.033. `minConfidence: 0.022` en `findAnswer` separa ambos mundos → fallback honesto. (2) **“Ver más” se cerraba al refrescar**: el estado expandido ahora se guarda en `msg.expanded` al alternar y se reaplica en `normalizeRenderedMsg` (refresco, fijados, búsqueda). (3) Fila `secundaria-cens`: reforzadas `intenciones`/`palabras_clave` (papeles/documentos/requisitos) para ganarle a `diferencia-cens-cebja` ante “¿qué papeles necesito para el CENS?”.

## v45 — fix del fix: índice explícito para reabrir Ver más

En v44 `normalizeRenderedMsg` buscaba `data-index` subiendo a `.msg`, pero al normalizar el `contentDiv` aún no cuelga del globo: el índice era NaN y el estado expandido nunca se reaplicaba. Ahora `renderMessage` pasa `index` por parámetro.

## Posibles mejoras del motor (solo si la base crece)

- **[Model2Vec ultraliviano recortado](escalones-model2vec.md#escalón-a--model2vec-ultraliviano-recortado-semántica-real-≤500-kb)**: vectores densos destilados, podados al vocabulario de la base (≤500 KB estimados), sin WASM ni red por consulta. Aporta semántica real (sinónimos no escritos a mano) cuando la base es grande o fallan consultas por vocabulario nuevo.
- **[Model2Vec shimmer (sparse)](escalones-model2vec.md#escalón-b--model2vec-shimmer-sparse-reemplazo-de-bm25)**: reemplazo <1 MB de BM25 con pesos aprendidos; mejora incremental de ranking léxico con base grande, sin semántica densa.

Detalle completo (cómo se construye, cuándo conviene, costos y validación): [`escalones-model2vec.md`](escalones-model2vec.md). Son escalones **opcionales**: se adoptan solo con batería comparativa que demuestre mejora sobre el motor actual.
