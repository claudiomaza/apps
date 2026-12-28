# Widget flotante del chat — pegar en cualquier web

Un botón flotante (abajo a la derecha) que abre el **Asistente Virtual** en un
panel tipo celular, sin salir de tu web. En desktop el panel es una ventanita
de ~420 × 640 px; en el teléfono ocupacasi toda la pantalla.

El chat propiamente dicho vive en `../chat-keyword-semantic/` y se publica en
GitHub Pages: el widget **no lo copia**, lo incrusta en un `<iframe>`. Por eso
corregir el chat actualiza solo todos los sitios donde el widget esté pegado.

## Instalación (una sola vez por web)

1. Abrí [`snippet.html`](snippet.html) y copiá **todo** el contenido.
2. Pegalo en tu web **una sola vez**, justo **antes de `</body>`**:
   - **HTML propio:** en el archivo de la página, antes del cierre del `body`.
   - **WordPress:** *Apariencia → Personalizar / Editor de temas → Pie de página*, o un bloque HTML personalizado pegado al final del contenido. (Si usás un plugin de “insertar código”, va en la zona de footer.)
   - **Blogger / Wix / similares:** buscá la opción de HTML personalizado en el pie de página.
3. Guardá/publicá. Listo: el botón `💬 Consultas` aparece flotando.

No hace falta subir ningún archivo a tu servidor: el snippet es autosuficiente
(estilos + botón + panel + script en un solo bloque).

## Cómo funciona

- **Lazy load:** el panel arranca oculto y el iframe **sin `src`**. El chat se
  descarga recién en el primer clic, así tu web no se frena ni hace la llamada
  a la planilla hasta que alguien lo abre.
- **Cerrar/abrir:** cada clic en el botón alterna el panel. La conversación se
  conserva mientras la página no se recargue (el iframe no se destruye).
- **Móvil:** debajo de 560 px el panel toma casi toda la pantalla (márgenes de
  8 px), para que el teclado no lo tape.
- **Accesibilidad:** el botón es un `<button>` real con `aria-expanded` y el
  panel tiene `role="dialog"`.

## Personalizar el botón: ícono y texto

Todo se cambia **en el HTML del botón**, en `snippet.html`:

```html
<button id="asistente-fab" type="button" aria-label="Abrir asistente virtual" aria-expanded="false">
  <span class="fab-icono" aria-hidden="true">💬</span><span class="fab-texto">Consultas</span>
</button>
```

- **Cambiar el ícono:** reemplazá el emoji dentro de `<span class="fab-icono">…</span>`
  por otro: `❓`, `🎓`, `📚`, `🤖`, `✉️`… (cualquier emoji unicode funciona).
- **Cambiar el texto:** reemplazá `Consultas` dentro de `<span class="fab-texto">…</span>`
  por `Ayuda`, `Preguntas frecuentes`, `Escribinos`…
- **Solo ícono (sin texto):** borrá el `<span class="fab-texto">Consultas</span>`
  y, si querés, achicá el botón: en `#asistente-fab` cambiá `padding:14px 20px`
  por `padding:14px` y `border-radius:999px` por `50%`.
- **Texto más descriptivo:** cambialo también en `aria-label` (lo que leen los
  lectores de pantalla), ej. `aria-label="Abrir asistente de consultas"`.

## Colores y tamaño

En el bloque `<style>` del snippet:

| Qué querés cambiar | Dónde |
|---|---|
| Color del botón | `#asistente-fab { background:#1a73e8; … }` |
| Color del texto del botón | `#asistente-fab { color:#fff; … }` |
| Tamaño del panel (desktop) | `#asistente-panel { width:min(420px, …); height:min(640px, …); }` |
| Esquina (izquierda en vez de derecha) | Cambiá `right:20px` por `left:20px` en `#asistente-fab` y `#asistente-panel`, y `transform-origin:bottom right` por `bottom left` |
| Cuándo pasa a pantalla casi completa | `@media (max-width:560px)` |

## Actualizar la versión del chat

El iframe apunta a `…/chat-keyword-semantic/?v=45`. Cada vez que se publique
una versión nueva del chat (suba el `?v=`), hay que **actualizar ese número en
el snippet pegado en cada web** (una línea: `frame.src = '…?v=NN';`). Mientras
tanto, los sitios siguen mostrando la versión anterior en caché del navegador.

## Notas y límites

- **Mismo origen no hace falta:** Pages permite ser embebido (no manda
  `X-Frame-Options` ni CSP `frame-ancestors`), por eso el iframe funciona desde
  cualquier dominio.
- **Sin comunicación con tu web:** por defecto el chat no sabe desde dónde lo
  abrieron ni tu web sabe cuándo respondió. Abrirlo “ya con una pregunta
  escrita” requeriría `postMessage` (mejora posterior, no incluida).
- **Copiar mensajes:** el iframe lleva `allow="clipboard-write"` para que el
  botón “Copiar” del menú ⋮ funcione dentro del panel.
- Si tu web tiene un CSP estricto, puede bloquear iframes externos: en ese caso
  hay que permitir `https://claudiomaza.github.io` en `frame-src`. En WordPress
  y sitios comunes no suele ser un problema.
