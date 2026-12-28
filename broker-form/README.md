# Broker Form — formulario seguro de carga

Ruta de GitHub Pages: `/apps/broker-form/`. Esta carpeta es autónoma y no depende de rutas `/broker/`. El formulario usa un contexto opaco generado por el Broker y cifra el código y los campos en el navegador.

`KEY_ID` y `PUBLIC_KEY_SPKI` permanecen vacíos deliberadamente; sin el pin público revisado correspondiente a la clave privada protegida en VM1, el formulario falla cerrado. El código `cjm` no se fija en la página: los enlaces válidos usan códigos aleatorios de un solo uso, con alcance, expiración y límite de intentos.

Verificación local: `node --test contract.test.js`. La interoperabilidad sintética se prueba desde Broker-Go. No implica publicación, provisioning de clave, túnel activo, carga real ni QA visual externo.

## Ruta requerida para Quick Intake de Broker-Go

La página debe ser accesible por HTTPS exactamente bajo la ruta **`/apps/broker-form/`**; por ejemplo, `https://claudiomaza.github.io/apps/broker-form/`. El dashboard del Broker admite una URL HTTPS terminada en `/apps/broker-form/`, y los enlaces que Telegram genera conservan esa ruta. El Broker valida el origen configurado y usa la ruta fija `/apps/broker-form/` para abrir la página.

- Sirve esta carpeta como `broker-form/` dentro del sitio cuyo URL raíz es `https://HOST/apps/`, o configura un dominio propio para que el resultado final sea `https://HOST/apps/broker-form/`.
- No alcanza con que el HTML exista en otro repo de Pages: las GitHub Pages de repositorios de proyecto suelen añadir `/<nombre-del-repo>/` a la URL. Si el resultado queda como `https://usuario.github.io/otro-repo/apps/broker-form/`, no coincide con la ruta fija que genera el Broker.
- Para usar otro hostname, la URL final debe seguir teniendo `/apps/broker-form/`; además, ese HTTPS origin debe ser el que se configura en el dashboard y el que usa el receiver para validar el origen.
- Una URL en la raíz o con otra ruta (por ejemplo `/broker-form/`, `/otro-repo/apps/broker-form/`, query o fragmento) no es compatible con el validador actual del dashboard. Cambiar eso requiere modificar y probar también el Broker; no se arregla solo copiando el HTML.

El archivo de entrada de esta carpeta es `index.html` (no `form.html`). Al habilitar carga, el enlace completo con el contexto opaco se recibe del Broker; el formulario cifra en el navegador con WebCrypto antes de enviar al receiver. El código de tres letras se entrega por Telegram y no se incluye en la URL.

