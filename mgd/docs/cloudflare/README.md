# Migracion a Cloudflare (plan)

> Diseno de migracion completa MGD: Apps Script/Sheets -> Worker + D1. Solo plan, no implementado.

- [`PLAN-MIGRACION.md`](PLAN-MIGRACION.md) — plan de migracion (arquitectura destino, equivalencias, fases, costos/riesgos y criterio go/no-go).
- Escudo anti-bot (camino 1, Worker sin DB delante del `/exec`): diferido el 2026-12-25; nunca se deployo y el codigo fue retirado.
- MGD queda como prototipo funcional (Apps Script + Pages) hasta decision explicita de produccion.
