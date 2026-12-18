# Info del mensaje: cómo se hizo una respuesta

Cada respuesta de un asistente guarda un registro de cómo se hizo. Mantén pulsada la respuesta y toca **Info del mensaje**.

## Qué muestra

- **Respondido por**: la conexión que respondió: **En este dispositivo**, o el nombre de un proveedor que añadiste.
- **Modelo**: el id exacto del modelo.
- **Tardó**: cuánto tardó la respuesta.
- **Tokens**: cuánto texto entró y salió. Se marca **estimado** cuando el motor no da cifras exactas (modelos del dispositivo).
- **Cuánto recuerda**: el ajuste de memoria usado en este turno.
- **Instrucciones**: las instrucciones completas que recibió el asistente, tal como se enviaron.
- **Presupuesto de contexto**: cómo se usó el espacio de lectura del modelo: instrucciones, la sala, pasajes consultados, resúmenes.
- **Sala que vio**: qué mensajes anteriores se incluyeron y cuáles se **resumieron**.
- **Qué consultó**: pasajes del manual, la biblioteca o documentos adjuntos que recibió el asistente.
- **Notas sobre ti que usó**: las notas que se incluyeron.

## Ir al mensaje

Cuando abres **Info del mensaje** fuera de la sala, por ejemplo desde la ⓘ de una nota, **Ir al mensaje** te lleva a la sala y resalta esa respuesta.

## Traducción

Cuando un mensaje se tradujo, Info del mensaje dice qué lo tradujo para cada idioma: tu proveedor, ML Kit en este teléfono, el modelo del dispositivo o el libro de frases integrado, y si se reutilizó de una traducción anterior.

## Cronología: en qué se fue el tiempo

**Cronología** (toca para abrir) muestra una barra de en qué se fue el tiempo de una respuesta: este teléfono, el proveedor pensando, escribiendo y las herramientas entre medias:

- **Preparando (este teléfono)**: reunir el historial, las notas, los datos y lo consultado; incluido cuánto esperó al trabajo en segundo plano (como mapear o indexar) y qué era ese trabajo.
- **Para cada llamada al modelo**: el tiempo hasta que respondió, hasta que aparecieron las primeras palabras y cuánto duró la respuesta en tiempo real, con el número de trozos en que llegó.

Debajo, un breve veredicto dice qué destacó, por ejemplo que el proveedor tardó mucho en empezar o que una respuesta llegó de golpe porque el streaming se almacenó por el camino. Tus respuestas tienen prioridad sobre el trabajo en segundo plano del teléfono.

## Cómo se llegó aquí

**Cómo se llegó aquí** lista cada paso en orden, también los anteriores a la respuesta: consultar cosas en el teléfono, resumir mensajes antiguos, mirar una foto, cada búsqueda o artículo leído y escribir la respuesta.

La primera línea suma el turno: cuántos pasos, cuántas llamadas al modelo hizo falta, los tokens de entrada y salida de todas ellas y el tiempo total. Para las herramientas de mapas, cada paso muestra también el recorrido: los nodos visitados y las relaciones seguidas. Después cada paso muestra qué modelo lo hizo, qué se le envió (para una foto: solo la imagen y tu petición, no la sala), cuánto volvió, cuánto tardó y si el resultado vino de la caché.

## Avisos en las respuestas

Un triángulo de aviso junto al nombre del asistente significa que la respuesta funcionó pero con una salvedad, escrita bajo la respuesta: respondió otro modelo porque falló el primero, falló una búsqueda o el modelo no podía buscar cuando se lo pediste. Una marca roja significa que la respuesta falló. **Info del mensaje** tiene los detalles.

## Más de un modelo

Cuando varios modelos trabajaron en una respuesta, **Modelos en esta respuesta** los lista en orden. Por ejemplo: el modelo que miró una foto, un modelo ligero que empezó y luego pasó a uno más potente, un modelo que falló y el que escribió la respuesta. **Elegido para** muestra cuándo se eligió un modelo porque la tarea era ligera o pesada.

## Cuando falló un proveedor

Si el proveedor elegido falló y respondió otra conexión, **Info del mensaje** dice qué proveedor falló y por qué. Si nada pudo responder, la respuesta lo dice e **Info del mensaje** muestra el error.

## Salas largas

Para que cada petición sea pequeña, el asistente ve los mensajes antiguos largos acortados a su comienzo, con una nota de cómo leer el resto. Cuando necesita uno completo, lo vuelve a leer (puede que veas «Releyendo un mensaje anterior»). Las páginas web y artículos largos también se leen por partes, y los resultados de investigación ya usados se acortan. Si un proveedor dice que una petición es demasiado grande, la app acorta la investigación y lo intenta una vez más.

## Fuentes borradas

Info del mensaje apunta a mensajes, pasajes y notas; no guarda copias. Si borras uno, el registro lo muestra como borrado en lugar de guardar una copia privada.

## Respuestas detenidas

Una respuesta que detienes conserva su registro: cada paso que dio, los tokens, la cronología y, si había un paso en marcha, cuál se cortó. La tarea del asistente recuerda ese paso, así que tras **Continuar** comprueba qué hizo antes de repetirlo.
