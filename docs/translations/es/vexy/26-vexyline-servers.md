# Hosts y servidores de Vexyline

Dos cosas distintas comparten una palabra, así que la app las separa:

- un **host** es un backend de Vexyline: la nube de Vexyline, o `vexyline-server` funcionando en tu propio ordenador. Es donde se sincronizan tus dispositivos y donde viven los servidores. Los hosts están en **Ajustes → Conexiones**.
- un **servidor** es un espacio compartido con salas, personas y roles (como un servidor de Discord). Los servidores viven en un host y se crean y se unen desde **Salas → Añadir**.

Un host mantiene tus conversaciones al día entre tus teléfonos, tabletas y ordenadores, y aloja espacios compartidos con salas, muchas personas y muchos asistentes, trabajo que sigue mientras tu teléfono duerme, notificaciones y llamadas. Puedes tener **el tuyo** (en casa, en un ordenador o un NAS) o usar el alojado. La app funciona del todo sin ninguno.

## Dispositivos y Conexiones

Ajustes tiene dos sitios para esto:

- **Dispositivos**: este teléfono y cada dispositivo con tu sesión en cada host: **Vincular este teléfono**, **Añadir otro dispositivo** (un código QR para escanear en el otro dispositivo; compártelo como imagen o como enlace) y **Cerrar sesión** en un dispositivo.
- **Conexiones**: los hosts que usa este teléfono: la **nube de Vexyline** (cuando está disponible) y tus hosts propios o personalizados, cada uno con su estado (conectado, sin conexión — reintentando). Varios a la vez está bien. Toca uno para **Sincronizar mi Biblioteca**, el correo, **Reconectar**, **Desvincular**.

## Vincular un host

Ajustes → **Dispositivos y conexiones** (bajo Inteligencia) → **Conexiones** → **Vincular un host**. Toca la **cámara** para escanear el código QR que muestra tu host, o pega su enlace. Tocar un campo abre la hoja a toda altura.

Vincular **el mismo host otra vez** desde el mismo teléfono vuelve a iniciar la sesión del dispositivo de este teléfono: nunca añade una segunda copia del teléfono a tus dispositivos. **Desvincular** cierra la sesión del dispositivo de este teléfono en el host. Mientras no se puede llegar a un host, Dispositivos ofrece **Intentar otra vez** en lugar de *Añadir otro dispositivo*.

Los recuadros QR (una invitación, un dispositivo nuevo) tienen tres botones redondos: **Copiar**, **Compartir enlace** y **Compartir imagen**.

- **Enlace de vinculación** (recomendado): el host muestra un enlace que empieza por `vexyline://pair?` (y un código QR en su ventana). Pégalo. El primer teléfono que lo usa se convierte en el **propietario** del servidor; puedes elegir un usuario, un nombre y una contraseña para iniciar sesión desde otros dispositivos más tarde (todo opcional). Un enlace solo funciona una vez y durante un tiempo.
- **Dirección y contraseña**: para una cuenta que ya tiene contraseña: escribe la dirección del servidor (por ejemplo `192.168.1.20:7480`), tu usuario y tu contraseña.

La app comprueba que el enlace lleva al servidor que lo creó; un enlace que apunta a otro sitio se rechaza antes de enviar nada.

## Tus dispositivos

Ajustes → **Dispositivos**: para cada servidor, tus dispositivos en él, **Añadir otro dispositivo** (un enlace de un solo uso válido 10 minutos; ábrelo en el otro dispositivo) y **Cerrar sesión** en un dispositivo (pierde el acceso al instante). Vexyline Cloud aparece primero. Toca un dispositivo para ver sus detalles (su sistema, el navegador o la app que usa, su última dirección y su país —una bandera junto a su nombre—, cuándo inició sesión, cuándo se vio por última vez, si le llegan las notificaciones), y **Cerrar sesión en todos los demás dispositivos** deja solo este (un indicador gira hasta que termina). En la app web este dispositivo se llama «este navegador». Ajustes → **Conexiones** → un servidor: **Reconectar**, **Sesiones actuales** (los dispositivos con sesión solo en ese host) y **Desvincular** (este teléfono cierra sesión; no se borra nada en el servidor).

**Sesión cerrada en un host** (dice *Sesión cerrada*, o este dispositivo se cerró desde otro): ábrelo en Ajustes → Conexiones; ahí hay un campo de contraseña y **Iniciar sesión otra vez**. Vuelven el mismo host y la misma cuenta con todo lo de este dispositivo; no hace falta desvincular y vincular de nuevo.

## El código QR de tu host, cuando quieras

En la ventana donde funciona `vexyline-server`, escribe `link` y pulsa Intro: muestra un código QR (y un enlace, válido 10 minutos, una vez) que añade un dispositivo a la cuenta del propietario; `link <usuario>` lo hace para otra cuenta.

## El servidor propio de tu organización

Las organizaciones pueden usar Vexyline en sus propios servidores con una licencia autoalojada: todo se queda en sus máquinas y la app funciona igual. Si tu equipo tiene uno, inicia sesión con **Usar otro servidor** y escribe su dirección (por ejemplo `https://cloud.example.com`), o escanea el código QR que comparte tu equipo. Para obtener una licencia para tu organización, usa el formulario **Vexyline para tu organización** del Centro de ayuda. Un servidor sin licencia funciona como prueba con hasta 5 cuentas.

## Mantener una sala sincronizada

En una sala: **⋮ → Mantener sincronizada…**. La sala y su historial van a tu servidor (los más antiguos primero) y desde entonces todo se mantiene al día con tus otros dispositivos: mensajes nuevos, ediciones, borrados y el nombre de la sala. Una sala que empiezas en otro dispositivo sincronizado aparece aquí sola; borrar una sala sincronizada la borra también en tus otros dispositivos. **⋮ → Sincronizada con … — detener** lo termina (el servidor conserva su copia). Los mensajes escritos sin conexión salen cuando el servidor vuelve a estar accesible, en orden y nunca dos veces.

Las fotos, los vídeos y las grabaciones van con sus mensajes: cada archivo se envía una vez y se descarga en tus otros dispositivos cuando llega el mensaje.

## Sincronizar tu Biblioteca

Ajustes → **Conexiones** → un host → **Sincronizar mi Biblioteca**. Elige qué guarda este host: documentos y notas, fotos y grabaciones, apps, flujos de trabajo, proyectos (con sus archivos), tus asistentes, y todas las carpetas o solo algunas. El host guarda lo que sincronizas, y quien lo gestiona puede leerlo, así que sincroniza solo lo que te parezca bien guardar ahí. El envío funciona como una tarea que puedes seguir en **Tareas**. Tus entradas, carpetas, fotos y grabaciones van al servidor y se mantienen al día en cada dispositivo que lo tenga activado: entradas nuevas, cambios, renombrados, borrados. Si la misma entrada se cambió en dos dispositivos antes de que se pusieran al día, se conservan ambas versiones: la otra aparece como «… (copia en conflicto)» y te quedas con la que quieras. Los proyectos (espacios de trabajo, apps hechas de archivos) se sincronizan con sus archivos: un archivo cambiado sube un momento después de guardarse y llega a tus otros dispositivos.

**Borrar es para siempre.** Una entrada que borras sale también del host, en todos tus dispositivos, y no se guarda nada de ella allí. Solo se borra en el host lo que tú borras: si muchas entradas desaparecen de un dispositivo a la vez por sí solas (una actualización, otra pestaña que guarda una copia antigua), el host las conserva y las devuelve. Un borrado hecho sin conexión se envía cuando el host vuelve.

**La Biblioteca de un servidor** es de todos: una entrada sale de ella solo cuando alguien la borra ahí a propósito, nunca porque salió de un dispositivo (cerrar sesión, un navegador limpiado). Borrar una entrada de la Biblioteca de un servidor es **para siempre**: se va para todos los miembros y no queda nada de ella en el host, por eso la app pregunta antes y lo dice. Solo pueden borrar los miembros que pueden cambiar la Biblioteca. Si borras un workspace que funciona en línea como proyecto, el proyecto sigue funcionando con sus datos, pero ya no se puede actualizar ni volver a iniciar desde esos archivos.

## Correo y contraseña olvidada

Tu perfil (toca tu nombre en Ajustes) → **Ajustes de la cuenta**, una página con tu correo y tu contraseña (y, en Vexyline Cloud, tu cuenta en vexyline.com y **Eliminar mi cuenta**). El perfil muestra, bajo tu bio, la línea de la nube (conectado, tus servidores allí, si tu Biblioteca se sincroniza) y tres botones: **Ajustes de la cuenta**, **Plan y créditos**, **Sincronización y dispositivos**. La dirección se muestra siempre oculta (`al•••@ex•••.com`): la app nunca la muestra completa.

- **Cambiar contraseña**: tu contraseña actual y luego la nueva dos veces. Tus otros dispositivos vuelven a iniciar sesión; este sigue.
- **Añadir / cambiar dirección de correo**: la nueva dirección y tu contraseña. Llega un código a la nueva dirección y, si ya tienes una dirección confirmada, otro a la antigua. La dirección cambia solo con los dos códigos, así que nadie que solo tenga tu teléfono en la mano puede mover tu cuenta.
- **Confirmar**: una dirección aún sin confirmar muestra **Confirmar el correo** en Ajustes de la cuenta: llega un código a esa dirección (la app la sigue mostrando oculta); escríbelo y queda confirmada.
- Una dirección de correo pertenece a una sola cuenta. Puedes iniciar sesión con tu @usuario o con tu dirección.
- **¿Olvidaste la contraseña?** (al iniciar sesión) envía un código a tu dirección —aunque nunca la confirmaras— para poner una nueva; después todos los dispositivos vuelven a iniciar sesión.

Los correos llegan en el idioma de tu app. Un servidor que gestionas en casa guarda los correos en una carpeta salvo que su propietario conecte un servicio de correo.

## Servidores: salas con otras personas

Un **servidor** es un espacio compartido (tu equipo, tu familia o tu clase) con sus propias salas, miembros y permisos. Vive en un host vinculado (el tuyo en casa, o el alojado).

- **Crear uno**: en la pantalla de Salas toca **Añadir** (la primera burbuja de la barra de arriba) → **Crear servidor**. Su propia pantalla: un nombre, para qué es, una imagen (opcional) y, con más de un host vinculado, en qué host vive. Empieza con una sala llamada *general*, y tú eres su **propietario** (puedes hacerlo todo).
- **Unirse**: Salas → **Añadir** → **Unirse a un servidor** abre *Unirse a un servidor*: el enlace de invitación se rellena desde el portapapeles (o escanea su código QR con el botón de la cámara). El enlace de vinculación de un host no es una invitación, y lo dice. Si eres nuevo en ese host, elige un usuario y una contraseña: la invitación crea tu cuenta allí. Tu teléfono tiene que llegar a ese servidor (la misma wifi, una VPN como Tailscale o una dirección pública; pregunta a quien lo gestiona).
- **Sus salas** aparecen en la lista de Salas; toca la burbuja del servidor en la barra de arriba para ver solo esas. Los mensajes de otros muestran sus nombres.
- **Nueva sala**: con el servidor seleccionado, toca el **+** redondo: la misma pantalla de Nueva sala de siempre, creada en el servidor, con la elección de **espacio** (necesita el permiso de gestionar salas).
- Los **espacios** agrupan las salas de un servidor (como carpetas): dentro del servidor, **Añadir** → **Crear espacio** abre su propia pantalla (necesita el permiso de gestionar salas). Los espacios están en la barra de arriba después de los miembros; toca uno para ver solo sus salas, y otra vez para verlas todas. Con un espacio abierto, una sala nueva va dentro.
- **Una persona** (un miembro, un contacto o alguien que escribió en una sala): tócala para UNA hoja de perfil: su nombre, su **@usuario** (toca para copiar), el host donde está su cuenta, cuándo se unió, sus **roles** (quienes pueden dar roles tocan para dar uno o quitarlo). **⋮** en su cabecera: añadirla o quitarla como **contacto**, **Notificaciones**, **Bloquear** (dejas de ver sus mensajes) y, para quienes pueden, **Quitar del servidor** (expulsar) o **Vetar** (no puede volver, ni con una invitación).
- **Notificaciones** de una persona o un servidor: un interruptor, y luego **Silenciar durante…**: un deslizador de 15 minutos a horas, días y semanas hasta **siempre**; a medida que pasa el tiempo, el deslizador retrocede con él.
- Los **espacios** muestran **#** como icono. Toca uno y la cabecera lo muestra; su **⋮** tiene **Editar espacio** (su nombre, descripción y **asistentes por defecto**), **Nueva sala** y **Copiar enlace**.
- **Un asistente** en la barra de arriba del servidor: tócalo para ver las salas en las que está; **+** crea una sala nueva con él ya dentro. Al añadir un asistente a una sala del servidor solo se ofrecen los asistentes del servidor.
- **La información del servidor**: toca su imagen y nombre en la cabecera: una hoja con su propia cabecera (con las notificaciones), su descripción, miembros, salas y espacios, y el host en que vive. Los propietarios editan ahí mismo el nombre, la descripción, la **imagen** (tócala), el **#usuario** del servidor y **Cualquiera con el enlace puede unirse**; **Copiar enlace para unirse** copia `vexyline://join?…` para personas del mismo host.
- La **info de la sala** en un servidor lista a las **personas que escribieron** ahí (no a los asistentes), de veinte en veinte con **Mostrar más**.

### Mensajes en directo, escritura y alertas

Los mensajes de otros llegan **según se envían** (el host los empuja), y mientras alguien escribe, una línea bajo la conversación dice **… está escribiendo**. Cuando la app no está en esa conversación, una **notificación del teléfono** muestra el mensaje (tócala para abrir la sala), salvo que esa persona o servidor estén silenciados o la persona esté bloqueada.

### Quién puede contactarte, y personas bloqueadas

**Ajustes → Accesibilidad → Quién puede contactarme** dice, para tu cuenta en cada host (Vexyline Cloud primero), quién puede **escribirte e invitarte a salas** (un primer mensaje abre una sala, así que es la misma regla) y quién puede **llamarte**: Todos, Mis contactos o Nadie. El host lo aplica; a quien no permites solo se le dice que no se te puede contactar así. Tus **contactos** y las personas que **bloqueas** se guardan en tu cuenta, así que todos tus dispositivos tienen la misma lista — **Ajustes → Seguridad y privacidad → Personas bloqueadas** las muestra y las desbloquea.

**Cerrar sesión** (Ajustes → **Cerrar sesión**) también cierra la sesión de este dispositivo en tus hosts: las salas, las entradas de la Biblioteca y los contactos que venían de tu cuenta salen de este dispositivo, con sus mensajes (al iniciar sesión vuelven), y las salas creadas en este dispositivo se quedan, ya sin sincronizar. Un dispositivo al que cierras la sesión desde otro hace lo mismo en cuanto se entera. **Cerrar sesión en Vexyline Cloud** o **Cerrar sesión en** tu propio servidor (la última línea de Ajustes, si iniciaste sesión con **Usar otro servidor**) y **Desvincular** un host (Ajustes → Conexiones) hacen lo mismo con ese host: lo que vino de él sale de este dispositivo y lo creado aquí se queda.

**Con la app cerrada** tu host envía él mismo la notificación (a través del servicio push del teléfono): cada host vinculado conoce la dirección push de este teléfono al conectarse. Lo que silenciaste, a quién bloqueaste, **Solo cuando me mencionan** y **Mostrar el texto del mensaje** (la hoja de Notificaciones de un servidor) también se le dicen al host, para que nunca empuje eso. Una respuesta que tu asistente termina en el host mientras no estás también suena.

### Asistentes que responden en tu host

Un asistente puede responder **en tu host** en lugar de en este teléfono, así responde en tus salas sincronizadas y en servidores **mientras tu teléfono duerme**. Abre el asistente → pestaña **Modelo** → **Responde en** → **Mi host**. Responde ahí con lo que diga **Responde con** (su primer proveedor y modelo); su clave se sella para el host desde este teléfono; no hay nada más que rellenar. Opcionalmente, **tokens al día**: cuando se acaban, se detiene hasta mañana y te lo dice. **Hoy: … tokens** muestra lo que usó. Sus instrucciones siguen sus cambios solas.

**Los servidores van primero en el host**: cuando añades uno de tus asistentes a un servidor, sus instrucciones y su modelo van al host del servidor, así que **cualquiera allí puede preguntarle** esté o no despierto tu teléfono (un asistente cuyo primer modelo funciona en este teléfono sigue respondiendo desde aquí). En las salas de un servidor solo se puede preguntar a los asistentes de ese servidor, y un @usuario escrito se queda en el mensaje.

En el host trabaja con la **Biblioteca del servidor** como en un teléfono: lista y lee entradas (las carpetas que puede usar) y guarda ahí los resultados, en una carpeta adecuada, en lugar de en la Biblioteca de alguien. En un teléfono, igual: lo que un asistente hace en la sala de un servidor (documentos, apps) va a la Biblioteca del servidor, y puede poner cosas en carpetas existentes.

Dónde responde: en una sala en la que es el **único asistente**, a cada mensaje; en cualquier otra, cuando alguien lo **@menciona**. Su respuesta crece en la sala mientras se escribe, y puede enviar una **notificación** cuando algo necesita atención (a todos los de la sala, o solo a ti). En un servidor, la pantalla de Asistentes del servidor dice dónde responde cada uno.

### Claves en el host: cómo se guardan

Ajustes → Conexiones → el host → **Claves en el host** (las claves propias de un servidor: su pantalla de Asistentes → **Claves en el host**, para quienes gestionan asistentes). Una clave:

- va al host **una vez** y **nunca se vuelve a mostrar**, ni a ti ni a nadie; la lista muestra su nombre, sus cuatro últimos caracteres y cuándo se usó por última vez;
- se **cifra** en el host con su **clave maestra**, que no está en la base de datos del host (un archivo creado en el primer arranque, o del gestor de secretos del host): una base de datos copiada o una copia de seguridad no contiene ninguna clave utilizable;
- se abre solo **para la llamada al modelo** que la necesita, dentro del programa del host; el trabajador de código y cualquier comando que ejecute **nunca la ven** (el host hace las llamadas al modelo por ellos).

Lo que nadie puede prometer honestamente: la máquina que llama al proveedor tiene la clave en memoria mientras llama. En **tu propio host** esa máquina es tuya. En un servidor que **gestiona otra persona**, usa una clave con **límite de gasto**, o deja que el asistente responda en tu teléfono.

### Trabajo en tu host

**Tareas** es una sola lista: lo que se ejecuta en este teléfono y lo que se ejecuta en tus hosts, con las mismas filas; una tarea de un host tiene una pequeña **marca de host** en su anillo y el nombre del host en su línea, con **Cancelar** mientras se ejecuta. Las respuestas de un asistente que responde **como una persona** no se listan. Para que se trabaje en un proyecto mientras tu teléfono duerme, pídeselo en una sala a un asistente que responde en tu host: cambia ahí los archivos del proyecto y vuelven al proyecto (el host necesita su trabajador activado: `--agent-worker`).

Toca una tarea para abrirla **en directo**: una pequeña terminal negra con cada paso, archivo y frase según ocurre, y un botón rojo para detenerla. Cuando una tarea se para porque necesita algo de ti, recibes una notificación (**La tarea te necesita**), la tarea se marca **Te necesita**, y su pregunta es la última línea: escribe la respuesta ahí y la tarea continúa.

**Compilar un juego.** Un proyecto de juego Bevy tiene **⋯ → Compilar**. La hoja lista cada host vinculado y cada ordenador conectado (ejecutor de comandos) y dice por qué uno no puede compilar: en un servicio alojado como la nube de Vexyline, compilar es una función **Premium**; en tu propio host, necesita el trabajador de código. Elige **Release** (pequeño y rápido) o **Debug** (se compila antes). En un host la compilación va en segundo plano y recibes una notificación; en un ordenador la hoja la sigue paso a paso, y el juego, incluido el .wasm grande, vuelve al proyecto listo para jugar. Un asistente puede hacer lo mismo con su herramienta **build_game**. Si el juego salió más grande de lo que se sincroniza a los teléfonos (el límite del host o del plan), la página del juego dice **Compilado — demasiado grande**, con lo que conviene recortar; un juego nunca compilado lo dice en su lugar.

### Enlaces que abren la app

`vexyline://pair…` (vincular un host), `vexyline://invite…` (una invitación) y `vexyline://join…` (un servidor abierto) abren la app en la hoja correcta, ya rellena.

### Usuarios y menciones

Las personas tienen **@usuarios**; los servidores y espacios, **#usuarios**. En un mensaje, escribe **@** para personas o **#** para espacios y servidores: aparecen sugerencias (dentro de un servidor, sus espacios primero, luego servidores del mismo host). Toca una mención en un mensaje para abrir esa persona, espacio o servidor; un servidor en el que no estás pide **unirse** cuando está abierto a todos. También puedes unirte por usuario: Salas → **Añadir** → **Unirse a un servidor** acepta `#usuario`. Cada servidor tiene un #usuario: uno nuevo lo recibe de su nombre (`Design Team` → `#design-team`), y los creados antes también recibieron uno; los dueños pueden cambiarlo pero no quitarlo. Tócalo en la info del servidor para copiarlo (aparece un ✓). Una descripción larga se abre con **Mostrar más**.

Los proveedores de un servidor ofrecen primero **Vexyline Cloud** en un servidor de la Cloud: sus modelos sin escribir nada; lo que usan los asistentes del servidor se paga con el plan y los créditos del miembro que lo añadió. Un asistente tuyo que responde con Vexyline Cloud también puede responder en el host («Responde en»: Vexyline Cloud primero); el host usa su propia clave para ti, así que reiniciar la app no lo rompe.

### Asistentes por defecto

Ajustes → **Asistentes** (en modo servidor) lista los asistentes del servidor con un interruptor **Por defecto**: los asistentes por defecto se añaden a cada sala nueva. Un espacio tiene sus propios valores por defecto, elegidos al **Crear espacio** y cambiados en **Editar espacio** (**Guardar** está arriba). Toca un asistente para su hoja: qué **carpetas** de la Biblioteca del servidor puede leer (todas o las elegidas) y **Quitar del servidor**.

### Invitar

Todo está en UNA hoja: dentro del servidor, **Añadir** en la barra de arriba (o **+** en *Miembros e invitaciones*), con **‹** para volver:

- **Invitar a un asistente**: uno de los tuyos (busca en la lista); aparece en la barra de arriba del servidor y en *Miembros e invitaciones*. Los dispositivos de su propietario responden por él. Necesita el permiso de añadir asistentes.
- **Invitar a un contacto**: personas que conoces **en el mismo host** (tus contactos allí y personas de tus otros servidores allí); se añaden al instante.
- **Enlace de invitación**: un enlace de **7 días** con su código QR (**Nuevo enlace** crea otro), o el enlace **Permanente** del servidor: nunca caduca, muestra el mismo enlace cada vez, y **Sustituir el enlace permanente** crea uno nuevo si llegó a quien no debía. Junto a él se pueden seguir creando enlaces de 7 días. Solo los ven quienes tienen permiso de invitar.

### Contactos

Salas → **Añadir** → **Añadir contacto**: con un host vinculado (la nube de Vexyline o el tuyo), escribe su **@usuario** allí. Un contacto pertenece a ese host (una cuenta es por host) y es a quien puedes añadir a tus servidores en él.

La hoja de una persona (toca su avatar en cualquier sitio) tiene **Mensaje**, una **campana** (sus notificaciones: silenciarla un tiempo o hasta que lo reactives) y un botón **persona +** que la añade a tus contactos; una vez añadida muestra una marca, y tocarla otra vez la quita (tras confirmar). Una persona silenciada tiene una pequeña marca junto a su nombre. Toda hoja se puede arrastrar hacia abajo desde su parte superior, no solo desde el asa.

### Cómo se ve un servidor

Un servidor tiene un avatar y una **imagen de cabecera** (⋯ en su información → **Editar servidor** → **Añadir una imagen de cabecera**; se redimensiona en el teléfono antes de subir). Su hoja de información los muestra, con su #usuario y su descripción; **⋯** tiene editar, notificaciones, miembros e invitaciones, y el enlace para unirse. Los espacios tienen un **icono y un color** (predefinidos, o el último círculo para cualquier color). Tu propia imagen y color (Ajustes → el recuadro de arriba → **⋯**) van también a tus hosts, para que las personas de tus servidores los vean; la imagen de cabecera y el color de un asistente viajan con él a los servidores.

### Ajustes del servidor

En modo servidor, Ajustes muestra solo el servidor, en los mismos grupos que tus propios ajustes:

- **Tu perfil**: el recuadro de arriba: tu cuenta en el host del servidor (la nube de Vexyline o el tuyo), tus roles y lo que puedes hacer ahí. (Fuera de los servidores, el mismo recuadro te muestra en este teléfono y tu cuenta en cada host vinculado.) Toca tu nombre en tu perfil para cambiarlo ahí mismo, y la línea de debajo para escribir unas palabras sobre ti (una bio, en Vexyline Cloud); los demás la ven en tu perfil, con la marca PRO / PLUS de tu plan.
- **Servidor**: **Información del servidor** (su avatar, nombre y descripción, para quienes lo gestionan) y **Notificaciones** (silenciar todo el servidor).
- **Personas**: **Miembros e invitaciones**: **Todos los miembros** (busca, toca uno para su hoja; **⋮** en una fila para quitar o vetar), **Usuarios bloqueados** (los vetados, con **Quitar veto**) y los **enlaces de invitación** abiertos (**Revocar**; un indicador se muestra mientras se revoca). **+** abre la hoja de invitar. **Roles y permisos**: **@everyone** (lo que puede hacer cada miembro) y los **roles**: **Nuevo rol** (un nombre, un color y sus permisos, agrupados: salas y mensajes, personas, asistentes, Biblioteca y trabajo, llamadas, y Administrador; solo se muestran los permisos que algo comprueba hoy), toca uno para cambiarlo o **Borrarlo**. Los roles se dan desde la hoja de un miembro. Nadie da más de lo que tiene; el propietario lo tiene todo.
- **Inteligencia**: **Asistentes** (consulta *Asistentes por defecto*; para quienes los gestionan, su parte de **Inteligencia** tiene los proveedores, el enrutamiento y los servidores MCP del servidor, abajo) y **Habilidades** para las salas de este servidor.
- **Seguridad y privacidad**: **Secretos** (para quienes gestionan asistentes) y **Accesibilidad** (para quién es el servidor).
- **Salir del servidor**, o para su propietario **Eliminar servidor**.

El círculo de añadir de la barra y el **+** de la Biblioteca solo aparecen cuando puedes añadir algo ahí.

Las páginas de Inteligencia del servidor (Asistentes → Inteligencia):

- **Proveedores**: con qué responden sus asistentes: un nombre, compatible con OpenAI o Anthropic, su dirección, su **clave** (escrita en el propio formulario: se guarda como uno de los secretos del servidor, ligada a esa dirección) y sus modelos. **Desde este teléfono** trae uno de tus proveedores, con su clave.
- **Enrutamiento**: el orden en que responden los proveedores para los asistentes que siguen «el enrutamiento del servidor»: cuando uno falla antes de escribir una palabra (caído, sin crédito), responde el siguiente. Y si los miembros pueden usar su propio proveedor por defecto.
- **Servidores MCP**: herramientas de otros servicios que los asistentes del servidor pueden usar en el host: una dirección, un token (escrito en el formulario, guardado como secreto ligado a esa dirección) y qué herramientas se permiten. **Desde este teléfono** trae uno de los tuyos.

**Secretos** (Seguridad y privacidad): las claves y tokens del servidor. Nunca se vuelven a mostrar una vez guardados, ni siquiera a ti. Cada uno se guarda con **A dónde se puede enviar**: las direcciones (una por línea, p. ej. `https://api.openai.com`) a las que puede ir; la lista las muestra. Un proveedor, un servidor MCP o un asistente solo puede usarlo en esas direcciones: nadie más que gestione el servidor puede apuntarlo a las suyas. **Desde este teléfono** trae tus claves de proveedor y secretos (preguntando a dónde se pueden enviar). Cada uno sale del teléfono **sellado con la clave propia del host**, con sus direcciones selladas dentro: solo ese host puede abrirlo, y las direcciones no se pueden cambiar por el camino (la página muestra la huella de la clave del host; el host imprime la misma al arrancar). Para usar una clave en otro sitio, guárdala otra vez con la nueva dirección.

### Configurar un servidor pidiéndolo

En una sala de tu servidor, escribe lo que necesitas, por ejemplo «prepara este servidor para una tienda con un espacio de soporte». Tu ayudante primero lee el servidor y luego crea los espacios, salas y roles, añade tus propios ayudantes y los pone en salas. Solo hace lo que tú podrías hacer, y solo con tus propios mensajes. Nunca crea un segundo espacio o sala con el mismo nombre. Los roles que crea nunca incluyen Administrador, Gestionar el servidor ni Gestionar roles: esos los das tú.

### Los proveedores, el enrutamiento y los servidores MCP del servidor

Son las **mismas pantallas** que tus propios Ajustes, para el servidor: **Proveedores** (proveedores de IA: OpenAI, Anthropic, Groq, Gemini, uno personalizado compatible con OpenAI; **buscadores**: SearXNG, Brave, Tavily; y **máquinas** con el ejecutor de comandos), el mismo formulario de **Añadir un proveedor** (servicio, dirección, modelo, **Obtener modelos**, la clave, probar), **Enrutamiento** y **Servidores MCP**. Las diferencias: sin cabeceras extra; una clave escrita en el formulario se sella para el host y se liga a esa dirección; **Probar** se ejecuta desde este teléfono con una clave escrita ahí. **Desde este teléfono** trae uno de los tuyos.

**Enrutamiento** contiene los **valores por defecto** del servidor, como tu propio Enrutamiento: **Chat** (quién responde) y **Búsqueda web** (el buscador con que buscan los asistentes servidos). En **Otras tareas**, un proveedor para cada una: **Ver imágenes**, **Traducción**, **Hacer imágenes**, **Voz**, **Reconocimiento de voz**, **Incrustaciones** (la búsqueda de la Biblioteca) y **Detección de intención**. Con **Ver imágenes** puesto, los asistentes del servidor pueden mirar fotos (la herramienta view_image): ese modelo las describe en palabras para ellos. Los respaldos no están aquí: cada asistente tiene sus siguientes modelos, como en tu teléfono. Las máquinas tampoco son una tarea de enrutamiento: son proveedores, y cada asistente recibe las que puede usar en **Cómo responde aquí** → **Qué puede usar** → **Máquinas**. Un asistente puede seguir los valores por defecto o tener los suyos: con orden **Propio**, cada tarea muestra **La del servidor: …** hasta que elijas otra para él.

### Cómo responde un asistente del servidor

Toca un asistente en **Asistentes** → **Cómo responde aquí** (uno tuyo abre su editor en la pestaña **Modelo**, con una parte para el servidor):

- **Responde con**: los ajustes de su propietario (su teléfono o su host), el **enrutamiento del servidor** (sus valores por defecto) o **su propio** orden (**Chat** y **Si falla**, elegidos como en Enrutamiento). Con los proveedores del servidor, responde en el host, mientras los teléfonos duermen, y paga el servidor.
- **Instrucciones aquí**: cómo debe ayudar en este servidor (vacío: las de su propietario).
- **Los miembros pueden usar su propio proveedor**: entonces un miembro puede activar **Preguntarle con mi proveedor** en su hoja; sus @menciones se responden en su propio teléfono, con su modelo y su clave, y las instrucciones de aquí se comparten con él.
- **Público**: cualquiera en este host puede encontrarlo (**Buscar → Asistentes**), añadirlo a sus asistentes y hablar con él en sus propias salas, respondido con el proveedor del servidor.
- **Qué puede usar**: qué servidores MCP y secretos; **Tokens al día**.

Los proveedores, secretos, herramientas, la publicación y el presupuesto del servidor los deciden quienes gestionan sus asistentes; el propietario de un asistente decide sus instrucciones y si los miembros pueden traer su propio proveedor.

### El perfil de un asistente del servidor

Su hoja se parece a los perfiles de tus propios asistentes: con qué **ayuda**, qué **recuerda de ti**, Web / Documentos, dónde responde, de quién es y qué de la Biblioteca lee. El teléfono de su propietario comparte ese perfil con el servidor (y otra vez cuando lo cambia). Los botones redondos: **Mensaje** (su @usuario en la sala, o una sala nueva con él) y **persona +**, que **lo añade a tus contactos**: aparece en tu barra de Salas como los tuyos, y una sala con él es una sala de su servidor (donde responde). Tocar la marca lo quita otra vez.

Cada asistente tiene un **@usuario**: su nombre en una palabra (Part Part2 → `@part-part2`). La lista de @ del cuadro de texto pone eso en el mensaje, así la mención es un enlace; un asistente que es tuyo y del servidor aparece una vez. Si @mencionas a un asistente que responde desde el teléfono de su propietario y ese teléfono está sin conexión, se te avisa al instante.

En las salas de un servidor apareces con tu cuenta en su host (no como invitado de este teléfono); tu avatar allí abre tu perfil. La imagen de un servidor se guarda en el teléfono, así que se ve también sin conexión.

### Encontrar asistentes

Salas → **Buscar** → **Asistentes** (el interruptor sobre los resultados): los tuyos y los asistentes públicos de servidores de tus hosts vinculados, encontrados primero por **@usuario**, luego por nombre y luego por lo que hacen. **Añadir** pone uno público entre tus asistentes y en la barra de Salas; una sala con él vive en ese host, que responde. Un asistente de un servidor que añadiste a tus contactos funciona igual: **+** con él elegido crea aquí una sala, sincronizada con su host, que le responde.

Buscar se abre con sus pestañas al instante: **Chats**, **Asistentes**, **Servidores** (servidores abiertos en tus hosts: **Unirse**, o abrir uno en el que estás) y **Apps** (apps publicadas en tus hosts o, sin cuenta, las publicadas en Vexyline Cloud: toca una para abrir su pantalla de app y luego **Añadir a mi Biblioteca** arriba y elige una carpeta). No se muestran asistentes, servidores ni apps por encima del nivel que permites en **Mostrar contenido para adultos**.

### Notificaciones con la app cerrada

Tus hosts avisan a este teléfono cuando la app está cerrada o en segundo plano: mensajes de personas, respuestas de tus asistentes, el aviso de un asistente, una tarea terminada. Ajustes → **Notificaciones** comprueba cada eslabón: notificaciones permitidas, la **dirección push** de este teléfono y, para cada host, si empuja aquí (o qué dijo el servicio push). Toca un host para **enviar una prueba**: toca y sal de la app para verla llegar como llegaría. Tocar una notificación abre su sala, también cuando arrancó la app.

En Android esto necesita Firebase en la compilación (`google-services.json` junto a `app.config.js`) y la clave FCM en el proyecto Expo (`eas credentials`); sin ellas el teléfono no recibe dirección push y la página lo dice.

### Eliminar un servidor

Su propietario: ajustes del servidor → **Eliminar servidor** (con borde rojo, abajo) y luego escribe su nombre. Todos lo pierden al instante (salas, Biblioteca, asistentes; su #usuario queda libre). Sus datos se quedan en el host hasta que alguien que lo gestiona escribe `purge-servers` (servidores eliminados hace 30 días o más; `purge-servers 7` para 7).

### Un servidor cuyo host ya no está

Si un host ya no se puede alcanzar (se apagó, se movió o ya no existe), sus servidores se quedarían para siempre en la barra de arriba, porque salir y eliminar necesitan el host. Hay dos salidas:

- **Salir** o **Eliminar servidor** ofrece **Quitar de este teléfono** cuando el host no responde.
- Los ajustes del servidor muestran **Quitar de este teléfono** mientras el host no es accesible.

Quitar un servidor de este teléfono lo olvida, junto con sus salas y sus copias en tu Biblioteca. Nada cambia en el host: si vuelve, vincúlalo otra vez y los servidores regresan.

### Contenido para adultos

El propietario de un servidor fija para quién es: **Todos**, **13+**, **16+** o **18+** (ajustes del servidor → **Seguridad y privacidad** → **Accesibilidad**; cambia al instante). La información del servidor y sus asistentes llevan entonces una pequeña marca neutra con el nivel. En tus Ajustes → **Accesibilidad** → **Filtros** eliges hasta qué nivel ves servidores, sus asistentes públicos y apps en la búsqueda (solo lo que es para todos, por defecto).

### Cómo se ve una respuesta del host

Un asistente que responde en un host muestra su trabajo como en tu teléfono, o habla como una persona. Su editor → **Modelo** → **Responde en** → **Mi host** → **Sus respuestas**:

- **Mostrar su trabajo**: su burbuja aparece al instante con un indicador, como en tu teléfono; los pasos que da (búsquedas, comandos, archivos, **Cargando web** cuando carga un grupo de herramientas), lo que dice entre ellos, las entradas que crea como tarjetas en la respuesta, y la misma **Información del mensaje** que una respuesta del teléfono: **Respondido en**, la línea de tiempo (el host preparando, el proveedor pensando, escribiendo, herramientas), **Cómo llegó aquí** paso a paso, los modelos usados y los tokens. Para trabajo técnico.
- **Como una persona**: solo sus palabras; sin pasos, sin modelo ni proveedor en la información del mensaje, y su trabajo no se lista en Tareas. Para un acompañante.

Los acompañantes y personajes empiezan como **Como una persona**; el resto como **Mostrar su trabajo**. Mientras trabaja, **… está escribiendo** se mantiene todo el rato. Si la conexión se corta a mitad, la respuesta se queda como estaba y se termina cuando el host vuelve a intentarlo. Lee los mensajes enviados **mientras trabaja** antes de su siguiente paso («para», «haz también X»), y puede decidir no enviar **nada** (cuando alguien le pidió silencio). En el host también usa sus **siguientes modelos** de «Responde con» cuando el primero falla antes de escribir una palabra.

### Comandos y archivos en un host

Un asistente que responde en un host puede ejecutar comandos y crear archivos (un zip, una imagen convertida), en lo primero que aplique:

1. **la máquina de su propietario**: **Responde en** → **Su máquina** (un ejecutor de comandos tuyo que el host puede alcanzar; su token se sella para el host). En un servidor funciona para las personas con permiso para **dejar que los asistentes ejecuten código**;
2. **una máquina del servidor** que se le asignó (**Cómo responde aquí** → **Máquinas**), para las personas con permiso para dejar que los asistentes ejecuten código;
3. **el entorno aislado del host**, cuando el host se ejecuta con `--sandbox bwrap` (aislado: sin red, solo la carpeta de la conversación es escribible) o `--sandbox plain` (solo en tu propia máquina).

Copia ahí las entradas de la Biblioteca, trabaja con ellas y devuelve los resultados como entradas nuevas (en la sala de un servidor: su Biblioteca; en las tuyas: tu Biblioteca).

**Híbrido**: una respuesta que este teléfono está escribiendo cuando sales de la app unos segundos pasa al host de la sala (cuando está en línea y puede ejecutar ese modelo), con los pasos que ya dio: el host sigue desde ahí en lugar de empezar de nuevo, y su Información del mensaje muestra **Pasado al host**.

### Llamadas

El botón de teléfono antes de ⋯ en una sala inicia una **llamada** ahí, o se une a la que está en curso (entonces el botón está verde, y la barra de participantes muestra quién está con sus imágenes; tócala para abrir la llamada). Una llamada es una sesión a la que la gente entra y sale, como un canal de voz: tu **micrófono y cámara están apagados** al entrar. La pantalla de llamada muestra a todos (su cámara o pantalla compartida, o si no su imagen en un círculo que se ilumina mientras hablan) con botones para el micrófono, la cámara (y **cambiar de cámara**), compartir tu pantalla y salir. **⋯** arriba a la derecha abre las acciones de la llamada: **Invitar a la llamada** (elige personas, primero las de la sala y luego los miembros del servidor, y se les llama; en un servidor necesita **Llamar a otros miembros**), cambiar de cámara, el **chat de la sala** (la propia sala; la llamada sigue) y **Subtítulos en vivo**: activados para todos en la llamada, lo que dice cada persona aparece sobre la llamada mientras habla (su línea crece y se fija en su pausa), y una línea en otro idioma recibe debajo otra en el tuyo (Ajustes → Salas → Traducir subtítulos de llamadas). El dispositivo de cada persona escribe su propio micrófono con su Voz a texto (la de Vexyline Cloud o la de Enrutamiento); no se envía nada mientras nadie habla, y el host pasa las líneas sin guardarlas. En un teléfono ves los subtítulos de todos; tus propias palabras se subtitulan cuando llamas desde la app web (la llamada de un teléfono ocupa el micrófono).

En la **app de escritorio para Linux** las llamadas usan el motor de llamadas propio de la app, porque el motor web del sistema (WebKitGTK) se compila sin WebRTC en la mayoría de las distribuciones. Todo funciona en la app: la voz con cancelación de eco y supresión de ruido, tu cámara, compartir pantalla (tu escritorio pregunta qué pantalla o ventana; GNOME y KDE lo hacen con su portal para compartir pantalla) y los mensajes de voz y el dictado. El vídeo es VP8, que muestran todos los navegadores y teléfonos.

Su vídeo es nítido: las cámaras salen en HD (1280×720, 30 imágenes por segundo) y las pantallas compartidas en Full HD (1920×1080, 15 por segundo), para que su texto se lea; un ordenador más lento envía una imagen más pequeña en vez de dar tirones, una imagen que se rompió por el camino se repara al momento (quien la ve pide un fotograma clave nuevo), y lo que recibes se dibuja al tamaño en que se muestra — una pantalla compartida en el escenario a resolución completa, una miniatura con poco coste. Los mensajes de voz, la lectura en voz alta y los demás sonidos también los reproduce la propia app (WAV, MP3, AAC, Vorbis, FLAC), así que funcionan sin los plugins de GStreamer.

**Cómo se dispone una llamada**: dos personas — la otra en grande y tú en una esquina; unas pocas — una cuadrícula a la medida de tu pantalla (miniaturas anchas en una pantalla ancha); muchas — tantas como se lean bien, primero quien habló último, con **+N** para el resto; una pantalla compartida, o alguien que tocas, ocupa el escenario y los demás quedan en una franja al lado (debajo en un teléfono). El botón de disposición arriba en la llamada cambia entre **Auto**, **Cuadrícula** (todos del mismo tamaño) y **Orador** (quien habla, en grande — espera un momento antes de cambiar, así una tos no lo hace). Suenan sonidos suaves cuando te silencias y vuelves a hablar, y cuando alguien entra o sale (en silencio en llamadas grandes); Ajustes → **Llamadas** los apaga.

**Atajos de teclado** (donde haya teclado): **Ctrl+Mayús+M** (⌘⇧M en un Mac) micrófono, **Ctrl+Mayús+E** cámara, **Ctrl+Mayús+S** compartir tu pantalla, **Ctrl+Mayús+G** disposición, **Ctrl+Mayús+H** salir, **Ctrl+K** buscar, **Ctrl+,** Ajustes, **Ctrl+/** la lista. Ajustes → **Atajos de teclado**: toca uno y pulsa tu propia combinación. En la app de escritorio, los atajos del micrófono y de la superposición funcionan también con la app en segundo plano — dentro de un juego, por ejemplo; en Wayland, donde las apps solo oyen las teclas en sus propias ventanas, asigna `vexyline --action toggleMic` (o toggleOverlay, toggleCam, toggleScreen, cycleLayout, leaveCall) en los ajustes de teclado de tu escritorio.

**La superposición de llamada** (app de escritorio): Ajustes → Llamadas → **Superposición de llamada** pone una ventana pequeña y transparente sobre juegos y otras apps mientras estás en una llamada — quién está, quién habla, quién está silenciado. El ratón la atraviesa; **Ctrl+Mayús+O** la activa y desactiva, también desde dentro de un juego; tú eliges su esquina.

**Desde la ronda 138**: las frases dichas en la llamada aparecen en el propio cuadro de chat de la llamada entre los mensajes, marcadas con un micrófono (y traducidas debajo si están en otro idioma) — sin un cuadro aparte. Solo se transcriben cuando hay habla de verdad, en el idioma que elegiste para la voz (o el de tus últimas frases), y se descartan las frases que los modelos de voz inventan a partir del silencio. La superposición mide exactamente lo que muestra, casi transparente, y se oculta mientras Vexyline está al frente; Ajustes → Llamadas → **Moverla** te deja arrastrarla a cualquier lugar (se queda ahí). En Linux y Windows la app de escritorio no tiene marco del sistema: arrastra la ventana por arriba, doble clic para maximizar, redimensiona desde los bordes; los botones aparecen en la esquina superior derecha (Ajustes → Acerca de devuelve el marco del sistema).

**Desde la ronda 139**: puedes compartir la pantalla con la cámara encendida: los demás ven tu pantalla en el escenario y tu cara al lado (quien use una versión anterior de la app ve tu pantalla en lugar de tu cámara mientras la compartes). En la app de escritorio para Linux, Ajustes → Llamadas → **Micrófono y altavoces** elige cuáles usan las llamadas, los mensajes de voz y el dictado; una llamada en curso pasa al nuevo al instante. Una traducción que acaba de llegar aparece en su burbuja como tinta que se extiende, un asistente que está trabajando muestra una luz que recorre el borde de su respuesta, y un proyecto que se publica o un pago que se completa recibe una breve lluvia de confeti; nada de esto si tu sistema pide reducir el movimiento. Los subtítulos en directo ahora escriben también tus propias palabras en la app para Linux. **Pulsar para hablar**: Ajustes → Atajos de teclado → Pulsar para hablar: elige una tecla (con Ctrl, ⌘ o Alt, o una tecla de función sola); mantenla pulsada para hablar y, al soltarla, vuelves a estar silenciado. En la app de escritorio también funciona con Vexyline en segundo plano, por ejemplo en un juego (no en Wayland).

**Desde la ronda 144**: un enlace que compartes (Biblioteca → ⋯ → Compartir enlace) muestra qué es al pegarlo en X, Telegram, Slack, Discord y similares: su título y sus primeras palabras, una imagen como ella misma, una app con su descripción. Un enlace reservado para las personas que elegiste, o desactivado, no muestra nada de su contenido. La app web también se abre sin conexión una vez que la has usado, y su primera pantalla ya no espera al motor de dibujo. Las apps, los documentos y los modelos 3D también reciben una imagen propia, dibujada por tu dispositivo al crear el enlace — títulos en cualquier idioma en el teléfono; en la web, títulos con letras latinas, cirílicas o griegas.

**Las palabras de la llamada en el chat**: con los subtítulos activados, lo que dices también se guarda en la sala como mensajes tuyos, marcados con un pequeño micrófono. Su información (mantén pulsado el mensaje → Información) dice qué Voz a texto lo escribió, y las traducciones dicen qué las tradujo. Se desactiva en Ajustes → Salas → Guardar las palabras de la llamada en el chat. En la app web a los demás se les oye también con todas las cámaras apagadas.

Ajustes → Salas → **Entrada de voz** (y lo mismo en los ajustes de una sala) es una elección entre tres: **Tocar para hablar** (toca para empezar y para parar; tus palabras esperan a Enviar), **Mantener para hablar** (mantén el micro mientras hablas; desliza hacia arriba para cancelar) y **Manos libres** (toca una vez: cada pausa envía lo que dijiste y sigue escuchando hasta que vuelvas a tocar). Cuando la voz a texto va a un modelo que entiende muchos idiomas, no hay botón de idioma: oye el idioma en que hablas; los subtítulos de las llamadas dicen el idioma de cada línea. En un teléfono, el modo de voz escucha primero con el reconocimiento de voz del propio teléfono: tus palabras aparecen mientras hablas y están listas en cuanto haces una pausa; donde el teléfono no puede (sin servicio de voz, sin su idioma instalado), se encarga el proveedor o el modelo de la app. Ajustes → Salas → **Reconocimiento de voz del teléfono** lo desactiva. Una pausa sin decir nada no es un error: el modo manos libres sigue escuchando.

En tu propia sala (un 1:1, personas que invitaste) iniciar una llamada **hace sonar** a los demás: su círculo muestra que suena hasta que contestan o rechazan. En una sala de servidor simplemente entras; no se llama a nadie. El perfil de una persona también tiene un botón **Llamar**: usa tu última sala solo con los dos, o crea una.

Cuando te llaman, suena: la llamada entrante se abre con su tono (contestar o rechazar); con la app en segundo plano o cerrada, una notificación de llamada suena en el canal **Llamadas** del teléfono. Un mosaico de vídeo tiene un botón de pantalla completa: el vídeo llena la pantalla de llamada hasta que lo tocas otra vez. Las últimas líneas de la sala flotan abajo en la llamada; deslízalas hacia arriba para agrandarlas, y del todo para ir a la propia sala (la llamada sigue; su botón te devuelve). Los mensajes de voz funcionan durante una llamada: el micrófono de la llamada se aparta mientras grabas.

La llamada sigue cuando sales de la app o bloqueas la pantalla: una notificación la muestra, con **Silenciar** y **Salir**. Si la app se cerró o el teléfono se reinició, se sale de la llamada en la que estaba al volver a arrancar; vuelve a entrar para tener sonido. Mientras estás en una llamada, el logo de arriba en Salas, Biblioteca y Ajustes (o la imagen del servidor en modo servidor) se convierte en un teléfono verde: tócalo para volver a la llamada. Las llamadas pasan por un host: la sala tiene que estar sincronizada con uno. Quien gestiona un host configura TURN para las llamadas con `--turn` y `VEXYLINE_TURN_SECRET` (coturn).

**Los asistentes pueden llamarte**, para algo que no puede esperar (una pregunta que bloquea su trabajo, algo de lo que pediste enterarte al momento). Tu teléfono suena; contesta y lo que dice se escribe delante de ti.

En la llamada, toca a alguien para ver solo a esa persona (toca otra vez para ver a todos); el botón de pantalla completa de un vídeo llena con él el centro de la llamada, con tu propia cámara en una esquina. Mantén pulsado a alguien para ver su perfil y, si puedes (**Silenciar y mover a otros** en un servidor, o en tu propia sala), silenciarlo o sacarlo de la llamada. El botón de la cámara te deja elegir qué cámara. El chat de abajo sigue tu dedo y se queda donde lo dejas; súbelo del todo para ir a la sala; su botón de chat cambia los botones de la llamada por un campo de texto.

Si alguien llama con la app cerrada, al abrirla se muestra la llamada entrante al instante. Desliza su cabecera hacia abajo (o toca ⌄) para apartarla: deja de sonar. El botón rojo sale al instante. Mientras no se puede alcanzar el host de la sala, la llamada no se muestra (la pantalla de llamada dice **Reconectando…**). Tu micrófono está apagado de verdad mientras está silenciado: el teléfono no tiene ningún micrófono abierto (el indicador de micrófono del sistema se apaga), así que no se puede enviar nada hasta que lo reactives. Al pulsar el botón del micrófono se abre un momento antes para que no se pierda tu primera palabra; una pulsación que no termina en reactivar lo cierra otra vez.

**Biblioteca del servidor**: el ⋯ de una entrada (también en la lista) y el menú de selección tienen **Guardar en mi Biblioteca**: una copia en tu propia Biblioteca. **Crear servidor** tiene un interruptor **Servidor privado**.

**Llamadas con la app cerrada**: el teléfono suena como una llamada telefónica, a pantalla completa sobre la pantalla de bloqueo, con **Contestar** y **Rechazar**. En Android 14 y posteriores, permítelo una vez: Ajustes → Notificaciones → **Llamadas sobre la pantalla de bloqueo**. Aparta la pantalla entrante y la llamada espera en silencio en tus notificaciones hasta que deja de sonar.

**Unirse a un servidor** también acepta el usuario de un servidor: escríbelo y se pregunta a cada host al que está vinculado tu teléfono. Un servidor privado muestra **Pedir unirse**.

### Servidores privados

Ajustes del servidor → **Seguridad y privacidad** → **Accesibilidad** → **Servidor privado**: no aparece en la búsqueda. Quien escribe su #usuario exacto ve solo su nombre e imagen y puede **Pedir unirse**; las solicitudes esperan en **Miembros e invitaciones** (aceptar o rechazar, para quienes gestionan invitaciones).

### Personas en tus salas y marcas de lectura

**⋯ → Invitar → Invitar de los contactos** en una de TUS salas (sincronizada con un host) lista a las personas con las que compartes un servidor en ese host: elige una, ✓, y la sala aparece en su lista. Leen y escriben ahí; la sala sigue siendo tuya (solo tú la renombras, eliminas o invitas). Pueden **Salir de esta sala**.

Tus mensajes en una sala sincronizada llevan una marca donde van las de lectura: un pequeño indicador mientras va de camino, una marca cuando ya está en el host, dos (en tu color de acento) cuando alguien lo ha **leído**. Una nube amarilla significa que **no llegó**: tócala para enviarlo otra vez (baja al final una vez enviado; si el host sigue sin poder alcanzarse, se queda, y se envía cuando vuelves).

La información de una sala de servidor lista quién escribió ahí (tú también), y muestra la última lista que tenía cuando el host no es accesible.

### Buscar en un servidor

En modo servidor, la búsqueda encuentra las salas, miembros, asistentes y espacios de ese servidor, no tus otras conversaciones.

### La Biblioteca del servidor

Dentro de un servidor la Biblioteca es **la del servidor**: sus entradas y carpetas (el mismo árbol de carpetas que el tuyo) se guardan en su host y se comparten con sus miembros. Los miembros con permiso para leer la Biblioteca la ven; con permiso para editarla, **+** añade **Añadir desde mi Biblioteca** (copias de tus entradas; las tuyas siguen siendo tuyas), **Importar desde archivos** y **Nueva carpeta**. La **Información** de cada entrada dice que pertenece al servidor, **quién la añadió** y quién la cambió por última vez. En tu propia Biblioteca, selecciona entradas → **⋯** → **Enviar a un servidor…** hace lo mismo desde el otro lado. **Las apps y proyectos viajan con sus archivos**: los archivos van al host con la entrada, y el teléfono de cada miembro recibe la misma app, lista para arrancar (un cambio en sus archivos se vuelve a enviar). Al enviar una tuya, el servidor tiene su propia copia: la tuya y la del servidor cambian por separado.

Esto no es lo mismo que sincronizar tu Biblioteca con un host: una entrada sincronizada sigue siendo **tuya** (solo la ven tus dispositivos); una entrada del servidor pertenece al servidor. Si sales de un servidor o te quitan, su Biblioteca también sale de tu teléfono.

Quitar una sala de un servidor de tu teléfono solo la quita aquí; sigue en el servidor (vuelve en la siguiente actualización). Quién puede ver una sala, escribir, enviar archivos o gestionar salas lo decide el servidor.

### Guardar en tu Biblioteca, publicar, compartir un enlace

- Una entrada del servidor → **⋯ → Guardar en mi Biblioteca**: tus carpetas aparecen en la misma hoja (como al mover entradas); **Guardar aquí**, o crea antes una carpeta donde estás. Necesita **Guardar copias de entradas** (activado para todos por defecto).
- Una app → sus **Ajustes → Publicar → Otros pueden encontrarla**: entra en el directorio de su host (Buscar → Apps). **Publicar otra vez** envía cambios posteriores. La app de un servidor necesita el permiso de añadir y cambiar sus apps.
- **Cualquier entrada** → **⋯ → Compartir → Compartir un enlace**: **Crear un enlace**, **Copiar el enlace**. Cualquiera que lo tenga abre la página de la entrada en Vexyline en la web, sin cuenta (entra como invitado), hasta que **Desactivas** el enlace. Funcionan documentos y notas, imágenes, grabaciones y vídeos, modelos 3D, espacios de trabajo (sus archivos van con el enlace) y apps. Una app se comparte tal como está, sin publicarla antes; una vez publicada, el enlace muestra la copia publicada. Una escena 3D que coloca otras entradas tuyas se arma al crear el enlace. Quien lo abre puede **Añadir a mi Biblioteca** para quedarse una copia. Un host sin app web muestra una página sencilla de solo lectura.
- **Quién lo abre**: **Cualquiera con el enlace** o **Las personas que elijas**: tus contactos en ese host; solo ellas lo abren, con su sesión iniciada allí (y tú). La misma opción está arriba en **⋯ → Quién puede verlo**, sobre qué asistentes pueden verlo. Abrir un enlace a una entrada tuya abre la entrada misma, y un enlace que ya añadiste a tu Biblioteca abre esa copia: nunca una segunda.
- Antes de crearlo, elige **Publicado por** (cualquier host que guarde tu Biblioteca; para una entrada del servidor es el host de ese servidor, elegido automáticamente). No hay duración que elegir: el enlace sigue activo hasta que lo desactives. Los enlaces creados antes con fecha de fin terminan en esa fecha.

## Hacer imágenes en un servidor

El asistente de un servidor puede hacer imágenes a partir de una indicación y **varias fotos de referencia** a la vez: fotos de la Biblioteca del servidor (por su entrada) y fotos enviadas en la conversación. Di en qué carpeta guardarla («ponla en Olivia / Dataset»); la respuesta dice dónde fue. Si una referencia no es una foto (un hallazgo o una nota, por ejemplo) o una carpeta no existe, lo dice y no hace nada.

Cada imagen hecha así guarda la **indicación y el modelo** con que se hizo: abre su información para verlos. Los asistentes también los leen, así saben qué muestra una imagen generada sin volver a mirarla.

## Asistentes del servidor: sus modelos, respaldos y elección por tarea

Abiertos desde un servidor, los ajustes de un asistente muestran **Modelos del servidor**: los proveedores del servidor con que responde, en orden. **Modelo 1** responde; **Añadir un modelo de respaldo** añade modelos que responden cuando los de arriba fallan, incluso a mitad de una respuesta, tras los pasos que ya dio. Sin ninguno elegido usa el valor por defecto del servidor (**Enrutamiento → Chat** del servidor, un modelo). Un modelo que acaba de fallar (sin crédito, saturado) pasa al final durante un rato. Con dos o más, **Elegir el modelo por tarea** deja que cada turno elija: los turnos cortos o sencillos van al modelo más ligero, la escritura larga y el análisis al más potente, y un modelo ligero que encuentra un turno más difícil de lo que parecía se lo pasa a uno más potente antes de cambiar nada.

## Asistentes del servidor: el manual, las habilidades y los proyectos

Los asistentes del servidor que responden en el host conocen la app como los asistentes del teléfono: consultan este manual y tienen las habilidades integradas (crear apps, escribir flujos de trabajo…); estas no se listan en los ajustes de **Habilidades** del servidor, donde solo aparecen las habilidades propias del servidor. También trabajan en los proyectos del servidor: leen y buscan en los archivos de un proyecto, los cambian con ediciones exactas (su respuesta muestra las diferencias), añaden archivos, empiezan un proyecto nuevo y guardan flujos de trabajo; el teléfono de cada miembro recibe los archivos cambiados. Un asistente ejecuta comandos en una máquina solo cuando **Comandos** está activado en sus permisos. Un mensaje que envías mientras trabaja espera a la respuesta en curso en lugar de empezar una segunda; la Información del mensaje de su respuesta muestra los mensajes de la sala que leyó y lo que consultó.

## Planes de la nube de Vexyline

La nube de Vexyline es un host gestionado para ti. Sus planes (free, plus, pro) fijan cuánto puedes guardar, el archivo más grande, las compilaciones, cuánto pueden durar los enlaces compartidos, las descargas al mes, la publicación para otros y qué modelos propios de la nube puedes usar y con qué frecuencia. Un host que gestionas tú no tiene planes: tú fijas sus límites.

**Ajustes → Vexyline Cloud → Plan y créditos** (también en tu perfil, bajo tu cuenta de Vexyline Cloud) muestra tu plan y los demás en una hoja: toca un plan para ver todo lo que da y su precio al mes o al año. Los planes también fijan cuántos servidores puedes tener (uno en Free) y cuánto cómputo en la nube tienes para tus máquinas y proyectos (Plus y Pro). Un plan de pago que termina vuelve a Free solo; no se borra nada. **Se paga en la misma hoja** (la app web, la app de escritorio y la app de Android de vexyline.com): eliges un plan o un paquete de créditos y cómo pagar — con tarjeta (Flow, que abre su página en tu navegador) o con cripto: USDC o USDT en Solana, Ethereum o BNB Smart Chain, Bitcoin, Litecoin, Monero o Wownero, enviados directamente a Vexyline (nuestro propio cobro: sin empresa de pagos en medio). La factura muestra la moneda, luego su red, un código QR y el monto exacto para copiar; **Pagar con mi billetera de Vexyline** abre Billetera → Enviar ya completado. La hoja se actualiza sola cuando la red confirma el pago. **Cancelar el pago** cierra la factura: un pago que ya habías enviado igual llega y cuenta. Las apps instaladas desde App Store o Google Play no pueden vender planes fuera del cobro de las tiendas, así que esas versiones muestran los planes sin venderlos; vexyline.com/account tiene el mismo pago.

## Denunciar algo

**Denunciar existe solo en Vexyline Cloud.** En una sala que está en Vexyline Cloud, mantén pulsado un mensaje de otra persona o de un asistente y elige **Denunciar**; el perfil de una persona ahí tiene **Denunciar** bajo ⋯. Elige el motivo (spam, acoso, contenido sexual, violencia, algo ilegal, otra cosa), añade una línea si quieres y envía. Llega al equipo de Vexyline Cloud. Ven lo que denunciaste y los dos mensajes anteriores, no el resto de la sala. Pueden quitarlo, avisar, suspender una cuenta (puede leer pero no enviar) o vetarla.

El mismo **Denunciar** está en un servidor de Vexyline Cloud (su ⋯ en la barra de salas), en el asistente público de un servidor (su ⋯) y en la app de otra persona que añadiste desde la búsqueda de apps (su ⋯ en la Biblioteca). Todo lo demás —una pregunta, un fallo, pagos, privacidad— va por **Ajustes → Ayuda y soporte**: los formularios del Centro de ayuda llegan al mismo equipo, y su respuesta llega por correo.

En cualquier otro sitio no hay Denunciar, porque nadie más lo modera: una sala que solo está en este teléfono, lo que escribió un asistente con tu propio proveedor o un modelo del teléfono, un host que gestionas tú u otra persona. Nada de eso se envía nunca a nadie para revisarlo. En un host que alguien gestiona por su cuenta, su propietario decide quién está ahí (quitar de un servidor, vetar de un servidor).

## Máquinas en la nube

Plus y Pro incluyen **cómputo en la nube**: una sola reserva de procesador, memoria y disco en Vexyline Cloud (Plus: 2 núcleos, 6 GB de memoria, 20 GB de disco; Pro: 4 núcleos, 24 GB, 80 GB). Tus máquinas en la nube y tus proyectos en la web la comparten, y nadie cuenta cuántos tienes: crea tantos como quepan y da a cada uno el tamaño que necesite. El procesador y la memoria cuentan solo mientras una máquina o un proyecto **está en marcha**; uno parado no cuesta nada. El disco cuenta mientras la máquina existe, porque sus archivos se quedan.

**Ajustes → Máquinas y proyectos** (en **Inteligencia**) es el único lugar para lo que funciona: **Máquinas** —tus computadoras con el ejecutor de comandos y cada máquina de Vexyline Cloud con su tamaño—, luego **Proyectos** —cada proyecto con contenedores que alojas, con dónde está su workspace (tu Biblioteca o qué servidor)— y tus **Sitios web**: toca uno para **Abrir el original** (su entrada, nunca una copia), **Abrir la página** y **Desconectar**. Toca un proyecto para abrir su hoja. En los Ajustes de un servidor, la misma página muestra solo las máquinas de ese servidor y los proyectos alojados desde su Biblioteca. Las máquinas son computadoras donde los asistentes trabajan y ejecutan comandos; los proyectos son apps con contenedores en línea desde un workspace. Funcionan lado a lado y comparten tu plan. Toca una máquina de la nube para abrir su página: su estado, **Iniciar** / **Dormir**, **Tamaño**, **Usar en este teléfono** y **Eliminar**. **Añadir una máquina** tiene dos opciones: **Vexyline Cloud** (primero) muestra la reserva —lo que está en uso y lo que queda— y el nombre, procesador (en cuartos de núcleo), memoria y disco de una máquina nueva; luego **Crearla**, y arranca la primera vez que se usa. **Tu propia computadora** configura un PC con el ejecutor de comandos. Si una máquina no arranca, su fila dice por qué (no pudo fijar los límites, el motor no responde). El servicio crea la imagen de máquinas por sí mismo la primera vez; la página lo dice mientras se crea. Si arrancar una superaría la reserva, Vexyline dice qué parte se acabó: para otra máquina o proyecto, o haz esta más pequeña.

Una máquina es un ordenador entero tuyo: tus asistentes que responden en el servicio ejecutan comandos, compilan, guardan archivos y cuidan de lo que corre ahí, cuando tienen Comandos activado. Cada máquina está aislada: sus propios archivos, sus propios límites de procesador, memoria y procesos, y ninguna forma de llegar a las máquinas de otras personas ni a los datos del servicio. Una máquina que nadie usa durante un tiempo se duerme; sus archivos se quedan y despierta con el siguiente uso. **Dormir** y **Arrancar** lo hacen a mano.

**Usar en este teléfono** la añade a las máquinas de este teléfono (Ajustes → Proveedores), para que los asistentes del teléfono puedan usarla como una máquina en casa: a través del servicio, con el token propio de la máquina guardado en el llavero del teléfono. **Eliminar** quita la máquina y todos sus archivos. Si tu plan termina, tus máquinas se paran y esperan; vuelven a arrancar cuando vuelve el plan.

Un host que gestionas tú no tiene máquinas en la nube: añade ahí tu propia máquina con el ejecutor de comandos.

## Apps y alojamiento

Los asistentes pueden responder dentro de otras apps y sitios web (claves, una burbuja de chat, las herramientas propias de la app), y los proyectos de la Biblioteca de un servidor pueden ejecutarse en el host en su propia dirección: consulta **Asistentes en otras apps, y alojar tus proyectos**.

## La franja sin conexión

Mientras no hay ningún host vinculado, Salas muestra *Solo en este teléfono · Conecta un host o una cuenta*. Su hoja explica las opciones: **Vincular un host**, **Tengo una invitación**, una **cuenta de la nube de Vexyline** o **Quedarme en este dispositivo** (todo sigue funcionando; nada sale del teléfono). En cuanto se vincula cualquier host, la franja desaparece.

## Sincronizar solo algunas entradas

La hoja **Qué guarda** de un host tiene **Solo las entradas que elija**: toca **Elegir en la Biblioteca**; la Biblioteca se abre en modo selección sin nada elegido (la búsqueda y los filtros funcionan), toca las entradas y luego **Hecho**. Solo esas se sincronizan.

## Lo que viene

Permisos sala por sala en la app, una pantalla de uso para los asistentes de un servidor y presupuestos por servidor.

## Privacidad

Los tokens de inicio de sesión se quedan en el llavero de tu teléfono. El host guarda solo un hash de ellos, y las contraseñas como hashes Argon2id. Las claves de proveedor en un host se sellan como se describe arriba. Tu propio host guarda tus datos en tu máquina; nada va a Vexyline.
