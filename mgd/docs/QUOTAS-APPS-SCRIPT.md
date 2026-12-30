# Cuotas reales de Apps Script para MGD (cuenta Workspace educativa)

Registrado el 2026-12-30 a pedido de Claudio. La cuenta dueña del Apps Script
de MGD es **Google Workspace educativa** (no una cuenta de consumidor
`gmail.com`). Fuente: documentación oficial de cuotas de Apps Script
(`https://developers.google.com/apps-script/guides/services/quotas`), columnas
«Google Workspace accounts». Las cuotas son por usuario (la cuenta dueña),
se reinician 24 h después del primer uso y Google puede cambiarlas sin aviso.

| Feature | Consumidor | **Workspace (cuenta de MGD)** | Uso en MGD |
|---|---|---|---|
| Runtime por ejecución | 6 min | **6 min** (igual) | Techo de tiempo por llamada; cada llamada recorre `Registros` |
| Ejecuciones simultáneas por usuario | 30 | **30 (igual)** | **Primer muro real**: 30 ejecuciones solapadas en cualquier instante, contando lecturas y escrituras; la 31ª es rechazada por Google |
| Ejecuciones simultáneas por script | 1.000 | 1.000 | No aplica en la práctica (manda el de 30 por usuario) |
| URL Fetch por día | 20.000 | **100.000** | Margen real de Workspace; MGD apenas usa fetch saliente |
| Total de tiempo de ejecución por día | 6 h | **24 h** | Margen real de Workspace para ejecuciones disparadas por eventos |
| Disparadores (triggers) por cuenta | 20 | **20** (sin cambio por categoría) | MGD no usa triggers |

## Qué significa para MGD

- La ventaja de Workspace en esta app es **margen diario** (fetch y tiempo
  total), **no** concurrencia ni tiempo por ejecución: esos dos límites son
  idénticos en consumidor y en Workspace. El cuello de escala sigue siendo
  **30 ejecuciones simultáneas por usuario** de la cuenta dueña.
- «Simultáneo» = mientras la ejecución está en curso, no en el mismo
  milisegundo. Con ejecuciones de 2 s caben ~15 inicios/s; si cada llamada
  tarda 20 s, ~1,5/s (~90/min). Cada login dispara además la lista inicial,
  así que 1 docente ≈ 2 ejecuciones casi juntas.
- Las escrituras además se serializan entre sí con `LockService`
  (`tryLock` de 5 s en `Code.gs`): si otra escritura tarda más, la llamada
  responde `BUSY_RETRY` y el frente reintenta solo con backoff (ver
  `mgd/app.js`, `apiRequest`). Las lecturas no toman el lock, pero sí
  consumen slot de las 30 simultáneas.
- Capacidad de datos: la planilla permite 10 millones de celdas; con las
  8 columnas de `Registros` son ~1,25 M de registros teóricos. En la práctica
  manda antes el runtime de 6 min por ejecución.

## Procedencia

- Valores verificados contra la página oficial el 2026-12-30 (tabla de
  «Current quotas» y «Current limitations», columna Workspace).
- La cuenta es Workspace **educativa**: la página no distingue subcategorías
  de Workspace; se aplican los valores de la columna Workspace. Si Google
  Education cambiara límites específicos, prevalece lo que muestre el
  panel de cuotas de la cuenta.
