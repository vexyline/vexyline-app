# Asistentes en otras apps, y alojar tus proyectos

## Usar un asistente en otra app

Un asistente que responde en un host también puede responder dentro de cualquier app o web, con sus propias instrucciones, modelos, Biblioteca y herramientas. Abre el editor del asistente → la pestaña **Conectar** (aparece para un asistente que responde en un host, una vez guardado). Si el host aún no tiene el asistente, crear una clave le da antes sus ajustes (como hace **Responde en el host**); un asistente cuyo modelo solo corre en tu teléfono necesita primero el modelo de un proveedor.

**Nueva clave** crea uno de tres tipos:

- **Sitio web**: para la burbuja de chat de una página web. Escribe los sitios en los que responde (`velora.example`, `www.velora.example`); rechaza cualquier otro. Copia el código que muestra y pégalo antes de `</body>`:
  `<script src="https://TU-HOST/v1/widget.js" data-key="vxw_…" data-title="Ayuda" async></script>`.
  Cada visitante tiene su propia conversación privada.
- **Servidor de la app**: para el servidor de tu propia app (una clave secreta, `vxa_…`; nunca la pongas en una página web ni en una app de teléfono). Tu servidor inicia una conversación (`POST /v1/api/conversations`), envía mensajes (`POST /v1/api/conversations/ID/messages` con `"wait": 60` para esperar la respuesta, o `"stream": true` para recibirla mientras se escribe) y los lee (`GET …/messages?after=SEQ`).
**Dónde aparecen sus conversaciones.** Cada conversación es una sala: por defecto entre tus salas. Una clave de Sitio web o de Servidor de app puede ponerlas en un **servidor** que administras, en el **espacio** que elijas —un espacio «Soporte» de tickets, por ejemplo—, que ven y responden las personas del servidor con acceso a ese espacio. El asistente tiene que ser uno de los asistentes de ese servidor.

- **Agente (MCP)**: permite que un agente de IA use el asistente, como un token de bot permite a un programa usar un bot de Telegram. Claude Code, Cursor, Claude Desktop o tu propio agente se conecta por el Model Context Protocol (`https://TU-HOST/v1/mcp`, clave `vxm_…`). Elige qué puede hacer:
  - **Preguntar**: hablar con el asistente y leer esas conversaciones.
  - **Sus herramientas**: llamar directamente a las herramientas de app del asistente.
  - **Construir dentro de un servidor**: el agente pasa a ser el modelo de este asistente en UN servidor
    que eliges (el asistente debe ser de ese servidor y tú debes poder cambiar su Biblioteca).
    Ordena la Biblioteca en carpetas, escribe y mueve archivos de proyectos, despliega proyectos
    alojados y lee sus registros, guarda flujos de trabajo y, con **Comandos** activado, ejecuta
    comandos, como tú y con tus permisos. Todos en el servidor ven cada paso en directo arriba de su Biblioteca.
    Los conectores de claude.ai usan una dirección en vez de una cabecera: la pestaña también da
    `https://YOUR-HOST/v1/mcp/k/vxm_…`, que contiene la clave: guárdala como la clave.
    También da forma al servidor: espacios, salas (con asistentes en ellas), roles, **asistentes nuevos** que responden en el host como este, con su propio nombre e instrucciones —nunca su máquina ni Comandos— y sus objetivos. Cada cosa necesita el mismo permiso que en la app (Añadir asistentes para un asistente nuevo; un agente crea como mucho 24 en un servidor); solo cambia tus propios asistentes.
    Puede conectar uno de tus asistentes a una app alojada (el chat de una tienda con sus herramientas): la clave y los secretos de las herramientas van directo a las variables del proyecto, sin mostrarse a nadie. Solo elimina lo que hizo un agente del mismo asistente, y carpetas vacías.

  Los grupos desactivados y el límite por minuto se aplican como en cualquier clave. Tras crear la clave, la pestaña muestra el comando para pegar (`claude mcp add --transport http … --header "Authorization: Bearer vxm_…"`) y el JSON para otros clientes. Las conversaciones de agentes también son salas: léelas o intervén.

Una clave se muestra **una sola vez**: cópiala entonces. **Revocar** la detiene al instante. Para cada clave puedes elegir qué **no** puede usar el asistente en esas conversaciones (búsqueda web, comandos en máquinas, imágenes, documentos, proyectos, herramientas conectadas, las herramientas propias de la app…) y si el asistente responde primero o **las personas responden primero** (entonces solo responde cuando se le nombra).

### Las personas y el asistente juntos

Cada conversación que llega de una app también es una de tus salas, con el nombre del visitante y de la clave. Léela; cuando escribes en ella, el visitante ve tu mensaje y el asistente calla 30 minutos (después vuelve a responder, o enseguida si la clave dice que las personas responden primero y el visitante lo pide). Así funciona un chat de soporte: el asistente responde lo que puede y una persona interviene.

### Las herramientas propias de la app

**Añadir una herramienta** da al asistente una acción en el servidor de tu app: un nombre (`search_products`), qué hace, su dirección y sus parámetros (JSON Schema). Cuando el asistente la necesita, el host envía `{ tool, arguments, conversation }` a la dirección con `X-Vexyline-Timestamp` y `X-Vexyline-Signature: sha256=HMAC(secreto, "timestamp.body")`; comprueba la firma con el secreto que se mostró al añadir la herramienta. Lo que responde tu servidor es lo que lee el asistente. En Vexyline Cloud la dirección debe ser https y pública.

## Apps que hacen cosas por ti

Una app de tu Biblioteca puede ofrecer acciones: un creador de tarjetas dibuja una tarjeta, un conversor convierte. Pídelo en una conversación, por ejemplo «haz una tarjeta que diga Lo lanzamos»: la app se ejecuta sin mostrarse y la imagen aparece en la respuesta y en tu Biblioteca. La app solo ve lo que se pidió, nada más tuyo. Para empezar, pide una app creadora de tarjetas. Su información muestra lo que puede hacer. Para desactivarlo en una app, abre sus ajustes y apaga **Los asistentes pueden leer los datos compartidos**.

## Cada cambio de un proyecto se guarda

En un host, cada cambio de un proyecto en la Biblioteca de un servidor se guarda: un paso por cada
respuesta de un asistente o sesión de edición de una persona. Pídele a un asistente:

- "¿Qué cambió hoy en la tienda?": cada cambio, quién lo hizo y qué archivos.
- "Muéstrame qué cambió en cart.js": línea por línea.
- "Deja cart.js como estaba esta mañana", o el proyecto entero. Volver atrás es un cambio más: no se
  pierde nada.
- "Prueba un diseño nuevo en una rama": una rama es una copia que cambia aparte del proyecto; la app
  publicada sigue igual. "Fusiona la rama" trae sus cambios, archivo por archivo y línea por línea, y
  conserva lo que cambió mientras tanto. Si ambos cambiaron las mismas líneas, el asistente dice dónde y
  pregunta qué conservar.

En la app, el menú ⋯ del proyecto → **Historial** muestra la misma línea de tiempo: toca un cambio para ver sus líneas y recuperar esa versión, o fusiona una rama desde su pestaña. Un cambio que salió mal se puede deshacer por sí solo: tócalo → **Deshacer este cambio**. Lo que hizo se deshace y todo lo que cambió después se queda; si un cambio posterior tocó las mismas líneas, no cambia nada y la app dice en qué archivos. Un asistente hace lo mismo si se lo pides: «Deshaz lo que hiciste en el pago». En una rama, **Ver qué cambia** muestra lo que traería fusionarla; en cualquier cambio, **Comparar con ahora** muestra todo lo que cambió desde esa versión; y un archivo que un cambio borró se puede recuperar por sí solo desde ese cambio.

Al borrar un proyecto se borra también su historial.

## Poner en línea

Una app, un proyecto web o una página que importaste (`.html`) pueden estar en la web en un minuto,
en su propia dirección. Sin servidor y sin contenedores: Vexyline sirve sus archivos tal cual.

1. Sobre ella en la Biblioteca (o con ella abierta): **⋯ → Poner en línea**. La hoja mira los archivos
   y ofrece solo lo que les corresponde: una página o un sitio con sus archivos, un juego compilado como
   página, un proyecto con `docker-compose.yml` con contenedores. Un juego aún sin compilar pide
   compilarlo primero; unos archivos que no pueden ponerse en línea lo dicen en vez de ofrecer una
   página. Lo que ya está en línea muestra **En línea — dónde funciona**.
2. Elige dónde, si tienes más de un host (Vexyline Cloud va primero), y un **nombre de dirección**,
   o déjalo vacío y se saca del nombre: `https://NOMBRE.vexy.online` en Vexyline Cloud,
   `https://NOMBRE.<dominio de apps>` en un host tuyo.
3. **Poner en línea**. La hoja muestra entonces la dirección con **Abrir** y **Copiar enlace**.

Lo que se pone en línea es una copia. Después de cambiar la app, abre la misma hoja y toca
**Actualizar**. Un nombre de dirección nuevo en el campo la mueve allí (el anterior deja de
responder). **Quitar de la web** la retira.

- **Una app** se publica como su página. Cualquiera con el enlace la abre en un navegador, sin
  cuenta. Lo que guarda se queda en el navegador de esa persona, y no puede usar tus datos de Vexyline.
- **Un proyecto** se publica desde la carpeta que tiene su `index.html`: el propio proyecto, o su
  carpeta `dist/`, `build/`, `out/` o `public/` (compílalo antes). Las direcciones sin archivo
  (`/about`) abren su `index.html`, así que las apps de una sola página funcionan. Sus archivos `.env`,
  claves, dependencias y `.git` nunca se suben.
- En Vexyline Cloud, todos los planes tienen **un** sitio de hasta 10 MB; **Plus** y **Pro** tienen 25
  de hasta 100 MB cada uno. Un host propio no pone límite de cantidad; necesita un dominio de apps
  (`VEXYLINE_APPS_DOMAIN`).

Para lo que tiene que seguir funcionando (un proceso de servidor, una base de datos), la misma hoja
lleva más allá: **Ejecutar con contenedores** para un proyecto de la Biblioteca de un servidor (abajo),
y **Máquinas en la nube** en Vexyline Cloud.

Cuando ya está en línea, el **⋯** de la entrada dice **En línea — dónde funciona**: abre **Vexyline Cloud** (Ajustes → Máquinas y proyectos) con tus máquinas y todo lo que tienes en línea allí —sitios y proyectos— cada uno con su dirección. Un asistente también puede ponerla en línea por ti (cuando se lo pides).

## Alojar tus proyectos

Un proyecto hecho en cualquier sitio (en Claude Code, en otro editor, por un asistente en un espacio de trabajo) puede ejecutarse en tu host o en Vexyline Cloud, desde **tu propia Biblioteca** o desde la Biblioteca de un servidor. Desde tu Biblioteca se ejecuta en el host con el que se sincroniza, con los archivos que la Biblioteca subió allí (activa antes la sincronización; la ficha avisa si sus archivos aún no se subieron).

1. **Importa** el proyecto como espacio de trabajo en la Biblioteca de un **servidor**: un `.zip` de su carpeta (las dependencias, los resultados de compilación, `.git` y los archivos `.env` se quedan fuera; los secretos van en las variables del proyecto). Para traer una versión más nueva: en el proyecto de la Biblioteca, **⋯ → Actualizar desde un .zip más nuevo**; lista lo añadido, cambiado y quitado. Un proyecto de tu propia Biblioteca: importa el `.zip` nuevo con el mismo nombre de archivo en la misma carpeta y el proyecto se actualiza en su sitio (los archivos que ya no están en el `.zip` se quitan), nunca una segunda copia.
2. En el proyecto de la Biblioteca: **⋯ → Poner en línea → Ejecutar con contenedores → Alojar «…»**. Necesita un `docker-compose.yml`. Vexyline encuentra el servicio que responde en la web (uno llamado `web`, `app` o `frontend` con un puerto), o lo indicas en `vexyline.json`: `{ "expose": { "service": "web", "port": 3000 } }`.
3. Pon sus **variables** (lo que tenía su `.env`): una a una, **Pegar una lista** (`NOMBRE=valor` por línea; entiende `export`, comillas y comentarios `#`; las líneas que no entiende se listan) o **Desde un archivo .env**. Se sellan en el host; solo se muestran los nombres.
4. **Desplegar** en la ficha del proyecto (**Desplegar otra vez** tras una actualización). **Mostrar las últimas líneas** muestra su registro; **Detener** y **Borrar** también están ahí. El proyecto se ejecuta aislado: sin contenedores privilegiados, sin la red del host, sin carpetas del host, sin capacidades añadidas; solo se llega a su servicio web, a través de Vexyline; la memoria y la CPU las limita el plan.

**En una de tus máquinas en la nube** (Vexyline Cloud). En Vexyline Cloud un proyecto se ejecuta en una de tus máquinas en la nube, la misma en la que tus asistentes ejecutan comandos. Un proyecto nuevo va a tu primera máquina; la fila **Máquina** de la ficha lo mueve a otra (sin máquina todavía: **Nueva máquina en la nube**). Un proyecto que ya se ejecuta en sus propios contenedores sigue allí hasta que elijas una máquina. En la máquina, **Desplegar** la inicia, pone allí los archivos del proyecto e inicia la app, y la dirección del proyecto responde desde allí:

- se inicia con `"start"` en `vexyline.json` (`{ "start": "node server.js" }`); si no, el script `start` de `package.json` (instalado — y compilado, si tiene un script `build` — antes); si no, su **Dockerfile**: lo que su carpeta necesita instalado (`package.json`, `requirements.txt`) y luego su `CMD` (un sitio compilado en una etapa y servido por nginx en la última se compila y se sirve su carpeta de salida); si no, una carpeta con `index.html` se sirve como sitio;
- la app debe escuchar en `$PORT` (8080), en todas las direcciones (`0.0.0.0`); sus variables están en su entorno;
- una máquina ejecuta **una** app: los demás servicios de un `docker-compose.yml` (una base de datos) no se inician allí; pon la dirección de una base de datos en las variables;
- usa el tamaño de la máquina; la máquina no se duerme mientras aloja un proyecto en marcha; **Mostrar las últimas líneas** muestra lo que escribió la app;
- un despliegue tiene 30 minutos; uno interrumpido por un reinicio del host lo dice, y **Desplegar** vuelve a funcionar;
- **su compilación**: `"build"` en `vexyline.json` (`{ "build": "npm ci && npm run build", "start": "npm start" }`) se ejecuta primero, con hasta 25 minutos; después el inicio solo inicia. Una compilación que falla dice lo que escribió;
- **una base de datos en la máquina**: PostgreSQL y Redis vienen instalados (y Node 22, Python 3). El comando de inicio arranca los que necesita — `vexy-service postgres --port 5432 --user store --password "$DB_PASSWORD" --db store`, `vexy-service redis --port 6379` — solo en 127.0.0.1, Postgres con su contraseña incluso ahí;
- **sus datos**: `$VEXY_DATA` es la carpeta propia del proyecto en la máquina, fuera de sus archivos — sus bases de datos, subidas, lo que guarde. Se mantiene con **Desplegar de nuevo** y **Detener**; **Eliminar** la borra;
- **dentro de Vexyline**: **Abrir en Vexyline** en su ficha lo añade a tu Biblioteca como app; un agente que construye en un servidor lo añade a la Biblioteca del servidor, para todos allí (`hosting_app`).

En un host que administras tú (sin máquinas en la nube) un proyecto se ejecuta en sus propios contenedores, con su `docker-compose.yml`, como arriba.

**Sus datos.** Un proyecto guarda sus datos en los volúmenes con nombre de su `docker-compose.yml` (los `volumes:` de una base de datos). Se mantienen con **Desplegar otra vez**, **Detener** y las actualizaciones del host; solo **Borrar** los elimina (la confirmación lo dice). Lo que se escribe dentro de un contenedor sin volumen se pierde cuando se vuelve a crear. La ficha del proyecto lista sus volúmenes en **Datos**:

- **Descargar datos**: todos los volúmenes en un `.tar.gz`, una carpeta por volumen.
- **Traer datos**: un archivo así a este proyecto o a otro (una migración, o una copia para probar algo): cada carpeta con el nombre de un volumen del proyecto reemplaza su contenido; las demás se omiten y se listan. El proyecto se detiene para ello y vuelve a arrancar. Ejecuta el proyecto una vez antes, para que existan sus volúmenes.

Un proyecto solo puede usar sus propios volúmenes, nunca los de otro proyecto ni los del host.

Responde en `https://NOMBRE.<dominio de apps>`; en Vexyline Cloud, `https://NOMBRE.vexy.online`. NOMBRE es el **nombre de dirección** del proyecto: sacado de su nombre o elegido en la ficha (**Cambiar el nombre de dirección**: de 3 a 40 letras minúsculas, cifras y guiones; algunos nombres los reserva el servicio). El nombre anterior deja de responder al instante.

**Conexiones en vivo (WebSockets)** (chats, actualizaciones en vivo, socket.io) llegan al proyecto cuando las activas en su ficha, o con `"websockets": true` en `vexyline.json` (se lee en cada despliegue). Están desactivadas por defecto. Cada proyecto tiene un límite de conexiones abiertas, y una conexión sin nada enviado en ningún sentido durante 10 minutos se cierra (la librería de tu app se reconecta). Para usar tu propio dominio, añádelo al proyecto y crea en tu proveedor de DNS los registros que lista:

- un registro **TXT** `_vexyline-challenge.tudominio.com` con el valor mostrado (demuestra que es tuyo);
- para un subdominio (`tienda.tudominio.com`), un **CNAME** a `NOMBRE.<dominio de apps>`;
- para el dominio raíz (`tudominio.com`), registros **A / AAAA** a las direcciones mostradas (o un ALIAS / ANAME / CNAME aplanado, si tu proveedor de DNS lo ofrece).

Después, **Comprobar**. El certificado (https) se crea automáticamente en la primera visita.

**Abrir en Vexyline** (en un proyecto en marcha) lo añade a tu Biblioteca como **app**: se abre dentro de Vexyline como tus otras apps, como página web (un sitio no tiene acceso a los datos de Vexyline, a diferencia de las apps hechas en la Biblioteca).

En Vexyline Cloud, el alojamiento es parte de **Plus** y **Pro**, sin contar proyectos: mientras están en marcha, comparten el cómputo en la nube de tu plan con tus máquinas en la nube (mira «Máquinas en la nube» en Servidores). Cada proyecto tiene **Tamaño** (procesador y memoria) en su hoja; un tamaño nuevo cuenta desde el siguiente **Desplegar**, y un despliegue que superaría la reserva dice qué se acabó. En un host propio, ejecuta tantos como quepan en su máquina.

## Vexyline Cloud: tu cuenta

**Crear cuenta** (en la primera pantalla, o en Salas desde «Conectar un host o una cuenta») crea una cuenta en Vexyline Cloud: un usuario (cómo te encuentran y te mencionan), tu nombre, un correo (para códigos y para restablecer la contraseña; nunca se muestra a otros) y una contraseña. **Iniciar sesión** acepta tu usuario o tu correo confirmado. **¿Olvidaste la contraseña?** envía un código a ese correo. **Usar otro servidor** inicia sesión en un host que gestionáis tú o tu equipo.

**Tu cuenta en vexyline.com** (Ajustes → toca tu perfil arriba → **Ajustes de la cuenta**) abre la web con la sesión ya iniciada, con un enlace de un solo uso que dura dos minutos. Allí ves tu plan y tus créditos, puedes comprarlos en la web y comprar una licencia para usar Vexyline en los servidores de tu organización.


**Cuando un plan termina**, ese día no se va nada. Recibes un correo una semana antes y un día antes (para un plan comprado en la web; Google Play se renueva solo), y luego **7 días de gracia** en los que todo sigue funcionando. Después tu cuenta tiene los límites del plan Free: las máquinas de la nube duermen y los proyectos se detienen, pero sus archivos **se guardan 60 días**; una semana antes del final recibes un recordatorio, y solo entonces se borran las máquinas de la nube (tu Biblioteca y los archivos de los proyectos se quedan). Si Google Play no puede cobrar tu suscripción, un correo te pide actualizar el método de pago.

Todo en tu teléfono sigue funcionando sin la Cloud; iniciar sesión la conecta como cualquier host, para que tus salas, servidores y Biblioteca se sincronicen.

Para **borrar tu cuenta**: Ajustes → toca tu perfil → **Ajustes de la cuenta** → **Eliminar mi cuenta**, y luego tu contraseña. Tus proyectos y máquinas se detienen, tus claves se borran, sales de todos los servidores y se cierra la sesión en todos los dispositivos. Cerrar sesión en un dispositivo (la app, la web o el panel del equipo) también lo quita de tu lista de Dispositivos. Los servidores que te pertenecen hay que borrarlos (o cederlos) antes. Los mensajes que escribiste en salas con otras personas se quedan como «Cuenta borrada».

## Vexyline en tu computadora

La **app de escritorio** para Windows, macOS y Linux es la misma app que en la web, en su propia ventana, más lo que una pestaña del navegador no puede hacer: **modelos GGUF en tu computadora** con llama.cpp (Ajustes → Modelos en este dispositivo: responden como «En este dispositivo», en privado y sin conexión), descargas directo a tu carpeta Descargas, enlaces en tu propio navegador, las notificaciones del sistema y una sola ventana (abrirla otra vez la muestra). Descárgala en vexyline.com: Windows (.msi o .exe), macOS (.dmg — Apple silicon o Intel), Linux (.deb, .rpm, .AppImage; en Arch Linux `yay -S vexyline-desktop-bin`). Inicia sesión en Vexyline Cloud o en cualquier host como la app del teléfono.

Los enlaces que empiezan por **vexyline://** se abren en la app de escritorio — invitaciones, emparejar, una sala (`vexyline://rooms/<id>`), una entrada compartida, cualquier página (`vexyline://settings/gguf`); con la app abierta, el enlace va a su ventana. En el teléfono esos enlaces abren la app, y también las direcciones de app.vexyline.com de salas, la Biblioteca y entradas compartidas una vez instalada la app.

**Actualizaciones:** en Windows, macOS y el AppImage la app busca sola una versión nueva y ofrece **Reiniciar y actualizar** (cada actualización está firmada; la app lo comprueba). El .deb, el .rpm y el paquete de AUR los actualiza tu gestor de paquetes — la app avisa cuando sale una versión. **Ajustes → Acerca de → Buscar actualizaciones** busca ahora. Acerca de también enlaza el **código fuente** de la app: las apps son de código abierto (AGPL-3.0).

## Vexyline en la web

Abre **app.vexyline.com** en cualquier navegador e inicia sesión con la misma cuenta: salas, servidores, asistentes, la Biblioteca, llamadas y mensajes de voz funcionan allí (el navegador pide el micrófono la primera vez). Mientras haya una pestaña de Vexyline abierta, aunque esté en segundo plano, los mensajes nuevos aparecen como notificaciones del navegador, si las permites. Los archivos (imágenes, grabaciones, proyectos) se guardan en ese navegador entre visitas, dentro del espacio que el navegador da a un sitio; borrar los datos del sitio los elimina. Los tokens de sesión se quedan en el almacenamiento de ese sitio. **Ajustes → Datos y almacenamiento → Conservar mis datos** pide al navegador que no los borre cuando el disco está casi lleno.

Sin cuenta, con «Probar sin cuenta», Vexy responde igualmente con el modelo gratuito de Vexyline Cloud.

Vexyline funciona en **una pestaña cada vez**. Si la abres en una segunda pestaña, esa pestaña lo dice, con **Usar aquí**: tócalo y la app se mueve a esta pestaña (la otra se aparta). En la web, **Intro** empieza una línea nueva y **Mayús+Intro** (o Ctrl/⌘+Intro) envía el mensaje. Los planes y créditos que compras en la app web abren el pago en vexyline.com, con la sesión ya iniciada.

Los archivos funcionan como en cualquier navegador: **Descargar** guarda a través del navegador y **Compartir** abre el menú de compartir del teléfono (en un ordenador, descarga). En el grafo de la Biblioteca, la rueda del ratón hace zoom. ¿Con sesión iniciada en la app web? vexyline.com/account también te inicia sesión, sin contraseña. Lo que guarda la app web (salas, ajustes, hasta dónde se leyó cada sala) está en el almacenamiento de este navegador para el sitio; si el navegador lo borra, las salas de un host vuelven desde el host. Cuando sale una nueva versión de la app web, un aviso ofrece **Recargar**: no se pierde nada.

Lo que necesita el propio teléfono no se ofrece en la web: los modelos del dispositivo, la traducción y el reconocimiento de voz en el dispositivo, las notificaciones con el navegador cerrado, el desbloqueo con huella y las máquinas de tu red local.

## Centro de ayuda

**help.vexyline.com** responde desde este mismo manual (busca en el cuadro grande) y tiene formularios para lo demás: no puedo iniciar sesión, planes y pagos, denunciar contenido en Vexyline Cloud, tus datos, algo que no funciona, alojamiento y dominios. Cada formulario da un enlace para seguir tu petición y responder; las respuestas también llegan por correo.

**Varios proyectos en una máquina de Cloud**: cada uno tiene su propio puerto dentro de la máquina (hasta ocho a la vez), así que cada dirección abre su propia app. En un servidor, cada miembro que puede ver su Biblioteca ve los proyectos del servidor — quién aloja cada uno, su dirección y su estado; solo su dueño lo despliega, detiene o elimina (corre en sus máquinas y su plan).

## Vexyline Chess

Vexyline Chess es una app de ajedrez completa, dibujada por la propia app, que llega como un archivo aparte: en la Biblioteca toca **+** → **Importar desde archivos** y elige `vexyline-chess.zip`; entra como una app. Importar un `.zip` más nuevo con el mismo nombre la actualiza. Juega en línea con personas de una conversación de tu host (cada jugada se comprueba en ambos lados: el jugador correcto, la jugada siguiente, la misma posición, una jugada legal), contra el ordenador en tres niveles, o dos en un mismo dispositivo. Abre partidas de Lichess, Chess.com o cualquier app (PGN), guarda las tuyas y consulta tu historial y tu puntuación. La barra junto al tablero muestra cómo va la partida: la evaluación de Stockfish desde la nube de Lichess cuando conoce la posición, y si no, la estimación de la propia app (indica cuál). **Analizar** pregunta a un asistente por tu partida, y el asistente puede dibujar en tu tablero: flechas, casillas, mapa de calor y signos breves. En **Aspecto** eliges tablero y juego de piezas. Como cualquier app, puedes cambiarla o ampliarla con un asistente.
