# Asistentes

Un asistente es un contacto con su propia personalidad, memoria y conocimientos. Puedes tener tantos como quieras.

## Crear un asistente

1. Abre la pestaña **Salas**.
2. Toca **+** en la fila de imágenes y elige **Nuevo asistente**.
3. Elige primero **Responde con**: el proveedor que diseña el asistente y después responde por él.
4. Describe qué debe hacer el asistente y toca **Crear**.
5. Lee el diseño. Cada campo se puede editar: nombre, la descripción de una línea, imagen, tipo, **Personalidad**, **Ayuda con**, **Cómo responde** (tono, longitud, idioma), **Reglas de este papel**, **Recuerda sobre ti**, **Cuánto recuerda**, **Primer mensaje** y **Aperturas sugeridas**.
6. Toca **Guardar**.

El diseño se hace en segundo plano. Puedes salir de la pantalla: aparece en el panel de tareas de la **Biblioteca**, y al tocarlo cuando termina se vuelve a abrir el diseño.

## Conviene revisar

Tras el diseño, una tarjeta **Conviene revisar** lista lo que falta o merece una mirada, como no tener personalidad, nada con lo que ayude o un tutor que no guarda notas. Aparece una marca en cada sección afectada. La lista se actualiza mientras rellenas campos.

Si ningún modelo pudo diseñar el asistente, se prepara a partir de palabras clave de tu descripción, y la pantalla dice por qué, por ejemplo «Se rechazó la clave de API». Revisa cada campo antes de guardar.

Si no hay modelo en este teléfono y un proveedor diseñó el asistente, **Responde con** queda en ese proveedor para que tu primer mensaje funcione.

## Ver o editar un asistente

Toca la imagen del asistente en la fila de arriba de **Salas**. Luego toca su nombre arriba de la pantalla para abrir su perfil: los botones redondos son **Notas** y **Mensaje**, y **⋯** muestra sus acciones en la misma hoja (**‹** vuelve): nueva sala, notas, **Ajustes**, duplicar, borrar. **Ajustes** abre su editor, en pestañas que se desplazan de lado: **Perfil**, **Comportamiento**, **Memoria**, **Modelo**, **Permisos**. Para cambiar algo con tus palabras, usa **Cambiar algo**, describe el cambio y toca **Aplicar cambio**.

Los asistentes integrados como Vexy no se pueden editar. Su hoja de información ofrece **Cambiar proveedor y notas** (elegir quién responde por ellos y gestionar sus notas) y **Duplicar y personalizar** (hacer tu propia copia editable).

## Cuánto recuerda

**Cuánto recuerda** decide cuánto de la sala ve un asistente en cada turno:

- **Sin memoria**: cada mensaje empieza de cero.
- **Esta sala**: recuerda el hilo; las partes antiguas se resumen en lugar de descartarse.
- **Entre salas**: además consulta sus entradas de la biblioteca y los documentos adjuntos a la sala.

## Notas sobre ti

Los asistentes pueden guardar notas breves sobre ti, como tu nivel o tus metas. Consulta la página sobre las notas.

## Elegir los modelos que usa un asistente: Responde con

Para usar otro modelo en un asistente, ponlo en su **Responde con**. Es una lista de modelos que se prueban en orden. Responde el primero; si falla, responde el segundo, y así sucesivamente. Añade tantos como quieras. Está en los ajustes del asistente y en la pantalla de creación antes de tocar **Crear**.

- Toca **Elegir un modelo** (o **Añadir un modelo de respaldo**) y elige **En este dispositivo** o un proveedor que añadiste.
- Toca la tarjeta de un modelo para cambiar cuál usa: para un proveedor, **Elegir otro modelo** lista los modelos que puede usar tu clave, o escribe un id; en el dispositivo, elige **Modelo en uso** o un modelo descargado concreto.
- La flecha sube un modelo en la lista; **×** lo quita.
- Una lista vacía significa **Igual que la app**: el ajuste **Respuestas del asistente** en Ajustes → Proveedores.

### Elegir el modelo según la tarea

Con dos o más modelos en la lista, **Elegir el modelo según la tarea** (activado por defecto) ahorra tokens. Las tareas ligeras empiezan en el modelo más ligero: ejecutar un flujo guardado, un comando sencillo, «sí», «continúa» o «manda 10 más». Escribir un documento, editar código y análisis largos empiezan en el más potente. Los demás mensajes siguen tu orden. Si un modelo ligero ve que el trabajo es más difícil de lo que parecía, pasa el mensaje a uno más potente antes de haber cambiado nada.

Cada modelo muestra su tamaño, **Ligero**, **Normal** o **Potente**, deducido de su nombre. Toca el tamaño para ponerlo tú. **Info del mensaje** muestra cuándo se eligió un modelo para la tarea y cuándo uno pasó el relevo.

Cuando un modelo falla y responde otro, la respuesta muestra un aviso con el motivo.

### Su propio enrutamiento

Debajo de los modelos, **Enrutamiento** decide quién hace cada una de sus otras tareas: **Búsqueda web**, **Ver imágenes**, **Generación de imágenes**, **Traducción** (en sus salas), **Texto a voz** (la voz que lee sus respuestas) y **Notas y resúmenes** (su trabajo de fondo). Cada fila dice **Predeterminado** —el orden de la app en Ajustes → Enrutamiento— o muestra el suyo. Toca una tarea: **Usar el predeterminado** o **Su propio orden**: añade proveedores en orden; el n.º 1 la hace y, si falla o no responde, se prueba el n.º 2 y luego el n.º 3. Las flechas cambian el orden y × quita. **Comprobar el orden** prueba de verdad cada paso y muestra si responde y en cuánto tiempo; un paso cuya última comprobación falló se marca con ⚠ en la lista.

## Qué puede usar un asistente: Permisos

La pestaña **Permisos** del editor dice qué puede hacer y ver. Si se abre desde un servidor (su ⋯ → Ajustes), las carpetas son las de la Biblioteca de **ese servidor**, con **Por defecto en salas nuevas** y **Sacarlo del servidor**; si se abre desde tu propia lista, tus carpetas:

- **Web**: puede buscar en Wikipedia y, si hay un buscador configurado, en la web. Consulta la página sobre la búsqueda web.
- **Documentos**: puede escribir resultados largos, como informes o guiones, en la Biblioteca.
- **Comandos**: puede ejecutar comandos en tus máquinas (y con qué frecuencia pregunta antes).
- **Servidores MCP que puede usar**: herramientas de otros servicios.
- **Carpetas de la Biblioteca que puede leer**: además de lo que hizo y lo que viene de sus conversaciones, todo lo de las carpetas que elijas (y las carpetas que contienen).

Web y Documentos necesitan un modelo que admita herramientas, como Anthropic, OpenAI, Gemini o Groq.

## Archivos de un asistente

Pide un archivo («mándame los scripts en un zip», «hazlo un documento de Word», «exporta la tabla como CSV») y el asistente lo hace y lo enlaza en su respuesta. El archivo se abre en el visor de archivos (un zip muestra lo que contiene; un Word, su texto) con **Descargar** y **Compartir**.

Los archivos se guardan en el espacio de trabajo propio del asistente, **<nombre> — archivos**, que aparece en la Biblioteca la primera vez que crea uno. Un archivo enlazado no es por sí mismo una entrada de la Biblioteca, así que la Biblioteca no se llena con cada archivo.

## Perfiles

En **Salas**, toca la imagen de un asistente en la fila de arriba y luego su nombre arriba de la pantalla. El perfil muestra cuántas salas y mensajes tienes con él, cuántas notas guarda sobre ti, lo que hizo en la Biblioteca, con qué modelos responde y qué puede usar. **Mensaje** abre una sala nueva y **Notas** abre sus notas sobre ti. El botón **⋯** del encabezado tiene las demás acciones: editar, duplicar, borrar.

Si no se puede llegar al proveedor elegido, responde en su lugar el modelo del dispositivo cuando hay uno cargado.

## Tus asistentes en todos tus dispositivos

Los asistentes que creas viajan con tu Biblioteca: cuando **Sincronizar mi Biblioteca** está activado para un host (Ajustes → Conexiones → un host: **Todo**, o **Tus asistentes** elegido), cada uno va allí con sus instrucciones, los modelos que usa y su imagen, y aparece en tus otros dispositivos, también en uno nuevo en cuanto inicias sesión. Una clave de proveedor nunca viaja: cada dispositivo usa sus propias claves, y un modelo que el otro dispositivo no tiene pasa a su enrutamiento. Un asistente que nunca responde en un servidor viaja igual. Los asistentes que añadiste desde un servidor o desde la búsqueda siguen siendo de ese servidor.

## Imagen y perfil

En los ajustes de un asistente, toca su imagen para cambiar el icono y el color (el último círculo elige cualquier color), añadir una **imagen de cabecera** para su perfil o **Elegir foto** para usar una foto (se copia en la app, así que borrarla de tu galería no la quita). La imagen de una sala es solo un icono y un color.

El perfil de un asistente tiene dos pestañas: **Perfil** (quién es, cómo responde, qué sabe de ti) y **Rendimiento** (cuántas respuestas, cuánto suele tardar, cuánto tarda el proveedor en empezar a responder, tokens, los modelos y herramientas que más usa). **Mensaje** y **Notas** están junto a su imagen.

## Habilidades (saber hacer)

**Ajustes → Habilidades** lista el saber hacer que los asistentes leen antes de un tipo de trabajo: las guías **integradas** (de solo lectura; **Hacer la mía** copia una para editarla, y la tuya gana con el mismo título) y **tus habilidades** (entradas de la Biblioteca que editas como cualquier documento). Una habilidad puede ser una **rama** de otra (una línea `Parent: Building apps`): aparece bajo su padre y solo se lee cuando el trabajo la necesita; *Sonido en apps* y *Red en apps* son ramas de *Crear apps*. Los ajustes de un servidor tienen sus propias **Habilidades**, usadas solo en las salas de ese servidor.

## Habilidades (capacidades)

Algunas capacidades solo tienen sentido para algunos asistentes, así que son **habilidades**: solo un asistente que la tiene sabe de ella. Al crear un asistente, se activan las que encajan con su descripción; cámbialas cuando quieras en **Habilidades** de sus ajustes.

- **Pronunciación**: las palabras extranjeras de sus respuestas se resaltan con ♪. Toca una: un pequeño panel muestra cómo se pronuncia y la reproduce. El panel sigue abierto (arrástralo a donde quieras, ciérralo con ×); toca otras palabras y se actualiza. Si tu teléfono no tiene voz para un idioma (el chino, por ejemplo), el panel usa tu proveedor de voz si tienes uno, u ofrece **Instalar una voz para este idioma**, que abre los ajustes de voz del teléfono. Una voz que el teléfono descarga al primer uso puede tardar un momento. Sugerida para profesores de idiomas y tutores.
- **Visión**: un asistente siempre puede mirar una foto con una herramienta: una que enviaste (también antes en la conversación) o una de la Biblioteca; nunca «no puedo verla». Lo que vio se guarda con la foto.
- **Hacer imágenes**: con un modelo de imagen en el enrutamiento (Ajustes → Enrutamiento → **Generación de imágenes**), puede hacer una imagen; se guarda en la Biblioteca y se pone en su respuesta. Puede partir de **imágenes de referencia**: una foto que acabas de enviar, o varias de la Biblioteca (hasta 8 con los modelos de imagen de GPT): «haz que esta foto parezca de noche», «pon a la persona de la primera foto en la segunda».
- **Recordatorios**: puede programar una notificación en tu teléfono a la hora que acordéis. Sugerida para entrenadores, planificadores y rutinas. (Necesita la versión de la app con notificaciones.) Para que revise algo por su cuenta de forma repetida, usa una **meta** (menú de la sala → Metas).

## Publicar en otras salas

Un asistente que está en varias salas puede publicar en otra cuando se lo pides («manda este resumen a la sala del Equipo»), con fotos, documentos o enlaces. Por defecto te muestra aquí un **borrador** (a dónde va, el texto, los adjuntos) y publica solo cuando tocas Aprobar. En los ajustes del asistente, **Publicar en otras salas en las que está** puede ser **Nunca**, **Borrador para que lo apruebe** (por defecto) o **Enviar cuando diga ya**: entonces «envíalo ya» se salta el borrador. El mensaje publicado dice de qué sala vino, y la información de cada sala lista cada publicación que hicieron los asistentes hacia ella o desde ella, con quién lo decidió.

## Máquinas y buscadores que puede usar

En los **Permisos** de un asistente: con **Comandos** activado, **Máquinas que puede usar** limita en cuáles de tus máquinas puede ejecutar comandos (si no eliges ninguna: todas). Con **Web** activado y más de un buscador configurado, **Buscadores que puede usar** los elige en orden: el n.º 1 es el preferido y el siguiente responde cuando falla o no responde. También puedes nombrar uno en tu mensaje («busca con NL01»).

## Escribir mientras trabaja

Envía un mensaje mientras un asistente sigue trabajando: lo lee en su siguiente paso, y el resto de su respuesta continúa en una **burbuja nueva debajo de tu mensaje**; lo que hizo antes se queda arriba.
