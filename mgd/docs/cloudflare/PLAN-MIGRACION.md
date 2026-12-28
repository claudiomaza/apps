# Plan de migración MGD: Apps Script/Sheets → Cloudflare (Worker + D1)

> Estado: **solo plan**. No implementado. El escudo proxy (Worker sin DB delante del `/exec`) fue
> implementado en repo, no deployado, y **retirado el 2026-12-25** por
> decisión de Claudio: queda diferido.
> Este documento deja el diseño de la migración
> completa listo para decidir con costos reales a la vista. Migración diferida por decisión de Claudio (2026-12-25).

## 1. Por qué migrar (y por qué no apurarse)

Apps Script tiene tres límites estructurales para MGD:

1. **Cuota por invocación del dueño del script.** Cada POST al `/exec`
   cuenta 1 contra la cuota diaria de la cuenta dueña, sin importar cuánto
   trabajo haga adentro. Un bot puede agotar las invocaciones y tumbar la
   app para todos los docentes hasta el reset (24 h).
2. **Sin corte en el borde.** No hay forma de rate-limitar por IP antes de
   la ejecución: el `doPost` *es* la invocación.
3. **Latencia y concurrencia.** Lecturas de Sheets vía API + locks globales
   (`LockService`) serializan escrituras y encarecen cada sync.

Cloudflare resuelve 1 y 2 con reglas de borde (WAF / rate-limiting por IP
antes del Worker) y 3 con D1 (SQLite serverless, ms de latencia, queries
indexadas). El costo: **Sheets deja de ser la interfaz de administración**.

## 2. Arquitectura destino

```
Navegador (GitHub Pages, mgd/)
  │  POST JSON {action, sessionToken, ...}
  ▼
Cloudflare Worker (mismo contrato JSON que hoy devuelve doPost)
  ├─ auth: usuarios en D1, contraseñas con hash (PBKDF2/argon2 vía WebCrypto)
  ├─ sesiones: token firmado (HMAC) igual que hoy, secreto en env
  ├─ datos: D1 (Registros normalizados, misma forma {recordId,type,id,dataJson})
  backup/export: job programado Worker → Sheets (read-only) o R2 CSV
```

- **Contrato intacto:** el front no cambia (mismas actions, mismos códigos
  de error, misma forma de records). El cambio es dónde vive el `doPost`.
- **Worker como único proceso:** `fetch(request, env)` despacha por
  `action`, replica `requireSession_`, `listRecords_`, `saveBatch_` (con
  mismas validaciones: scopes, versiones optimistas, locks → transacciones D1
  en vez de `LockService`).
- **D1:** una base `mgd` (SQLite). Schema:
  - `users(username PK, pass_hash, salt, role, scopes_json, mail, name, teacher_id)`
  - `records(record_id PK, type, entity_id, data_json, version, status, updated_at, created_at)` — espejo directo de la hoja `Registros` (mismos headers).
  - `availability(...)` si se conserva la función.
  - Índices por `(type, status)` y `(entity_id)`.
- **Secrets:** `SESSION_SIGNING_KEY` como secret del Worker (nunca en repo).
- **Admin:** el panel que hoy dan Sheets hay que construirlo dentro de la
  app (la UI admin de MGD ya existe para docentes; falta CRUD de usuarios
  completo + vista de registros cruda para soporte). Es el ítem más caro
  del proyecto — ver §5.

## 3. Equivalencias (qué reemplaza a qué)

| Hoy (Apps Script) | Cloudflare | Nota |
|---|---|---|
| `doGet`/`doPost` | Worker `fetch` | Mismo JSON, mismo contrato |
| Sheets `Registros` | D1 `records` | Migración 1:1 por filas/headers |
| Sheets `Usuarios` | D1 `users` | Passwords pasan a hash (migración one-way) |
| `CacheService` | Cache API / KV (contadores) | Rate-limit va en Durable Objects del proxy |
| `PropertiesService` | Secrets / vars del Worker | `SESSION_SIGNING_KEY` como secret |
| `LockService` | Transacciones D1 (`batch`) | Adiós serialización global |
| `setupDatabase_` / menú Sheets | Migraciones SQL versionadas (`wrangler d1`) | Git-based |
| Editar datos a mano en Sheets | **Panel admin en la app** (a construir) | El costo oculto real |
| GitHub Pages (front) | Pages o Worker Assets | Sin cambios funcionales |

## 4. Fases propuestas

1. **Escudo (camino 1, diferido):** Worker sin DB delante del `/exec`.
   Cero migración de datos. Mitiga inundación y fuerza bruta por IP.
   Implementado y retirado sin deployar el 2026-12-25; retomar solo con decisión explícita.
2. **Paridad de lectura:** Worker nuevo en staging que responde
   `listRecords`/`auth` leyendo de una réplica D1 migrada desde Sheets
   (export CSV → import). El front apunta en staging; se compara salida
   contra el `/exec` real registro por registro.
3. **Escrituras:** portar `saveBatch_` y resto de acciones mutantes a D1 con
   la suite de tests de MGD como red (los tests actuales ya ejercitan el
   contrato; se agregan tests de contrato Worker==AppsScript).
4. **Cutover:** front → Worker; Sheets queda como **export de respaldo**
   (lectura desde D1 programada, nunca escritura humana). Rollback = volver
   `API_URL` al `/exec` (los datos en Sheets quedan sincronizados hasta el
   cutover; después del cutover el rollback exige re-export previo).
5. **Admin mínimo:** alta/edición de usuarios y vista de registros dentro de
   la app admin existente. Sin esto, el sistema es operable solo por SQL.

## 5. Costos y riesgos (decisión informada)

- **Costo fijo:** $0 en plan free alcanza para el volumen de una escuela
  (Worker requests 100k/día free; D1 5M filas leídas/día en free). El
  costo verdadero es de desarrollo, no de hosting.
- **Lo que se pierde:** editar `Usuarios` y `Registros` a mano en Sheets
  el domingo a la noche. Si ese flujo es semanal, la migración se paga
  rápido; si es diario, el panel admin (§4.5) es bloqueante.
- **Passwords:** al migrar hay que hashear en el primer login (hash-on-login)
  o forzar reset. Nunca migrar texto plano a D1.
- **Concurrencia:** D1 serializa escrituras por base; a esta escala
  (decenas de docentes) es irrelevante, pero es un cambio de modelo vs.
  `LockService` a tener en cuenta en `saveBatch_`.
- **Dependencia nueva:** cuenta de Cloudflare + wrangler. Ya hay precedente:
  el staging de Meta Messaging Gateway (Worker + D1) deployado y verificado
  el 2026-12-25 con el mismo mecanismo (API multipart, sin login interactivo).

## 6. Criterio de go/no-go

Migrar cuando ocurra cualquiera de estas dos cosas:
- La cuota de invocaciones molesta en uso normal (no por ataque), o
- El panel admin deja de ser “editar la planilla” porque el uso creció.

Hasta entonces: Sheets como está, sin proxy ni lockout.
