# Proveedores en la nube y claves de API

Un proveedor es un servicio en la nube, o tu propio servidor, que puede responder por los asistentes. Los proveedores son opcionales. Traes tu propia clave de API; Vexyline no vende acceso a modelos (salvo los de Vexyline Cloud, abajo).

Servicios admitidos: **OpenAI**, **Anthropic**, **Groq**, **Google Gemini** y **Personalizado / autoalojado** para cualquier cosa que hable la API de chat de OpenAI, como Ollama, vLLM o LM Studio.

## Añadir un proveedor

1. Abre **Ajustes** → **Proveedores**.
2. Toca **Añadir un proveedor**.
3. En **Servicio**, elige el servicio, por ejemplo **Anthropic**.
4. Pega tu **clave de API**. La obtienes en la web del proveedor (Anthropic: la Console; OpenAI: la página de claves de API de su plataforma).
5. Toca **Obtener modelos** para cargar los modelos que tu clave puede usar, y toca uno para rellenar **Id del modelo**. También puedes escribirlo a mano.
6. Toca **Enviar un mensaje de prueba**. Una marca verde significa que la clave, la dirección y el modelo funcionan.
7. Toca **Guardar**.

Para **Personalizado / autoalojado**, rellena también **URL base**, por ejemplo `http://192.168.1.20:11434/v1` para Ollama en tu ordenador. El teléfono tiene que poder llegar a esa dirección.

## Modelos de Vexyline Cloud

¿Has iniciado sesión en **Vexyline Cloud**? La app añade sola un proveedor llamado **Vexyline Cloud** (y **Vexyline Cloud search** para buscar en la web). Si lo quitaste, añádelo otra vez: **Ajustes → Proveedores → Añadir un proveedor de IA**. **Vexyline Cloud** es el primer servicio, sin nada que escribir (ni dirección, ni modelo, ni clave): toca **Usar Vexyline Cloud**. ¿Aún sin sesión? El mismo sitio ofrece **Iniciar sesión en Vexyline Cloud**.

No necesita una clave tuya: la app obtiene de la Cloud una clave personal de modelos y la guarda en este dispositivo. Se convierte en el modelo de las respuestas solo si no habías elegido otro. Qué modelos ofrece depende de tu plan:

- **Free**: **Claude Haiku** 100 veces al día, luego modelos gratuitos, sin límite diario.
- **Plus**: modelos rápidos e inteligentes, visión e imágenes, con 2.000 **créditos de Cloud** al mes.
- **Pro**: los modelos más potentes, con 8.000 créditos al mes.

El uso se cuenta por lo que **cuesta** cada respuesta (las palabras que entran y salen, por el precio del modelo), no por cuántos mensajes envías: una pregunta corta a un modelo rápido usa una fracción de crédito; un documento largo al modelo más potente usa más. Planes (Ajustes → tu cuenta → Planes) muestra cuántos créditos quedan este mes. Puedes **comprar más créditos**: nunca caducan, se usan cuando se acaban los del mes y también abren modelos que tu plan no incluye. El modelo **auto** elige el mejor que incluye tu plan. Las peticiones van de la Cloud a un proveedor de modelos externo, que nunca sabe quién eres.

**Elige el modelo**: Proveedores → **Vexyline Cloud** → **Modelo** lista los modelos de tu plan con su precio en créditos (**Elegido por ti** deja que la nube elija cada vez); **Imágenes** elige el modelo que hace imágenes. Los modelos para contenido adulto solo aparecen con **Mostrar contenido para adultos** en 18+. La traducción y la detección de intención usan el modelo **gratuito** de la nube cuando nada más las hace, así que no gastan créditos, y el reconocimiento de voz puede usar el Whisper de la nube (Ajustes → Enrutamiento → **Reconocimiento de voz**). ¿Usaste la app sin cuenta primero? Al iniciar sesión, la clave gratuita se cambia por la de tu cuenta y aparecen los modelos de tu plan.

**Más de un modelo de la nube**: en el panel de Vexyline Cloud, **Añadir otro modelo de la nube** crea otro proveedor que responde con su propio modelo — por ejemplo uno potente para el chat y uno barato para la traducción, o uno de reserva — y Enrutamiento puede dar a cada tarea el suyo. Todos usan tu única cuenta de la nube. Los modelos de contenido adulto rechazan, antes de enviar o cobrar nada, cualquier petición de contenido sexual con menores.

**Sin cuenta** («Probar sin cuenta»), cuando estás en línea la app usa sola los modelos y la **búsqueda web** de Vexyline Cloud, así que Vexy responde desde tu primer mensaje: **Claude Haiku** 20 veces al día y luego el **modelo gratuito**, unas pocas decenas de preguntas al día en total. Una cuenta gratuita tiene Haiku más veces al día. Tus preguntas van a Vexyline Cloud y a su servicio de modelos para ser respondidas; nada más sale del dispositivo y nada se guarda a tu nombre (la app solo envía un id aleatorio de esta instalación). Para dejar de usarlo: Proveedores → **Vexyline Cloud (free)** → **Dejar de usarlo en este dispositivo**; la app no lo volverá a añadir sola. Una cuenta gratuita da más.

## Usar un proveedor para las respuestas del asistente

Añadir un proveedor no cambia nada por sí solo. Elige dónde se usa:

- **Para todos los asistentes:** Ajustes → Proveedores → **Enrutamiento** → **Respuestas del asistente** → elige el proveedor.
- **Para un asistente:** abre la información del asistente, toca **Editar** (o **Cambiar proveedor y notas** para Vexy) y elige el proveedor en **Responde con**.

La elección **Responde con** de un asistente gana sobre el ajuste general **Respuestas del asistente**.

## Buscadores web

**Añadir un proveedor** también lista buscadores: **Brave Search**, **Tavily** y **SearXNG**. Añade uno con su clave (SearXNG necesita en cambio la dirección de tu instancia) y elígelo en **Enrutamiento** → **Búsqueda web**. Sin ninguno, los asistentes buscan en Wikipedia.

## Otras tareas

**Enrutamiento** también tiene filas para **Traducción**, **Notas y resúmenes** (pequeño trabajo de fondo, como resumir partes antiguas de una sala) y **Embeddings (búsqueda)**. Cada tarea es un orden: añade un segundo y un tercer proveedor de respaldo; se prueba el siguiente cuando falla el anterior. Las tareas sin nada elegido se hacen en el dispositivo; cada asistente puede tener también su propio orden (sus ajustes → Modelo → Enrutamiento).

**Incrustaciones (búsqueda)** hace que la búsqueda de conocimiento entienda el significado, no solo las palabras. Necesita un proveedor con un **Modelo de incrustaciones** en sus detalles (por ejemplo OpenAI con `text-embedding-3-small`). Anthropic no ofrece incrustaciones. Sin él, la búsqueda sigue funcionando por palabras clave.

## Voz

Un proveedor con un servicio de voz puede leer las respuestas en voz alta en muchos idiomas. Rellena **Modelo de voz** y **Voces** en sus detalles y pon **Enrutamiento** → **Texto a voz** en él. Consulta la página sobre voces e idiomas.

Cuando un texto está en otro idioma que la voz del dispositivo y descargaste una voz para ese idioma, la app cambia a ella sola.

## Reconocimiento de voz

Un proveedor con un servicio de transcripción (OpenAI `whisper-1` o `gpt-4o-mini-transcribe`, Groq, un servidor Whisper en tu red) puede convertir tu voz en texto. Rellena **Modelo de reconocimiento de voz** en sus detalles y pon **Enrutamiento** → **Voz a texto** en él. El modo de voz lo usa entonces en todos tus dispositivos (también el de Vexyline Cloud): mientras hablas tus palabras aparecen cada pocos segundos (una toma larga se corta en sus pausas), y al parar, la transcripción del proveedor se convierte en tu mensaje. El proveedor detecta el idioma solo. **Aa** en un mensaje de voz lo convierte en texto; el globo al pie del texto lo traduce (toca: a tu idioma, o la siguiente traducción; mantén: otro idioma), con los códigos de idioma; la traducción se guarda con la grabación. Donde el dispositivo no detecta idiomas (la web), el proveedor elegido para traducir encuentra el idioma solo. **Traducir…** en el menú de un mensaje de voz (aparece cuando ya tiene texto) hace lo mismo y muestra ese idioma en la burbuja. Para que los mensajes de voz nuevos se conviertan en texto solos, activa **Ajustes → Salas → Transcribir mensajes de voz** (las salas que no eligieron lo siguen), o en una sala **Ajustes de la sala → Mensajes de voz → Transcribir automáticamente**; así solo se transcriben los mensajes del último día.

## Ventana de contexto

**Ventana de contexto** en los detalles del proveedor es cuánto texto puede leer el modelo de una vez, en tokens. Déjala vacía para usar el tamaño habitual del servicio. Ponla para un modelo autoalojado, para que las salas largas se recorten y quepan.

## Dónde se guardan las claves

Las claves se guardan en el llavero del dispositivo. El estado de la app solo registra que existe una clave, nunca la clave. Una clave solo se envía al proveedor para el que se introdujo. Quitar un proveedor borra su clave del dispositivo.

## Coste

Las peticiones a un proveedor en la nube las factura ese proveedor a tu cuenta. **Info del mensaje** en cada respuesta muestra cuántos tokens usó.

## Generación de imágenes y voz a texto

Un proveedor añadido con un modelo de imagen (`gpt-image-2`, `dall-e-3`, un modelo Flux o Stable Diffusion…) o un modelo de transcripción (`gpt-4o-transcribe`, `whisper-1`…) como modelo, o con el campo **Modelo de imagen** / **Modelo de reconocimiento de voz** relleno, se puede elegir en **Ajustes → Enrutamiento** para **Generación de imágenes** o **Voz a texto**. Cualquier servicio que hable el formato de OpenAI funciona igual (un servidor local, o un puente delante de algo como ComfyUI). Un proveedor configurado solo con un modelo así no se ofrece para chatear.
