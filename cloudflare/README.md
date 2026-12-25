# cloudflare/

Documentación de la relación de MGD con Cloudflare.

- [`PLAN-MIGRACION.md`](PLAN-MIGRACION.md) — plan de migración completa
  Apps Script/Sheets → Worker + D1 (solo diseño, no implementado).
- [`../proxy-antibot/`](../proxy-antibot/) — el camino 1 activo: escudo
  anti-bot (Worker sin DB) delante del `/exec` actual. Código + tests.
