# Modelos en este dispositivo

Los modelos en el dispositivo se ejecutan en tu teléfono, funcionan sin conexión y no cuestan nada por mensaje. Son más pequeños que los modelos en la nube, así que las respuestas son más sencillas.

## Buscar y cambiar de modelo

1. Abre **Ajustes** → **Modelos en este dispositivo**.
2. Elige un tipo: **Modelos de asistente** (respuestas, reescritura, intención, traducción en el dispositivo), **Reconocimiento de voz** o **Voces**. Cada fila muestra el modelo en uso y cuántos hay en el teléfono.
3. En la página del tipo, escribe en **Buscar modelos** para encontrar uno. Para las voces, las etiquetas de idioma filtran por idioma.
4. Toca un modelo para descargarlo. Toca **Cambiar** en un modelo descargado para usarlo.

Cambiar recarga solo ese tipo de modelo: cambiar la voz no recarga el modelo del asistente, y sigues en la página. La app solo pregunta antes si se está escribiendo una respuesta con el modelo de asistente actual, porque cambiarlo la detiene.

El modelo **en uso** no se puede borrar; cambia a otro primero y luego **Borrar**. Un modelo que el teléfono ha cargado sigue marcado como descargado aunque cambies a otro.

Las descargas pueden pesar varios cientos de megabytes. Usa wifi.

## Necesita una versión de desarrollo

Los modelos en el dispositivo necesitan la app completa. En Expo Go (una vista previa de desarrollo) aparecen como **Necesita una dev build**; usa ahí un proveedor en la nube.

## Cuándo responde el dispositivo

Los asistentes responden en el dispositivo cuando **Responde con** incluye **En este dispositivo**, cuando no hay nada más elegido y ningún proveedor está puesto para **Respuestas del asistente**, o cuando falla el proveedor en la nube elegido y un modelo del dispositivo es el siguiente en la lista.

La versión web no tiene modelos en el dispositivo: un navegador no puede ejecutarlos.

## Búsqueda semántica en este teléfono

Ajustes → **Modelos** → **Búsqueda semántica** permite a los asistentes encontrar pasajes en tu Biblioteca y documentos por lo que *significan*, no solo por las palabras. Elige un modelo (MiniLM es pequeño y rápido; MPNet es más preciso y más grande); se descarga una vez, se ejecuta en tu teléfono y tus documentos se indexan en segundo plano en cuanto está listo. Hasta entonces, la búsqueda funciona por palabras como antes. Estos modelos funcionan mejor en inglés.

## Cualquier modelo GGUF (llama.cpp)

Ajustes → **Modelos en este dispositivo** → **Modelos GGUF** (en la app de escritorio, **Modelos en este dispositivo** los abre directamente) ejecuta cualquier modelo GGUF con llama.cpp: Qwen, Gemma, Llama, Phi, Mistral, los modelos pequeños DeepSeek-R1 y miles más de Hugging Face:

**Empieza aquí** es lo más rápido: un toque elige el tamaño de Qwen3 que este dispositivo mueve bien (de 0.6B a 8B, según su memoria; un modelo abierto, Apache-2.0, que usa herramientas y habla muchos idiomas), descarga el archivo que cabe y lo deja en uso. O elige cualquier otro:

1. Busca en **Hugging Face** (los más descargados primero) y abre un repositorio: cada archivo muestra su cuantización (Q4_K_M, Q8_0…), su tamaño y si **cabe** en la memoria de este dispositivo; **El mejor aquí** marca el que conviene. Se muestra la licencia del repositorio: algunos modelos son solo para uso no comercial.
2. Toca un archivo para descargarlo. Los archivos grandes tardan; una descarga interrumpida continúa donde quedó. En la app de escritorio cada archivo se comprueba con el SHA-256 que publica Hugging Face.
3. Toca el modelo en **En este dispositivo**: queda **En uso** y la conexión «En este dispositivo» responde con él, en todo lo que usa el modelo propio del dispositivo (respaldo, salas cifradas, asistentes con un modelo del dispositivo). Se carga con el primer mensaje y sigue cargado; tócalo otra vez para dejar de usarlo.

**Añadir un archivo .gguf** usa uno que ya tienes (la app de escritorio lo usa donde está; un teléfono lo copia). Los modelos que piden una cuenta de Hugging Face y aceptar términos lo dicen: descárgalos en Hugging Face y añade el archivo.

En un teléfono, llama.cpp usa la GPU cuando puede (iPhone; GPU Adreno en Android) y si no la CPU. Un teléfono con 8 GB de memoria mueve bien modelos de hasta unos 3–4 GB; la línea de tamaño dice qué cabe en el tuyo.

**La GPU por defecto.** En la app de escritorio llama.cpp pone en la tarjeta gráfica tanto del modelo como cabe en su memoria — Vulkan en Windows y Linux (NVIDIA, AMD, Intel), Metal en los Mac — y el resto en la CPU. La página GGUF muestra **Funciona en**: la GPU que encontró y, con un modelo cargado, **En la GPU** con la tarjeta y cuántas capas tiene. Si la GPU no puede arrancar (un controlador viejo o roto), responde la CPU y la página dice por qué. **Tarjeta gráfica (GPU)** → **Apagada — solo la CPU** no la usa nunca. En Linux la GPU necesita su controlador Vulkan (el de Mesa o el de NVIDIA).


**llama.cpp en sí** viene con la app de escritorio. Si no lo trae —por ejemplo, en una compilación propia—, la app obtiene la versión oficial de llama.cpp para este equipo (Vulkan en Windows y Linux, Metal en Apple silicon) desde sus versiones en GitHub la primera vez que se inicia un modelo, o con **Obtener llama.cpp para este equipo** en la página GGUF, que muestra la descarga. Mac con Intel: `brew install llama.cpp`, y la app usa ese.

**Solo modelos de chat.** La búsqueda GGUF de Hugging Face también muestra modelos de voz (Whisper, Qwen3-ASR…), de imágenes y de embeddings; el servidor de llama.cpp no puede responder con ellos. La app los marca (**Modelo de voz — no es para chatear**) y pregunta antes de descargar uno; la app de escritorio además lee el tipo del propio archivo, así que uno ya descargado nunca se inicia como modelo de chat — vuelve a responder el modelo que usabas antes. Para la voz, la app tiene su propio reconocimiento de voz.