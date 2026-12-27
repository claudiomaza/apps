# Apps Script — API de datos (manual, modelo MGD) · un solo chat

`Code.gs` expone la(s) tabla(s) como API JSON de solo lectura. **No está
desplegado**: lo pegás y redesplegás vos (Claudio), como en MGD. El agente no
despliega nada. Sin vectores, sin GitHub Actions: el script solo convierte
las tablas en JSON.

## Una hoja o varias (por tema)

Arriba del script, `HOJAS_PERMITIDAS` decide:

- `['Base']` → una sola hoja, una sola temática.
- `['Inscripcion', 'Aulas Virtuales', ...]` → una hoja por tema. El GET sin
  parámetros devuelve **todas juntas** en una sola llamada
  (`documents[]` con `_hoja` = hoja de origen), y `?hoja=Inscripcion` filtra
  a una sola. Si una hoja no tiene columna `tema`, el nombre de la hoja se
  usa como tema.

## Contrato

- `GET` → `{ version:2, updated, source, hojas:[...], documents:[{id, pregunta, respuesta, tema, intenciones, palabras_clave, _hoja, ...}] }`
- Encabezados normalizados (minúsculas, espacios → `_`). Columnas `_...` de
  control no salen (salvo la técnica `_hoja`). Sin `pregunta` se descarta;
  sin `id` se genera `<hoja>-<n>`.
- `?mode=search&q=...` → respaldo opcional `{results:[...]}` sobre todas las
  hojas. El arranque **no** lo usa: el chat carga 1 vez y busca en local.

## Botón en la hoja

Menú `Chat KB → Inicializar columnas`: crea/asegura la estructura en **cada**
hoja de `HOJAS_PERMITIDAS`. Completás cada tabla y listo.

## Deploy (manual)

1. Pegar `Code.gs` en el proyecto Apps Script vinculado a la planilla.
2. Ajustar `HOJAS_PERMITIDAS` a tus hojas (una o varias por tema).
3. Desplegar como Web App: **Ejecutar como: Yo** · **Acceso: Cualquiera**.
4. Pegar la URL `.../exec` en `CONFIG.apiUrl` de `app.js` y subir `?v=`.

Mientras `apiUrl` esté vacía, el frontend usa el `knowledge-base.json` local
de respaldo (mismo contrato). Cero red por timer en ambos casos.
