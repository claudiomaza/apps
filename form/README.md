# Formulario seguro de carga

Ruta de GitHub Pages: `/apps/form/`. Esta carpeta es autónoma y no depende de rutas `/broker/`. El formulario usa un contexto opaco generado por el Broker y cifra el código y los campos en el navegador.

`KEY_ID` y `PUBLIC_KEY_SPKI` permanecen vacíos deliberadamente; sin el pin público revisado correspondiente a la clave privada protegida en VM1, el formulario falla cerrado. El código `cjm` no se fija en la página: los enlaces válidos usan códigos aleatorios de un solo uso, con alcance, expiración y límite de intentos.

Verificación local: `node --test contract.test.js`. La interoperabilidad sintética se prueba desde Broker-Go. No implica publicación, provisioning de clave, túnel activo, carga real ni QA visual externo.
