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
