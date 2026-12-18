# Voces e idiomas

Cuando se lee un mensaje en voz alta, la app averigua sola su idioma, frase por frase, y lee cada parte con una voz de ese idioma.

## Pausas y formato

Los saltos de línea y los párrafos se leen como pausas: una corta entre frases, una más larga al final de una línea y aún más larga entre párrafos. Así, un guion escrito con una línea por persona se lee con una pausa entre ellas.

Los símbolos de formato, los enlaces y el código se omiten al leer en voz alta. Para que el texto se lea exactamente como está escrito, activa **Leer el texto tal cual** en Ajustes → Modelos en este dispositivo → Voces.

## Una voz del dispositivo, un idioma

Una voz del dispositivo habla un idioma: una voz inglesa lee inglés, una voz española lee español. Elígela en Ajustes → **Modelos en este dispositivo** → **Voces** (filtra por idioma con las etiquetas). Una voz usa el modelo de habla de ese idioma, unos 329 MB, compartido por todas las voces del idioma.

## Texto en varios idiomas

Si un mensaje mezcla idiomas, por ejemplo un cuento en español con una cita en inglés, cada parte va a una voz que lo habla:

- la voz del dispositivo, para su propio idioma;
- un **proveedor de voz**, para los demás, si configuraste uno (abajo);
- si no, esa parte se salta y la barra de audio dice qué idioma no tenía voz. La app nunca lee un texto con una voz de otro idioma.

Si nada puede leer el mensaje, la barra lo dice y qué hacer.

## Proveedores de voz

Un proveedor de voz lee muchos idiomas desde una conexión. Sirve cualquier servicio con un servicio de voz compatible con OpenAI: OpenAI, o un servidor de voz en tu propia red como Kokoro-FastAPI.

1. Ajustes → **Proveedores** → abre un proveedor o **Añadir un proveedor** (para un servidor de tu red: **Personalizado / autoalojado** con su dirección).
2. Rellena **Modelo de voz**, por ejemplo `gpt-4o-mini-tts` para OpenAI o `kokoro` para un servidor Kokoro.
3. Rellena **Voces**: una voz para todos los idiomas (`alloy`), o una por idioma: `en=af_heart, es=ef_dora, *=af_heart`. `*` se usa para cualquier otro idioma.
4. Guarda y pon **Enrutamiento** → **Texto a voz** en ese proveedor.

Con una lista por idioma, el proveedor solo lee los idiomas listados (o `*`).
