# Apps Script — API de datos (manual, modelo MGD)

`Code.gs` expone la tabla como API JSON de solo lectura. **No está desplegado**:
lo pegás y redesplegás vos (Claudio), como en MGD. El agente no despliega nada.
Sin vectores, sin GitHub Actions y sin write-back: el script solo convierte
la tabla en JSON.

## Contrato

- `GET` (sin parámetros, o `?hoja=Base`) → una sola carga:
  `{ version, updated, source, documents: [ {id, pregunta, respuesta, tema, intenciones, palabras_clave, ...} ] }`
- Encabezados normalizados (minúsculas, espacios → `_`). Columnas que empiezan
  con `_` son de control y **no** salen en la API. Filas sin `pregunta` se descartan;
  sin `id` se genera `fila-<n>`.
- `?mode=search&q=...` → respaldo opcional `{results:[...]}` con caché por consulta.
  El arranque **no** lo usa: el chat carga la base 1 vez y busca en local.

## Botón en la hoja

Menú `Chat KB → Inicializar columnas`: crea la hoja `Base` si falta y asegura
las columnas `id, pregunta, respuesta, tema, intenciones, palabras_clave`.
Completás la tabla y listo: no hay paso de cálculo.

## Deploy (manual)

1. Pegar `Code.gs` en el proyecto Apps Script vinculado a la planilla
   (o completar `SHEET_ID`).
2. Desplegar como Web App: **Ejecutar como: Yo** · **Acceso: Cualquiera**.
3. Pegar la URL `.../exec` en `CONFIG.apiUrl` de `app.js` y subir `?v=`.

Mientras `apiUrl` esté vacía, el frontend usa el `knowledge-base.json` local
de respaldo (mismo contrato). Cero red por timer en ambos casos.
