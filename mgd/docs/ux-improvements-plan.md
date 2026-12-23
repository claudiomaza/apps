# MGD — Plan de optimizaciones de usabilidad (2026-12-21)

Origen: QA gobernada 2026-12-20/21 (Broker-Go/MCP sobre VM1) + revisión de
`mgd/app.js`, `mgd/stage-store.js` y `mgd/apps-script/Code.gs` en `main`.

## Restricción de diseño (cuota Apps Script)

**Nunca** se agrega una llamada de red en temporizador ni por evento de cierre.
Apps Script tiene cuota diaria de invocaciones/URL-fetch y el costo por
usuario se multiplicaría. Todo el trabajo en segundo plano es **local**
(IndexedDB / memoria); la única ida a Sheets sigue siendo `saveBatch` /
`trashRecord` / `restoreRecord`, iniciada por la persona (botón Sincronizar,
o el intento único y acotado de "respaldo al cerrar" descrito en U4, que solo
corre si hay cambios sin sincronizar y **una** vez por cierre).

## Hallazgos (evidencia en el código actual)

1. **El borrador ya es durable pero invisible.** `stageRecord` persiste en
   IndexedDB vía `StageStore` y sobrevive recargas; `updateSyncUI` muestra
   el conteo en el botón. Lo que falta es confirmación explícita y aviso al
   salir con cambios sin sincronizar.
2. **Errores crudos al usuario.** ~35 sitios interpolan `e.message` en toasts
   (`'No se pudo …: '+e.message`); los códigos del backend
   (`DATA_CONFLICT`, `RECORD_PARENT_DELETED`, `SESSION_EXPIRED`, …) llegan
   sin traducir en la mayoría de los caminos. Solo algunos handlers mapean
   (`WEIGHT_REMAINDER`, `INVALID_CREDENTIALS`, …).
3. **Sin deshacer.** No hay undo para altas/bajas preparadas ni para las ya
   sincronizadas; el camino actual es papelera (admin) o cancelar el alta
   pendiente con mensajes existentes pero enterrados en cada flujo.
4. **Login sin reintento.** Un timeout/red lenta en `auth` deja al usuario en
   la pantalla de login con un error, sin reintento automático acotado.
5. **Nota numérica vs. asistencia.** El front ya exige elegir la asistencia
   presente (`attendanceId`) al cargar, pero el motivo solo se explica al
   fallar contra el backend (`GRADE_REQUIRES_PRESENT_ATTENDANCE`).

## Cambios planificados (TDD: test primero, rojo → verde)

### U1 — Traducción central de errores del backend
- Nueva tabla `ERROR_MESSAGES` + `humanErrorMessage(codeOrError, fallback)`
  en `app.js`, usada por `apiRequest` para normalizar el `Error.message`
  cuando es un código conocido de la lista pública de `Code.gs`
  (`publicError_` allowlist + códigos de negocio).
- Aplicación en los sitios que hoy muestran `e.message` crudo: se reemplaza
  por la función central conservando el prefijo humano existente cuando lo hay.
- Códigos cubiertos (mínimo): `DATA_CONFLICT`, `RECORD_PARENT_DELETED`,
  `RECORD_HAS_DEPENDENTS`, `RECORD_IN_TRASH`, `GRADE_REQUIRES_PRESENT_ATTENDANCE`,
  `ATTENDANCE_MEMBERSHIP_REQUIRED`, `OBSERVATION_MEMBERSHIP_REQUIRED`,
  `SESSION_EXPIRED`, `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `BUSY_RETRY`,
  `DUPLICATE_ATTENDANCE`, `WEIGHT_REMAINDER`, `REQUEST_TIMEOUT`,
  `LOGIN_REQUIRED`. Mensaje genérico seguro para el resto.
- Test: `mgd/tests/ux-error-messages.test.js` (ejecuta la tabla + función en
  VM con el código extraído de `app.js`, como hace `stage-contract`).

### U2 — Estado de borrador visible y aviso al salir (solo local)
- Al preparar un cambio, feedback inmediato: el botón Sincronizar ya muestra
  el conteo (`⇧ Revisar y sincronizar · N`); se agrega texto explícito
  "Guardado en este dispositivo · pendiente de sincronizar" en `#sync-state`
  cuando hay staged y no hay conflicto.
- `beforeunload` **solo local**: si `stagedRecords.size>0`, el navegador
  muestra su aviso estándar de salida. Cero red.
- Test: `mgd/tests/ux-draft-state.test.js` (contrato: handler registrado,
  texto presente, y **ninguna** llamada `apiRequest/fetch` nueva en el handler).

### U3 — Deshacer la preparación (alta/baja pendiente)
- Reutilizar el camino existente de "cancelar alta/baja pendiente": al
  preparar un alta o baja, toast con acción **Deshacer** que descarta el
  staged correspondiente (local, sin red) y restaura el estado previo en UX.
- Alcance acotado: solo cambios *preparados* (aún no sincronizados). Lo ya
  sincronizado sigue yendo a papelera/restauración como hoy.
- Test: `mgd/tests/ux-undo-stage.test.js`.

### U4 — Respaldo al cerrar sesión (un intento, acotado)
- Al cerrar sesión o al `beforeunload`, si hay staged sin sincronizar, se
  intenta **una** sync con timeout corto reutilizando `syncStagedChanges`
  (que ya deduplica y valida conflictos). Guardia de una sola vez por
  cierre para no multiplicar invocaciones.
- Si falla, el borrador queda en IndexedDB (comportamiento actual) y el
  aviso de U2 ya habrá advertido al usuario.
- Test: `mgd/tests/ux-close-sync.test.js` (contrato: guard de un intento,
  timeout acotado, sin temporizadores periódicos).

### U5 — Login con un reintento automático
- En el submit de login, ante `REQUEST_TIMEOUT` o error de red, un único
  reintento tras breve pausa antes de mostrar el error. Credenciales
  rechazadas (`INVALID_CREDENTIALS`) **no** reintentan.
- Test: `mgd/tests/ux-login-retry.test.js`.

### U6 — Ayuda inline para nota numérica
- Texto de ayuda junto al selector de asistencia en la carga de notas:
  "Para poner una nota numérica, elegí primero la clase en la que el
  estudiante estuvo presente." Cuando el estudiante no tiene asistencia
  presente en la fecha, el mensaje lo dice antes de preparar.
- Test: `mgd/tests/ux-grade-help.test.js`.

## Fuera de alcance

- Autoguardado a Sheets por timer/eventos: **descartado por cuota** (ver arriba).
- Cambios en el contrato backend (`Code.gs`): ninguno; solo front + tests.
- Limpieza de datos sintéticos `*-broker-synth`: operativa, no código
  (requiere pedido explícito; conviene hacerla junto con el redespliegue).

## Verificación

- Suite completa `mgd/tests/*.test.js` desde la raíz del repo (63 actuales +
  los nuevos). El test `expected-endpoint` lee `mgd/config.js`: correr
  desde la raíz.
- QA gobernada posterior sobre la SPA, igual que en la sesión previa.

## Fase 2 — Operabilidad y UI moderna (2026-12-21, propuesta)

Diagnóstico sobre `main` actual: 13 vistas (`summary…trash`), ~10 visibles
para un docente (`data-admin-only` solo oculta admin/users/trash), 7
selectores de contexto (`school/subject/course/division/cutoff/subgroup/
cohort`) que se repiten por pantalla, aterrizaje en `summary` genérico, sin
modo oscuro, radios mezclados (10–13px) y 112 botones en el HTML.

Restricción intacta: todo es front/local. Cero llamadas nuevas a Apps Script;
el contexto recordado vive en `localStorage`, nunca en red.

### Operabilidad (orden de impacto)

- **F1 · Inicio “Hoy” por rol.** La pantalla inicial deja de ser un resumen
  genérico: próximos horarios de hoy, clases sin asistencia cargada, notas
  pendientes y cambios sin sincronizar, cada uno con botón que lleva a la
  acción. Esfuerzo M.
- **F2 · Contexto que se recuerda solo.** Recordar escuela/materia/curso/
  división por usuario en `localStorage`; auto-seleccionar cuando hay una
  única opción; ocultar `cutoff/subgroup/cohort` hasta que la vista los
  necesite (divulgación progresiva). Esfuerzo M.
- **F3 · Navegación por tarea, no por entidad.** Grupos: Hoy · Clase
  (asistencia, notas, libro de tema, observaciones) · Estudiantes ·
  Informes · Administración. El docente ve 4–5 destinos, no 10. Esfuerzo M.
- **F4 · Sesión de clase única.** Elegir clase una vez y trabajar asistencia,
  notas y tema en ese contexto compartido (hoy cada vista re-pide contexto).
  Esfuerzo L.
- **F5 · Buscador global de estudiante.** Un campo único (y atajo de teclado)
  que salta a la ficha/libreta. Esfuerzo S.
- **F6 · Estados vacíos con acción.** Cada lista vacía explica el primer paso
  con un botón (“Crear primera instancia”, “Cargar asistencia de hoy”).
  Esfuerzo S.
- **F7 · Sincronización siempre visible.** Pastilla de estado fija (header o
  barra inferior móvil) con conteo de pendientes; hoy el centro de sync vive
  en `summary`. Esfuerzo S.
- **F8 · Táctil y móvil.** Áreas táctiles ≥44px y navegación inferior en
  pantallas chicas en vez de sidebar. Esfuerzo M.

### UI moderna (sobre los tokens existentes)

- **U-A · Modo oscuro** con `prefers-color-scheme` + toggle manual guardado
  localmente; hoy no existe. Esfuerzo S/M.
- **U-B · Sistema de diseño mínimo:** una sola escala de radios (12/16px),
  espaciado en múltiplos de 4, tarjetas con sombra sutil (ya hay `--shadow`),
  chips de estado con texto (nunca solo color). Esfuerzo M.
- **U-C · Carga amable:** skeletons por vista en lugar de spinners sueltos;
  transiciones cortas respetando `prefers-reduced-motion` (ya contemplado).
  Esfuerzo S.
- **U-D · Accesibilidad AA:** contraste verificado de `--muted`/sidebar,
  foco visible, `aria-current` en la navegación activa. Esfuerzo S.

### Orden sugerido

1. F2 + F5 + F6 + F7 (rápidos, alto impacto diario).
2. U-A + U-B + U-C + U-D (pulido visual coherente).
3. F1 + F3 (reordenan la experiencia).
4. F4 + F8 (los más invasivos; requieren QA gobernada dedicada).

Método: igual que la fase 1 — un test `mgd/tests/ux-*.test.js` por cambio
(rojo → verde), suite completa desde la raíz del repo, sin tocar `Code.gs`.

## Fase 3 — Captura sin fricción (P0, 2026-12-21)

Origen: investigación web (NNGroup: carga cognitiva, divulgación progresiva,
formularios; informe británico *Making data work* sobre carga administrativa
docente). Principio: **capturar en el momento, con el mínimo dato útil, y
completar después solo si hace falta.** Apoyo para organizarse, no agobio por
completar. Restricción intacta: cero red nueva por timer; todo local/front.

- **P0-1 · Asistencia por excepción.** Sin registro previo, el estudiante
  aparece Presente ("Presente · por defecto"); el docente toca solo Ausente.
  Resumen vivo `#attendance-summary` ("N estudiantes · X ausente(s) · Y
  presente(s) por defecto"). Toggle "Solo ausencias". Al guardar la sesión se
  preparan también los presentes sin registro; los ya Presentes guardados no
  se reenvían. Helpers puros: `attendanceEffectiveStatus`,
  `attendanceIsException`, `attendanceSummaryText`.
  Test: `mgd/tests/ux-p0-attendance-defaults.test.js`.
- **P0-2 · Captura rápida contextual.** Tira `#quick-capture` junto a la barra
  de clase con Asistencia / Tema de hoy / Observación rápida / Cargar nota,
  según haya contexto de clase elegido; navega a la pestaña existente (fecha
  y contexto ya preseleccionados por cada vista). Helper puro
  `quickCaptureItems`. Test: `mgd/tests/ux-p0-quick-capture.test.js`.
- **P0-3 · Observaciones con chips + divulgación progresiva.** El formulario
  de observación ofrece atajos (`OBSERVATION_CHIPS`: Participa en clase, Buen
  progreso, Necesita apoyo, Entrega incompleta, Revisado) que insertan el
  código en el texto sin duplicar; título y estudiante (opcionales) quedan
  bajo "Más opciones". Test: `mgd/tests/ux-p0-observation-chips.test.js`.
- **P0-4 · Solo pendientes en notas.** Toggle `#grades-only-pending` +
  helper `gradeIsPendingStatus`; se combina con el filtro de estado existente.
  Test: `mgd/tests/ux-p0-attendance-defaults.test.js`.

Actualizados por el nuevo contrato de guardado: `ui-regression.test.js`,
`context-autopick.test.js`, `crud-recovery.test.js`.

Fuera de alcance (fase siguiente): ficha única del estudiante, reutilización
de tema/actividad anterior, alertas locales del tipo "para mirar" y tarjetas
móviles en reemplazo de tablas densas.

## Fase 3 (bis) — P1: apoyo para organizarse (2026-12-21)

- **P1-1 · Ficha única del estudiante.** Botón "Ver todo" (`data-student-profile`)
  en la fila del estudiante abre `#student-profile` con asistencia, notas y
  observaciones juntas, ordenadas por fecha descendente. Helpers puros
  `studentProfileItems` / `studentProfileSummary`.
  Test: `mgd/tests/ux-p1-student-profile.test.js`.
- **P1-2 · Reutilizar el último tema.** Al crear un tema nuevo, el formulario
  se precarga con el último tema/actividad del mismo grupo (editable) y un
  botón "Como el tema anterior". Helper puro `lastTopicForReuse`, solo local.
  Test: `mgd/tests/ux-p1-topic-reuse.test.js`.
- **P1-3 · Banda tranquila "Para mirar".** En Inicio, cálculo local: ≥3
  ausencias del mismo estudiante o nota pendiente de más de 7 días. Sin rojo
  de alarma: nivel `watch`, con texto y destino (asistencia/notas). Helper
  puro `todayBandItems`. Test: `mgd/tests/ux-p1-heat-band.test.js`.

Restricción intacta: cero red nueva, cero `setInterval` de sync; todo sobre
los datos ya cargados en el navegador.

## Fase 3 (ter) — P2: pulido visual y una sola acción primaria (2026-12-21)

- **P2-1 · Acción primaria al pulgar.** El botón primario ya existente de
  Asistencia ("Guardar asistencia") y de Notas ("Preparar notas del grupo")
  se mueve (no se duplica) a una barra sticky `.primary-action-bar` al final
  de su vista: fija abajo en pantallas chicas con `env(safe-area-inset-bottom)`,
  bloque común en escritorio. Una sola primaria por vista, sin ids duplicados.
  Test: `mgd/tests/ux-p2-primary-action.test.js`.
- **P2-2 · Tablas como tarjetas en pantallas chicas.** Clase opt-in
  `.table-cards` (estudiantes, libro de tema, asistencia): ≤760px las filas
  se apilan como tarjetas y el `<thead>` queda oculto solo visualmente
  (patrón sr-only). Solo CSS, mismo DOM.
  Test: `mgd/tests/ux-p2-table-cards.test.js`.
- **P2-3 · Una sola entrada de sincronización, calma.** La píldora superior
  `#sync-pill` deja de ser decorativa: es la misma acción que la navegación
  móvil/sidebar (click → `#sync-nav-button`). Helper puro `syncActionLabel`
  (`Sincronizar` / `Revisar y sincronizar · N` / `Revisar conflictos`) como
  única fuente de etiqueta para botón central, píldora y navegación.
  Test: `mgd/tests/ux-p2-sync-affordance.test.js`.

Restricción intacta: cero red nueva, cero `setInterval` de sync; sin tocar
`Code.gs`. La píldora conserva su estado por color/dot y contador.

## Fase 3 (cuarta) — P3: desktop sin scroll horizontal, logo y carga (2026-12-21)

Pedido de Claudio: en desktop los botones no se ven y requieren scroll
horizontal; mejor como solapas agrupadas como ya hace la barra vertical.
Además: el logo "MGD" es redundante con el texto de la tarjeta de carga, y
ese skeleton no está donde va el texto.

- **P3-1 · Solapas agrupadas en desktop.** `.sidebar-nav.desktop-tabs`:
  ≥851px los grupos del sidebar (Hoy / Clase / Estudiantes / Informes /
  Administración / cuenta) se disuelven (`display:contents`, summaries
  ocultos) y sus links se renderizan como píldoras-solapa con
  `flex-wrap:wrap` y `overflow-x:visible` — nada de scroll lateral. Los
  `.toolbar-actions` de cada vista también se envuelven. En móvil la barra
  vertical y la navegación inferior quedan intactas.
  Test: `mgd/tests/ux-p3-desktop-tabs.test.js`.
- **P3-2 · Logo sin monograma redundante.** El texto "MGD" de
  `.sidebar-mark` y `.loading-mark` se reemplaza por un glifo SVG inline
  (cuaderno/lápiz, `aria-hidden`) junto al nombre completo ya existente
  ("Módulo de gestión docente — Tu aula en un solo lugar"). La tarjeta de
  carga dice "Preparando tu aula" (sin repetir la marca).
  Test: `mgd/tests/ux-p3-logo.test.js`.
- **P3-3 · Carga alineada con lo que viene.** `#app-loading` pasa a columna:
  fila superior (glifo + título + estado) y, debajo a todo el ancho, los
  skeletons que imitan la forma de la app (fila de acciones + contenido).
  Test: `mgd/tests/ux-p3-loading-skeleton.test.js`.

Sin tocar `Code.gs`, cero red nueva. Contratos viejos ajustados sin debilitar:
`trama-workflow` (glifo en vez de monograma, nombre completo intacto) y los
slices de `navigation-*` (buscan `sidebar-nav` en vez del tag exacto).

## Fase 3 (quinta) — P4: corrección vista con navegador real (2026-12-21)

Claudio reportó que en desktop no se reflejaba nada y que la tarjeta de carga
se seguía viendo mal. La primera verificación (Lightpanda) mostraba la página
**sin estilos** (Lightpanda no aplica nuestro CSS en la captura), así que el
`status=ok` no probaba layout. Se re-verificó con **Moli** (layout real) y se
descargaron/miraron las capturas:

- El logo con glifo **sí** se veía (sidebar). El problema real: el modo de
  navegación guardado (`vertical`/`horizontal`, selector "Orientación del
  menú" en Mi perfil) manda. En **horizontal**, el sidebar se oculta y aparece
  `.mobile-primary-nav` con `overflow-x:auto` — esa es la barra que se desplaza
  de costado en desktop.
- **P4-1 · Solapas en ambas orientaciones desktop.** ≥851px y
  `body[data-mobile-nav="horizontal"]`: se muestran las solapas agrupadas
  `.desktop-tabs` del sidebar (mismas píldoras que en vertical), el strip
  `.mobile-primary-nav` envuelve (`flex-wrap`, `overflow-x:visible`) y sus
  ítems ocupan el ancho parejo. En móvil el chip-strip conserva su scroll.
  Test: `mgd/tests/ux-p4-desktop-tabs-real.test.js`.
- **P4-2 · Carga.** Verificado en CSS: las reglas `.app-loading` en columna +
  skeletons a todo ancho ya estaban al final (ganan por orden) y el
  `animation:none` de `.skeleton` está solo bajo `prefers-reduced-motion`.
  Se agregó contrato que lo fija. Test: `mgd/tests/ux-p4-loading-look.test.js`.
- Versión de caché de assets actualizada a `20261221-p3tabs` (commit
  `ef596bb`) y contratos de caché alineados sin debilitar.

Nota de método: las capturas de Lightpanda no reflejan layout (sin CSS
aplicado en la imagen); para verificar UI usar Moli y **mirar** la imagen.

## Fase 3 (sexta) — P5: el vertical vuelve como estaba (2026-12-21)

Claudio: "el menu vertical esta bien como estaba y el horizontal esta bien
como esta ahora. Ahora se rompio el vertical." Causa: las reglas de solapas
de P3/P4 quedaron atadas solo al ancho (`@media min-width:851px`) sobre
`.desktop-tabs`, que también lleva la barra vertical; en vertical los grupos
`<details>` se disolvían en píldoras.

- **P5 · Solapas solo en horizontal.** Toda regla `.desktop-tabs` queda
  gateada por orientación: `body[data-mobile-nav="horizontal"]` conserva las
  solapas agrupadas y el strip que envuelve (P4, aprobado por Claudio);
  `body[data-mobile-nav="vertical"]` restaura explícitamente el layout
  original (nav en bloque, grupos en bloque con summary visible, links
  simples de ancho completo). Clave de caché `20261221-p5vertical`.
  Test: `mgd/tests/ux-p5-vertical-restored.test.js`.

## Fase 3 (séptima) — P6: el horizontal, como el vertical (2026-12-21)

Claudio: "hagamos que asi como quedo el menu vertical sea el horizontal."
El menú horizontal (`.mobile-primary-nav`, tira plana de botones) quedó
reagrupado con la **misma estructura de grupos que el vertical**: wrappers
`.mobile-nav-group` con rótulo visible (`≡ Hoy`, `▦ Clase`,
`👥 Estudiantes`, `▤ Informes`, `Administración`) y los mismos destinos
debajo de cada rótulo, en el mismo orden (Clase: asistencia, notas, libro de
tema, observaciones, instancias). Botón de sincronizar al final, intacto.
En desktop los grupos se sientan en línea y envuelven; en móvil los grupos se
apilan a todo ancho con su rótulo. El vertical (P5) no se tocó.
Clave de caché `20261221-p6groups`.
Test: `mgd/tests/ux-p6-horizontal-like-vertical.test.js`.

## Fase 3 (octava) — P7: el horizontal, solapas de grupo arriba y opciones debajo (2026-12-21)

Claudio corrigió P6: "la idea es que tenga en horizontal 'hoy' 'clase'
'estudiantes' 'informes' 'administración' y que cuando seleccionas
aparezcan las opciones debajo como hace en el menu vertical."
P6 mostraba todo desplegado. P7 lo deja como el vertical:
- Arriba, solapas de grupo: ≡ Hoy / ▦ Clase / 👥 Estudiantes / ▤ Informes /
  Administración (`.mobile-nav-group-tab`).
- Debajo, **un solo panel** (`.mobile-nav-panel`) con las opciones del grupo
  seleccionado; los demás paneles quedan `hidden`. Al tocar una solapa se
  abre su panel; al elegir una vista, `syncHorizontalNavGroup` deja abierto
  el grupo de esa vista (como el `<details open>` del vertical:
  attendance/grades/topic/observations/assessments→Clase, students→
  Estudiantes, statistics/libreta→Informes, admin/users/trajectory/trash→
  Administración, summary→Hoy/Inicio).
- El hint "Hoy" abre Inicio. Botón de sincronizar intacto al final.
El vertical (P5) no se tocó. Clave `20261221-p7tabs`.
Tests: `ux-p7-horizontal-tabs` (nuevo) + `ux-p6-*` realineado al contrato P7.

## Fase 3 (novena) — P8: el click en las solapas horizontales no abría nada (2026-12-21)

Claudio: tras P7, "cuando hago clic en los botones no se despliega nada".
Causa: el handler delegado de `.mobile-nav-group-tab` de P7 **nunca se
insertó** (la guarda del implante no coincidía), así que las solapas no
tenían listener: el panel solo se habría abierto por sincronización JS al
cambiar de vista, nunca por click en la solapa.
Fix: helper único `syncHorizontalGroups(group)` (marca solapa activa +
`aria-expanded` y muestra solo su panel) usado por (a) el click delegado en
la solapa y (b) `syncSidebarNavigation` vía `syncHorizontalNavGroup(tab)`.
"Hoy" además navega a Inicio. Clave `20261221-p8click`.
Test: `mgd/tests/ux-p8-group-click.test.js` (red: handler ausente → green).

## Fase 3 (décima) — P9: QA en teléfono (390x844, Moli) y el popover abierto (2026-12-21)

Pedido de Claudio: QA con Moli en dimensiones de teléfono, mirar cómo queda
y arreglar en base a eso. Hallazgo: el popover "Mi perfil" tapaba todo el
menú con el menú cerrado. Causa: `.account-popover` no tenía ninguna regla
de ocultamiento — dependía del UA de `<details>` — y en el motor gobernado
se renderizaba abierto (clicks de cierre sin efecto sobre la captura).
Fix: `.account-menu:not([open]) .account-popover{display:none}` (misma
técnica que `.class-context-picker`). Clave `20261221-p9popover`.
Test: `mgd/tests/ux-p9-phone-popover.test.js`.

## Fase 3 (undécima) — P10: teléfono, sin ítem flotante ni fila huérfana (2026-12-21)

Con P9 aplicado, las capturas Moli 390x844 ya mostraban el menú limpio
(solapas Hoy/Clase/Estudiantes/Informes/Administración + panel del grupo),
pero con dos defectos visibles: (1) el último ítem de cada panel
("Instancias y pesos", "Papelera") quedaba empujado a la derecha por la
regla vieja `.mobile-nav-item:last-child{margin-left:auto}` (era para
Sincronizar en la tira plana pre-P7); (2) "Sincronizar" ocupaba una fila
huérfana a la derecha.
Fix, solo `@media(max-width:850px)`: solapas en una sola fila deslizable
(sin wrap, sin scrollbar visible); panel en flujo (`flex:1 1 auto`) sin el
empuje del `:last-child`; Sincronizar al final de la misma fila de flujo.
Desktop horizontal y vertical (P5) intactos. Clave `20261221-p10phone`.
Test: `mgd/tests/ux-p10-phone-nav.test.js`.

## Fase 3 (duodécima) — P11: teléfono, Sincronizar en la fila del panel (2026-12-21)

Segunda pasada del QA en teléfono (Moli 390x844) tras P10: el ítem flotante
desapareció, pero "Sincronizar" seguía en su propia fila a la derecha porque
el panel con `flex:1 1 auto` ocupaba la fila entera, y las solapas partían
en dos filas (3+2) porque el `nowrap` de P10 no ganaba contra la cascada.
Fix (solo ≤850px): panel a ancho natural (`flex:0 1 auto`) para que
Sincronizar comparta su fila (pegado a la derecha); solapas que encogen
(`flex:1 1 0`, `min-width:0`, ellipsis) para entrar las cinco en una fila.
Clave `20261221-p11row`. Test: `mgd/tests/ux-p11-phone-row.test.js`
(`ux-p10-*` realineado a este contrato).

## Fase 3 (decimotercera) — P12: teléfono, solapas completas y un solo Sincronizar (2026-12-21)

Tercera pasada del QA en teléfono: P11 salió mal — las solapas quedaban
recortadas con ellipsis ("Estuc", "Admini") y Sincronizar seguía en su
propia fila (el panel nace en fila propia en el flujo flex del nav).
Decisión de diseño: (a) las solapas quedan en **una sola fila deslizable**
(`nowrap` + `overflow-x:auto`, etiquetas completas, sin ellipsis) — el
panel de opciones se ve entero debajo, así que navegar la solapa con un
deslize es aceptable en teléfono; (b) en móvil se **oculta el botón
Sincronizar de la barra** (duplicaba el grande del panel de sync, que en
Inicio ya está visible junto a los filtros; en el resto de las vistas no
hay cambios staged que enviar sin pasar antes por ese panel). Se revierte
el shrink/ellipsis de P11 (`text-overflow:clip`, `flex:0 0 auto`).
Solo ≤850px; desktop y vertical intactos. Clave `20261221-p12tabs`.
Test: `mgd/tests/ux-p12-phone-tabs.test.js` (`ux-p11-*` realineado).

## Fase 3 (decimocuarta) — P13: teléfono, dos filas parejas de solapas (2026-12-21)

Cuarta pasada del QA en teléfono (Moli 390x844): P12 (fila deslizable) se
veía igual que antes — 3+2 — porque el `nowrap` tampoco ganaba en el motor.
Físicamente, las cinco etiquetas completas (Hoy/Clase/Estudiantes/
Informes/Administración) no entran en una sola fila a 390px sin recorte.
Decisión final: **dos filas parejas y legibles** (`flex:1 1 30%`, 3+2 con
ancho compartido, texto centrado), sin ellipsis y sin scroll horizontal.
Se mantiene de P12 ocultar el Sincronizar duplicado de la barra en móvil.
Solo ≤850px; desktop y vertical intactos. Clave `20261221-p13tabs`.
Test: `mgd/tests/ux-p13-phone-tabs.test.js` (`ux-p11-*`/`ux-p12-*`
realineados a este contrato).

## Fase 3 (decimoquinta) — P14: teléfono <=480px, la solapa Estudiantes entra (2026-12-21)

Quinta pasada del QA en teléfono (390x844): con las filas 3+2 de P13, la
solapa "Estudiantes" desbordaba el borde derecho. Ajuste fino solo
`@media(max-width:480px)`: fuente `.72rem` y padding lateral `8px` en las
solapas, para que la etiqueta completa entre en su píldora. Sin ellipsis.
Clave `20261221-p14fit`. Test: `mgd/tests/ux-p14-phone-fit.test.js`.

## Fase 3 (decimosexta) — P15: teléfono <=480px, solapas sin ícono (2026-12-21)

Sexta pasada del QA en teléfono: P14 no alcanzó — "Estudiantes" seguía
tocando el borde a 390px. En `<=480px`: fuente `.68rem`, padding lateral
`6px` y **sin ícono** en las solapas (la etiqueta completa manda). Sin
ellipsis. Clave `20261221-p15fit`. Test: `mgd/tests/ux-p15-phone-fit2.test.js`.

## Fase 3 (decimosexta) — P16: flujo docente reticente, notas sin muro (2026-12-21)

Eval como docente 55 reticente (WhatsApp/Instagram): aprueba asistencia por
excepción, Hoy con pendientes sin agobio, chips de observación y Guardar≠Enviar.
Frena: la sesión de notas (instancia+fecha+Presente vinculado) con lenguaje de
sistema ("Sesion valida", "Sincronizar", "IndexedDB"), tablas que desbordan a
390px y el contexto inicial intimidante.

P16: helpers humanos `gradeSessionHintText`/`gradeNextStepText` ("Todavia no
hay horario para esa fecha", "Ir a asistencia…", "Guardado en tu telefono"),
`openGradesPending()` (Hoy/Para mirar caen en Notas con Solo pendientes
prendido), sincronizar pasa a "Enviando… / Enviar a la planilla" y
"Revisar y enviar · N", tarjetas en observaciones/notas, blancos ≥44px en
puntero grueso. Cero red/timers nuevos (cuota intacta). Clave
`20261221-p16teacher`. Test: `mgd/tests/ux-p16-teacher-flow.test.js`.
Feedback completo: `scratch/teacher-eval/feedback-docente-55.md` (sandbox).

## Fase 3 (decimosexta) — P17: ¿Qué clase tenés hoy? + hoja completa (2026-12-21)

Sigue el feedback docente 55 (P16 dejó notas sin muro y lenguaje humano).
P1 entrada: tarjetas grandes "¿Qué clase tenés hoy?" (`todayClassCards` pura +
`applyClassContext`, un solo camino de contexto que reutiliza
`rememberContext`/`render`); la captura rápida pasa a botones grandes y deja
de esconderse sin contexto completo. P2 formularios: `#record-dialog` a
pantalla completa <=850px con estado inline "Guardado en tu teléfono" siempre
visible (`updateRecordDraftStatus`), sin perder lo escrito al tocar afuera.
Confirmación permanente tras guardar (`markViewSaved` + notas "✓ … guardada en
tu teléfono (falta enviar)"). Revisión de envío con lenguaje humano
("Revisá antes de enviar" / "Enviar seleccionados"). Cero red/timers nuevos.
Clave `20261221-p17today`. Test: `mgd/tests/ux-p17-today-class.test.js`.

## P18: accesibilidad dedo grande / presbicia (2026-12-21)

Último punto del feedback docente 55 (P3): en puntero grueso los campos van a
>=16px (sin zoom de iOS), los chips de observación a >=52px y los botones
"Editar"/quietos a >=48px; foco visible 3px (`:focus-visible`) y
`prefers-reduced-motion` apaga la micro-animación de presión. Preferencia de
tamaño de texto local (`#text-scale`: Normal/Grande/Muy grande →
`mgd-text-scale:<user>`, solo `localStorage`, cero red). Clave
`20261221-p18big`. Test: `mgd/tests/ux-p18-a11y-big.test.js`.

## P19: ajuste final de la revisión completa (2026-12-21)

Recorrido gobernado 390px (admin, datos demo2) mirando Hoy/Asistencia/Tema/
Observaciones/Notas. Ajustes: el resumen de asistencia ya no muestra ceros con
roster vacío ("Todavía no hay estudiantes en esta clase"), espaciador tras las
barras primarias para que nada quede tapado, texto largo que envuelve dentro
de las tarjetas móviles, buscador único simple en móvil, eyebrows de tarea
(ASISTENCIA / TEMA DE HOY / OBSERVACIONES / NOTAS) y "Exportar libro de tema"
fuera de la pantalla de clase en el teléfono. Clave `20261221-p19final`.
Test: `mgd/tests/ux-p19-final-adjust.test.js`. Informe:
`scratch/rev/revision-completa-20261221.md` (sandbox).

## P21: coercion de studentId (2026-12-22)

Causa del roster vacio para el rol docente en Notas: Sheets coerciona a NUMBER los entityIds solo-digitos (el studentId es el DNI), y el cruce estricto membership.studentId (string en JSON) vs student.id (NUMBER desde la celda) dejaba el roster en cero; en el backend ademas `scopedMembership_` no devolvia los `student` al docente (203 registros vs 241 de admin). Fix: comparaciones con `String(...)` en `roster()` y `recordWithinScopes` (front) y en `scopedMembership_` (backend `Code.gs` -- requiere redespliegue del Apps Script por Claudio). Clave `20261222-p21coerce`. Test: `mgd/tests/ux-p21-id-coercion.test.js`.

## P22: coercion en sessionRoster (asistencia) (2026-12-23)

Mismo patron que P21 en la pantalla de asistencia: `sessionRoster()` cruzaba `membership.studentId` (string) contra `student.id` (NUMBER desde Sheets) con `ids.has(x.id)`, dejando el roster de la sesion en cero para el docente (el resumen mostraba ceros y «No hay estudiantes asignados a esta sesion»). Fix: `String(...)` en el Set y en el join de cohorte de `sessionRoster`. Clave `20261222-p22session`. Test: `mgd/tests/ux-p22-session-roster.test.js`. Sin cambios de backend.

## P23: coercion en helpers de asistencia de la nota (2026-12-23)

Mismo patron que P21/P22 en `presentAttendances`, `findAttendance`, `validGradeAttendance`, `eligibleGradeAttendances` y `attendanceForDate`: comparaban `studentId` NUMBER (Sheets) contra string, dejando «Sin asistencia presente» en todas las filas de Notas aunque el seed si cargo presentes. Fix: `String(...)` en esas comparaciones. Clave `20261222-p23gradeatt`. Test: `mgd/tests/ux-p23-grade-attendance.test.js`. Solo front.

## P24: auditoria de coercion studentId (front + backend) (2026-12-23)

Barrido completo: ya no queda ningun join estricto `.data.studentId===` sin `String()` en `app.js`, `summary.js`, `trajectory.js` ni `Code.gs` (memberships, resumen, ficha de estudiante, gradebook, trayectorias, duplicados de asistencia y `attendanceHasMembership_`). Test guard: `mgd/tests/ux-p24-coerce-audit.test.js`. Clave `20261222-p24coerce`. Backend incluido: requiere redespliegue del Apps Script.

## P25: handler Marcar ausente (clase y disabled) (2026-12-23)

Bug en el listener de `[data-mark-absent]`: `row.dataset.draft||row.dataset.status==='absent'` asignaba el string del draft como clase y `b.disabled=Boolean(row.dataset.draft)||...` con draft vacio tras el toggle dejaba el boton en estado incoherente (el click repetido revertia el draft antes de la captura). Fix: clase desde `(draft||status)==='absent'` y disabled solo con draft/status absent. Test: `mgd/tests/ux-p25-attendance-mark.test.js`. Clave `20261222-p25attmark`. Solo front.

## P26: Sets de studentIds con String() (2026-12-23)

Cierre del hueco de P24: los `Set.has()`/`new Set(studentId)` de summary.js/app.js no coercionaban (Sheets NUMBER vs string). Fix `String(...)` en construccion y consulta (filterRecords, statisticsBySubject, resumen por materia, renderStudents). Test: `mgd/tests/ux-p26-set-coerce.test.js`. Clave `20261223-p26sethas`. Solo front.

## P27: banda Hoy con ids numericos (2026-12-23)

`todayBandItems` agrupaba ausencias por `byStudent[studentId]` (clave de objeto: se stringifica sola, sin riesgo) pero la etiqueta buscaba `students[id]` con el id crudo (NUMBER desde Sheets) contra un mapa armado con `s.id` string -> caia al fallback numerico sin nombre. Fix: `String(...)` al agrupar/buscar/etiquetar en ausencias y notas pendientes. Test: `mgd/tests/ux-p27-today-band-coerce.test.js` (caso numerico real). Solo front.

## P28: studentName() con studentId numerico (2026-12-23)

`studentName(id)` buscaba `x.id===id` estricto; con `studentId` NUMBER desde Sheets devolvia '—' en el resumen de Hoy (observaciones y actividad reciente). Fix: `String(x.id)===String(id)`. Test: `mgd/tests/ux-p28-student-name.test.js` (caso numerico real 41000009). Solo front.

## P29: getOne(student) con id numerico (2026-12-23)

`getOne(type,id)` buscaba `r.id===id` estricto para todos los tipos. Para `student`, un id NUMBER (desde un `studentId` de Sheets) no matcheaba el `student.id` string y la ficha/libreta/buscador no abrían (`openStudentProfile`/`jumpToStudent`/`openStudentGradebook`/`openStudentRecords` retornaban en silencio). Fix acotado a `type==='student'`: `String(r.id)===String(id)`; el resto de tipos sigue estricto. Test: `mgd/tests/ux-p29-getone-student.test.js`. Solo front.
