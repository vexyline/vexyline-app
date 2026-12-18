# Fotos y lo que ven los asistentes

Puedes enviar una foto a un asistente y preguntar sobre ella: «¿qué es esto?», «lee el texto de esta etiqueta», «busca esto en Amazon».

## Enviar una foto

1. En una sala con un asistente, toca **+** junto al cuadro de mensaje y luego **Foto** o **Cámara**.
2. Elige fotos o vídeos, uno o varios (hasta 10 a la vez). Aparecen encima del cuadro de mensaje. Toca **×** para quitar uno.
3. Escribe lo que quieres saber y envía. También puedes enviar fotos sin texto: el asistente dice lo que ve. A un modelo que ve se le muestra un fotograma fijo de un vídeo.

## Abrir y ampliar una foto

Toca una foto o un vídeo de un mensaje para abrir el visor de la conversación. Desliza a izquierda o derecha para recorrer todas las fotos y vídeos de la conversación, tanto los que enviaste como los que trajeron los asistentes. Los vídeos se reproducen con sus propios controles. El menú ⋯ guarda en tu galería, comparte el archivo o lo abre en la Biblioteca. Pellizca para ampliar, arrastra para moverte, toca dos veces para ampliar un punto o volver. Mantén pulsada la foto para el menú del mensaje. Para cerrarla, desliza hacia arriba desde el borde inferior: la foto sigue tu dedo y, si sueltas antes, vuelve a su sitio.

## Dibujar y enmascarar

En el visor, toca el lápiz para dibujar sobre la foto.

- Un dedo dibuja. Pellizca con dos dedos para ampliar un detalle y moverte; el botón de ajustar vuelve a la foto entera.
- La barra de abajo tiene **Máscara**, los colores en una línea y el pincel. El último círculo es tu propio color: tócalo y arrastra por las barras de color y brillo. Toca el pincel para ajustar su tamaño con un deslizador.
- Los círculos de color son los últimos que elegiste. El círculo arcoíris es el selector de color: arrastra en el cuadrado para el tono y el brillo, y por la barra para el matiz.
- **Máscara** pinta la zona en la que debe trabajar un asistente (se ve en rosa). Deshacer, borrar, cancelar (✕) y guardar (✓) están arriba.

## Los asistentes y tus máscaras

Los asistentes pueden ver lo que dibujaste: dónde está la máscara, cuánto de la foto cubre y los colores de tus dibujos. También pueden mirar la foto con tus marcas. Un trabajo típico:

1. «Mándame 10 fotos de la carpeta Viaje»: aparecen en la respuesta. «Manda 10 más» sigue donde se quedó.
2. Abre cada foto y pinta una máscara sobre lo que debe cambiar.
3. «Difumina la zona enmascarada; prueba primero con una». El asistente difumina una foto y la muestra; tú compruebas la intensidad.
4. «Bien, ahora todas». Hace el resto, hasta 200 a la vez. El progreso se ve en Tareas.

Difuminar, pixelar, tapar en negro y rellenar de color se hacen en el teléfono, dentro o fuera de la máscara. Los resultados son fotos nuevas junto a las originales, que no cambian. Para otros trabajos, como quitar un objeto, un asistente con **Comandos** puede copiar las fotos y sus máscaras a tu ordenador y ejecutar allí un script.

## Cómo la ve el asistente

La mayoría de los modelos que responden no pueden ver imágenes, y enviar una imagen con cada mensaje sería lento y caro. Así que primero un modelo que ve mira la foto, solo con tu petición, no con toda la sala. Escribe una descripción breve: qué es, los detalles y el texto visibles y lo que importa para tu petición, como una consulta de búsqueda exacta.

Después el asistente responde a partir de esa descripción. Lo visto se guarda con la foto: abre la información de la foto en la Biblioteca para leerlo. Una foto que ningún modelo ha mirado todavía (enviada sola, o sin un modelo que vea configurado) se mira con tu siguiente mensaje. Si necesita otro detalle, le hace al modelo que ve una pregunta concreta («Mirando otra vez: …»). La descripción se queda en la sala, así que las preguntas siguientes siguen sabiendo qué había en la foto.

El asistente también sabe dónde estaba cada foto en la conversación: las que enviaste, las que reenviaste y las imágenes que hizo, en orden. «Haz una imagen de la última imagen» usa la foto más reciente enviada, incluida una reenviada, no una imagen anterior que hizo él. Cada foto que enviaste o reenviaste desde su última respuesta se mira, aunque un modelo ya la describiera en otra sala.

## Qué modelo ve

- **Ver imágenes** en Ajustes → Proveedores → **Enrutamiento**, si lo pusiste;
- si no, uno de los modelos del propio asistente que vea (como Claude, GPT-4o, Gemini, Llama 4 o Qwen-VL);
- si no, cualquier proveedor que añadiste y que pueda.

Si ninguno puede, la respuesta llega con un aviso de que la foto no se pudo leer. Los modelos del dispositivo no ven fotos.

## Ver qué pasó

Mantén pulsada la respuesta → **Info del mensaje** → **Cómo se llegó aquí** muestra el paso de mirar (qué modelo, qué se le envió, qué vio), las búsquedas y la respuesta.

## Revisar imágenes generadas

Cada imagen que hace un asistente o un flujo de trabajo empieza como **Candidata**. Abre su información para ver la instrucción, el modelo y las fotos de referencia con que se hizo, y para fijar su revisión: **Referencia para los próximos intentos**, **Revisada por mí**, **Identidad aprobada**, **Aprobada para el dataset** o **Rechazada**. Las aprobaciones son solo tuyas: un asistente puede marcar una imagen como referencia o rechazada, pero un «se ve bien, sigue» nunca aprueba nada. Cuando un asistente prepara el manifiesto de un dataset, solo entran las imágenes que aprobaste para el dataset.

Al pedir una imagen a partir de varias fotos, puedes decir para qué sirve cada una («esta para la persona, esta para la habitación») y el asistente pasa esos papeles al modelo de imagen. Expresan la intención; el modelo aun así puede desviarse, así que mira antes de aprobar.

## Imágenes entre la Biblioteca, las conversaciones y los proyectos

Selecciona fotos en la Biblioteca (mantén pulsado y toca más) y abre ⋯:
- **Copiar a un proyecto…** pone los archivos originales en la carpeta `images` del proyecto, cada pie de foto junto a su imagen como un archivo `.txt` con el mismo nombre. El proyecto recuerda qué foto de la Biblioteca es cada archivo.
- **Exportar como ZIP (con pies de foto)…** escribe un ZIP (las imágenes, sus pies de foto y un `manifest.json` con ids, revisión y cómo se hizo cada una) en un proyecto, o lo guarda en este dispositivo.
- **Enviar a una conversación…** las reenvía todas a la vez.

En un proyecto, abre un archivo de imagen y toca **A la Biblioteca**: una imagen que vino de la Biblioteca se vuelve a enlazar con la misma entrada (sin copia); una nueva se convierte en una foto de la Biblioteca, con su pie de foto `.txt`. Los asistentes también pueden hacer todo esto si se lo pides, y la revisión de una imagen nunca cambia por el camino.

La información de cada foto tiene un campo **Pie de foto**: lo particular de esa imagen.

## Buscar en carpetas

Mientras buscas en la Biblioteca, la tira de carpetas se queda: sin palabras es la de siempre (sin el +); mientras escribes, muestra todas las carpetas cuyo nombre coincide, a cualquier profundidad. Toca una para buscar dentro.
