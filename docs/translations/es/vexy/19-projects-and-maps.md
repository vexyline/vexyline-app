# Proyectos y mapas

Los asistentes pueden orientarse en cosas grandes (un proyecto de código, tu Biblioteca, una sala larga) mediante **mapas**: qué hay, cómo se conectan las piezas y un breve resumen de cada una, para leer solo lo que importa.

## Subir un proyecto

1. En una sala, toca **+** → **Archivo** y elige un **.zip** del proyecto.
2. La app lo descomprime en su propio espacio de trabajo (el archivo original se conserva), omite dependencias, resultados de compilación y archivos binarios, y lo mapea: carpetas, archivos, funciones y clases, secciones de documentos, los scripts del proyecto, qué archivo importa cuál y los paquetes que usa.
3. Aparece en la Biblioteca una entrada de **espacio de trabajo** con un resumen y lo que no se pudo mapear.
4. Pregunta por el código de tu proyecto en la sala («¿dónde se gestiona el inicio de sesión?», «¿qué hace este zip?»): el asistente responde desde el mapa del proyecto y los archivos que lee.

Después, pregunta sin más: «¿cómo está montada la tienda?», «¿dónde se gestiona el inicio de sesión?», «renombra esta función en todos los sitios donde se usa».

## Cómo trabaja el asistente con él

Empieza por la visión general, encuentra la parte relevante, la abre para ver qué contiene y con qué se conecta, y luego lee solo las líneas que necesita. Puedes seguirlo en los pasos bajo su respuesta y en **Info del mensaje → Cómo se llegó aquí**.

Para trabajos grandes (una app de muchos archivos, una refactorización larga), el asistente lo divide en **tareas**. Cada paso nombra los archivos y notas que necesita, y en cada turno el asistente carga solo el contexto de ese paso (los archivos en su revisión actual, lo que hicieron los pasos anteriores) en lugar del proyecto entero. Los diffs grandes del historial los calcula el núcleo nativo rápido de la app.

## Cómo se conectan las cosas

Todo en un mapa (una función, una sección de una entrada de la Biblioteca, una pregunta en una sala) enlaza con los **nombres** que define, llama o menciona. Así un asistente puede responder:

- «¿quién llama a esta función?» y «¿dónde se define?»;
- «¿qué notas hablan de esto?»: una sección de la Biblioteca que menciona `makeStore` se encuentra con la función que la define;
- «¿qué relación tiene mi pregunta con ese archivo?»: sigue la cadena desde la pregunta, por el nombre, hasta el código.

Las llamadas en el código se emparejan por nombre, así que una llamada a un nombre definido en varios sitios enlaza con todos. A los asistentes se les dice y comprueban el código.

## Escribir relaciones en tus propias notas

Cualquier entrada de la Biblioteca o mensaje puede declarar relaciones que el asistente seguirá:

- `[[Corriente de Humboldt]]` marca un concepto; se enlaza en todos los sitios donde aparece.
- Una línea como `Corriente de Humboldt --enfría--> costa chilena` declara una relación. Cada línea así se convierte en un enlace que el asistente puede recorrer: «¿qué afecta la Corriente de Humboldt a dos pasos?», «¿cómo se conecta El Niño con Valparaíso?».
- Los nombres entre comillas invertidas (`fetchTideTable`) se unen a los mapas de código.

## Cómo trabaja un asistente con el código

- **Nunca lee las mismas líneas dos veces.** Todo lo que leyó en una tarea sigue a la vista (su **conjunto de trabajo**), actualizado mientras edita (ve cada archivo como está ahora). Cuando más tarde dices *continúa*, la tarea empieza con los mismos archivos a mano.
- **Instrucciones del proyecto.** Un `VEXYLINE.md` (o `AGENTS.md` / `CLAUDE.md`) en el proyecto se lee al empezar cada tarea: convenciones, los comandos que lo compilan y prueban, qué no tocar. Pide a un asistente que *anote* algo («anota que las pruebas se ejecutan con cargo test -p core») y añade una línea allí.
- **Las preguntas amplias van a un ayudante.** «¿Cómo está conectado el inicio de sesión?»: el asistente envía un *explorador* que busca en su propio contexto y vuelve con la respuesta y los sitios exactos, para que la tarea principal no se disperse.
- Los turnos de programación tienen muchos pasos pequeños (buscar → leer → editar → comprobar) y siguen mientras sigan editando y comprobando.

## Encontrar código

Un asistente se orienta empezando por lo más barato: **grep** (una expresión regular sobre el espacio de trabajo, con las líneas alrededor de cada coincidencia) → leer solo las líneas que necesita → editar por números de línea. El mapa es para proyectos grandes y para seguir dependencias: quién llama a una función, qué se rompe si cambia, cómo se conectan dos partes.

En los pasos de una respuesta, toca un paso para desplegarlo: un paso de **escritura** termina con **Mostrar los cambios** (el diff del archivo, como en el historial de un espacio de trabajo) y uno de **lectura** con **Mostrar líneas a–b** (solo las líneas que leyó).

## Ediciones

El asistente cambia archivos por números de línea a partir de lo que leyó: nunca reescribe un archivo entero para cambiar unas líneas. Tras una edición, solo se actualiza la parte del mapa de ese archivo (el resto del proyecto no se toca), así los proyectos grandes siguen siendo rápidos y el mapa coherente. Si un archivo cambió desde que lo leyó, la edición se rechaza y lo vuelve a leer, para que un cambio nunca caiga en el sitio equivocado. Cada edición se puede deshacer exactamente: pídele que la deshaga y revierte el último cambio de ese archivo.

Cada lectura y escritura indica el **espacio de trabajo** en que está, la **revisión** del archivo (un código corto de su contenido) y, para una escritura, el **conjunto de cambios** en que entró y cuántas líneas añadió y quitó. Una edición basada en una revisión anterior se rechaza sin cambiar nada, y una petición repetida no se aplica dos veces.

## Historial del espacio de trabajo

El historial de un espacio de trabajo lista sus conjuntos de cambios, los más nuevos primero; cada archivo se marca **+** añadido, **~** cambiado o **−** borrado, con sus recuentos de líneas. Un asistente puede abrir el diff de un archivo en un conjunto de cambios y, antes de deshacer un conjunto, ver qué se restauraría, qué se deja porque cambió después y qué archivos tocaron cambios posteriores.

## ¿Está al día el mapa?

El mapa dice cuándo va **por detrás** de su espacio de trabajo: cuántos cambios se hicieron desde que se construyó. Entonces los números de línea y los nombres del mapa pueden no cuadrar, y el asistente lee el archivo antes de editarlo (Diagnóstico → **Actualizar mapas ahora** reconstruye los mapas).

Dos espacios de trabajo pueden llamarse igual (una copia para comparar está bien): la lista muestra la antigüedad de cada uno, y a un asistente que crea uno con un nombre ya usado se le avisa antes del existente.

## Lo que los mapas no saben

Los mapas se construyen leyendo patrones en los archivos, no ejecutándolos ni compilándolos del todo. Las llamadas entre funciones se emparejan por nombre, y las llamadas a través de un objeto (`store.dispatch(…)`) no se siguen. La entrada del espacio de trabajo lista lo que se omitió y lo que no está mapeado; al asistente se le dice lo mismo, para que compruebe el código en vez de adivinar.

## La Biblioteca y las salas

Tu Biblioteca también es un mapa: entradas agrupadas por tipo y divididas en sus secciones, enlazadas con la sala de la que vinieron, el asistente que las hizo y los nombres que mencionan; así las entradas sobre el mismo tema, y el código del que hablan, quedan conectadas. Cuando una entrada cambia, solo se vuelve a mapear esa entrada. El mapa de una sala son sus peticiones, las respuestas que las atendieron, los documentos que produjeron y lo que mencionan. Los mensajes nuevos se añaden según avanza la sala. Los apartes privados con un espíritu nunca entran en un mapa.

## Revisar un espacio de trabajo

Abre un espacio de trabajo en la Biblioteca: **Archivos** muestra sus carpetas como un árbol. Toca un archivo para ver su **estructura** (funciones, clases y métodos con sus rangos de líneas, según el mapa del proyecto) y su contenido numerado.

**Ocultos** (el ojo junto a **Archivos**) muestra también las carpetas ocultas: `.vexyline`, con las fichas del proyecto que escribe el asistente en `.vexyline/cards/`, y `.git`. Tócalo otra vez para ocultarlas.

Los asistentes trabajan el código igual: `code_context` les da el código de una función, lo que usa (seguido entre archivos) y quién la llama, para editar a partir del código que toca en lugar de archivos enteros. Tras una edición se les dice qué llamadores pueden necesitar un cambio.

## Cómo trabajan los asistentes en un proyecto

Un asistente que cambia un proyecto sigue un ciclo: **inspecciona** (el mapa, el código alrededor de lo que va a cambiar, la forma de los datos), **planifica** pasos que nombran cada uno los archivos y notas que necesitan y cómo se comprobarán, cambia un poco, **comprueba** y te dice qué está **verificado** y qué **no se ha probado**. Cada cambio que hace queda registrado (y se puede deshacer), y el mapa sigue cada cambio al momento.

Mantiene sus propias **fichas del proyecto** breves (la arquitectura, las convenciones, dónde viven los datos, cómo probar) como archivos en el proyecto (`.vexyline/cards/`), para que una conversación posterior empiece desde ellas en lugar de releerlo todo. Puedes abrirlas y editarlas como cualquier archivo.

Los datos que crecen (palabras, niveles, preguntas) se guardan en su propio archivo como una lista de elementos con la misma forma; el asistente ve esa forma y añade elementos nuevos donde corresponden en lugar de reescribir el archivo.
