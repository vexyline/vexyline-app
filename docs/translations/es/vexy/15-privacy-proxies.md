# Proxies

Ajustes → **Proxies** envía las peticiones a internet de la app a través de relés que tú gestionas, para que los servicios que usas vean la dirección del relé en lugar de la tuya.

## Qué es aquí un proxy

Un proxy en Vexyline es un relé: un pequeño servicio web que reenvía cada petición a su destino y devuelve la respuesta. Uno ya hecho funciona gratis en Cloudflare Workers (el archivo docs/privacy-relay-worker.js del código de la app, con los pasos de instalación al principio). La app no puede usar directamente proxies HTTP o SOCKS normales.

## Añadir proxies

1. Abre **Ajustes** → **Proxies**.
2. Toca **Añadir un proxy**. Escribe un nombre, la dirección https del relé, cómo recibe el destino (**Destino en la cabecera** para el relé de Cloudflare) y su token.
3. Toca **⚡** para probarlo. Muestra la dirección que ve internet a través del relé, junto a tu dirección directa.
4. Activa **Enviar el tráfico por proxies**.

## El grupo

Añade varios proxies para más fiabilidad. Se prueban en orden (sube uno con la flecha). Si un proxy está caído, se salta durante un minuto y el siguiente lleva la petición. Los errores de los propios servicios, como una clave de API rechazada, se muestran como siempre y no cuentan contra el proxy.

**Conectar directamente si fallan todos los proxies** está desactivado por defecto: si todos están caídos, las peticiones se detienen en lugar de revelar tu dirección. **No usar proxy en la red local** mantiene directos los servidores de tu wifi, como Ollama.

## Qué pasa por los proxies

Los proveedores de modelos (también las respuestas en tiempo real), la búsqueda web, Wikipedia y la lectura de páginas web. No pasan: la descarga de modelos del dispositivo y las salas en directo, que usan la red del propio teléfono.

## Confianza

Un relé ve qué servicios usas y puede ver lo que les envías. Usa relés que gestiones tú o en los que confíes.
