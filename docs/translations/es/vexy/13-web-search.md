# Búsqueda web e investigación

Los asistentes pueden buscar en la web, leer páginas y responder con fuentes.

## Cuándo busca un asistente

El asistente lo decide solo. Busca cuando una pregunta necesita datos actuales o concretos de los que no está seguro: noticias, precios, fechas, personas, productos, lugares. No busca para una charla informal ni para cosas que sabe bien.

Para una pregunta más grande investiga por pasos: busca, lee las páginas más útiles y vuelve a buscar con mejores palabras hasta tener suficiente. Mientras trabaja, la respuesta muestra qué hace, por ejemplo «Buscando: …» o «Leyendo example.com».

## Fuentes

Las respuestas citan sus fuentes con números como [1] o [2] y terminan con una lista de fuentes. Para ver cada página que usó el asistente, mantén pulsada la respuesta y toca **Info del mensaje** → **Fuentes web**. Toca una fuente para abrirla.

## Wikipedia o toda la web

**Wikipedia** siempre está disponible, sin configurar nada y sin clave. El asistente la usa para temas enciclopédicos como lugares, historia, ciencia y personas, y siempre que le pidas buscar en Wikipedia. Puede leer un artículo entero, y también otras ediciones de idioma («busca en la Wikipedia en español …»).

**Búsqueda web** cubre todo internet: noticias, precios, productos y todo lo reciente. Necesita un buscador: Ajustes → **Proveedores** → **Añadir un proveedor** → **Brave Search**, **Tavily** o **SearXNG**. Después pon **Enrutamiento** → **Búsqueda web** en él. ¿Has iniciado sesión en **Vexyline Cloud**? Entonces la búsqueda web ya está: la app añade sola **Vexyline Cloud search** (Ajustes → Proveedores) y la usa salvo que elijas otro buscador. No hace falta clave, y las búsquedas cuentan para tu plan (el doble de sus peticiones diarias). Sin cuenta también: con «Probar sin cuenta» y conexión, la app la añade sola. Sin buscador, el asistente dice que la búsqueda web no está configurada en vez de fingir. Si el buscador falla, la respuesta muestra un aviso.

## Desactivar la investigación para un asistente

Abre los ajustes del asistente y desactiva la etiqueta **Web** en **Responde con**.

## Qué necesita la investigación

El modelo del asistente tiene que admitir herramientas: Anthropic, OpenAI, Gemini y Groq las admiten. Los modelos del dispositivo no buscan. Si pides a un asistente que busque y su modelo no puede, la respuesta lo avisa. Algunos modelos autoalojados tampoco admiten herramientas; entonces el asistente responde sin buscar.

## SearXNG

Al añadir **SearXNG**, el editor sugiere algunas instancias públicas para probar. Toca **Hacer una búsqueda de prueba** para ver si una funciona. La mayoría de las instancias públicas desactivan la salida JSON, así que la app lee su página de resultados normal; algunas bloquean las apps por completo (responden 403), y la prueba lo dice. Tu propia instancia es la opción fiable; la lista pública está en searx.space.

## DuckDuckGo y Bing sin clave

**DuckDuckGo** y **Bing** se pueden añadir como buscadores sin clave: la app lee sus páginas de resultados. DuckDuckGo suele dar así los resultados más relevantes. Una consulta corta (una o dos palabras, como un nombre) se busca tal cual, para que el buscador no la «corrija» en otra cosa, y los resultados que mencionan lo que pediste van primero. Cualquiera de los dos puede ir más lento tras muchas búsquedas seguidas; añade otro buscador de respaldo. La página de resultados de Google necesita JavaScript, así que no se ofrece.

## Páginas que necesitan JavaScript

La app lee las páginas sin ejecutar JavaScript, así que una página que se construye en el navegador devuelve casi nada. Para algunos sitios hay una versión simple que funciona: **Reddit** (cualquier publicación o lista), **Wikipedia** y los archivos de **GitHub** se leen a través de sus propios datos. Para todo lo demás, al asistente se le dice que la página necesita JavaScript y busca el contenido de otra forma en lugar de fingir que la leyó.

## Leer páginas en la app web y de escritorio

Un navegador solo puede leer otro sitio si ese sitio lo permite, y casi ninguno lo hace. Por eso, en la app web y en la de escritorio las páginas se leen a través de **Vexyline Cloud** (con tu sesión iniciada, o con «Probar sin cuenta»): la Cloud obtiene la página desde una dirección pública y la entrega. Sin la Cloud, leer una página allí falla con un mensaje que explica por qué; la app del teléfono lee las páginas directamente.

## Investigación que no se pierde

Todo lo que un asistente lee o encuentra mientras investiga se guarda en la sala al momento: páginas, artículos, búsquedas y los hallazgos que anota. Si una respuesta se detiene, la siguiente (con cualquier asistente) parte de ese material: ve la lista y abre el texto completo de un elemento solo si lo necesita, sin descargarlo otra vez. Info de la sala → **Reunido aquí** lo muestra. Los hallazgos duran 30 días, las páginas una semana, las búsquedas un día; lo que se vuelve a usar dura más.

## Investigación en salas de servidor

En las salas de un servidor, donde los asistentes responden en el host, la investigación se guarda igual: lo que buscó una respuesta, las páginas que leyó, los hallazgos que anotó y las entradas de la Biblioteca que abrió (estas solo como referencia; su texto se queda en la Biblioteca) se recuerdan para la siguiente respuesta, responda el asistente que responda. **Info de la sala → Reunido aquí** los lista junto con lo que reunió este teléfono; **Borrar** quita ambos. En un host, los asistentes solo leen páginas web públicas, nunca direcciones de la red interna del host.

## Pasos de la investigación en Tareas

Cada búsqueda y página leída se guarda como un paso de la tarea de la respuesta. Abre **Biblioteca** → **Todas las tareas** y toca la respuesta para ver qué buscó y leyó.
