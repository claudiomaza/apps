# Apps

Repositorio público que reúne las aplicaciones internas y los prototipos web de Claudio Maza. **GitHub es la fuente de verdad** del código, los specs, las decisiones y la documentación; las planillas vinculadas funcionan como bases de datos operativas y nunca reemplazan esta documentación.

Todos los proyectos comparten una misma filosofía de arquitectura: funcionar primero en el navegador, guardar el estado localmente y usar la red solo cuando es necesario.

## Idea general

Cada carpeta de la raíz es una aplicación independiente. Todas se publican desde la rama `main` vía GitHub Pages y se enlazan desde la landing pública del repositorio; su detalle de funcionamiento, despliegue y limitaciones vive en el `README.md` de cada proyecto.

No hay una única app “principal”: el repo organiza varias herramientas que comparten contratos comunes y patrones de despliegue.

## Principios comunes

- **Local-first.** La interfaz corre en el navegador y persiste estado en `localStorage`/IndexedDB/DOM. El trabajo en segundo plano es local por defecto.
- **Cero red por timer.** Nada de polling ni sincronización automática periódica: consume cuota de Apps Script y de los servicios externos. La red se usa al abrir la app o por acción explícita del usuario (por ejemplo, guardar o cerrar sesión).
- **GitHub Pages publica el frontend.** Los cambios web van a `main` y se publican solos; no hace falta redesplegar nada para verlos en vivo.
- **Apps Script se despliega siempre a mano.** Cuando un proyecto necesita backend, el código queda versionado en el repo, pero lo pega y redespliega Claudio en su proyecto de Apps Script. El agente nunca despliega un backend por su cuenta.
- **Datos sensibles fuera del repo.** Al ser un repositorio (y un sitio) público, nunca se incluyen claves, contraseñas, tokens, datos personales ni identificadores operativos privados. La autenticación y la autorización se validan siempre del lado del backend.
- **Cache-busting con `?v=`.** Cada app versiona sus assets para que los navegadores no queden con código viejo tras un despliegue.

## Documentación por app

La documentación propia de cada app vive en  (planes, diagnósticos, migraciones). La raíz  es solo para documentación común a todas las apps.
- MGD:  (incluye  y )
- Registro Único: 
- Chat:  y el snippet embebible en 

## Documentación común

- [`SPEC-PERFORMANCE.md`](./SPEC-PERFORMANCE.md): contratos comunes y reglas para futuras apps.
- [`SETUP.md`](./SETUP.md): mapa operativo del repositorio, las planillas vinculadas y los despliegues separados.

## Acceso

La landing pública enlaza a cada aplicación publicada. Las rutas concretas de cada proyecto (y si requiere una cuenta habilitada) se indican en su propia carpeta.
