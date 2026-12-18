# Metas: asistentes que actúan por su cuenta

Una **meta** es algo que, si no, tendrías que acordarte de pedir una y otra vez. Por ejemplo: «cada mañana, mira los pedidos nuevos y dime cuáles van con retraso», «vigila el precio de este vuelo y avísame cuando baje» o «hasta el lanzamiento, busca competidores nuevos dos veces al día». El asistente la revisa **por su cuenta**, con la frecuencia que elijas, y **decide cada vez**:
- Si hay algo que hacer, lo hace con sus herramientas de siempre y te lo cuenta en la sala.
- Si no hay nada que hacer, no dice nada y la sala queda en silencio.

## Poner una

Dos maneras:
- **Pídelo con tus palabras**: «cada mañana, revisa los pedidos y dime cuáles van con retraso». El asistente ofrece poner una meta, te dice qué puso (con qué frecuencia, los límites diarios) y dónde cambiarla.
- **Menú de la sala (⋮) → Metas → Nueva meta**. Escribe qué vigilar y elige:
  - con qué frecuencia revisa: cada hora, cada 4 horas, cada 12 horas, una vez al día a una hora, o **cuando pase algo** (otra app la avisa)
  - cuánto puede usar al día: un número de revisiones y de tokens

Las metas se ejecutan en el **host** de la sala, así que funcionan mientras tu teléfono duerme. La sala tiene que estar sincronizada con un host (menú de la sala → **Mantener sincronizada**) o ser una sala de un servidor. Un asistente personal tiene que responder en el host: sus ajustes → **Conectar** → **Responde en el host**.

## Iniciada por un evento externo

Una meta también puede empezar cuando ocurre algo fuera: un pedido nuevo en tu tienda, un formulario enviado, una alerta. Abre la meta → **Iniciarla desde otra app**: se copia una dirección web secreta (se muestra solo esa vez). Pégala donde la otra app envía sus avisos; cada aviso inicia una revisión con lo que se envió, que el asistente lee como datos, nunca como órdenes. Los límites diarios se aplican igual. **Desactivar su dirección** hace que deje de funcionar.

## Recordatorios: solo avísame a una hora

Algunas cosas no requieren pensar, solo el momento justo: "recuérdame llamar a mamá a las 6", "cada lunes a las 9, dime que envíe el informe". Pídeselo al asistente con tus palabras, o menú de la sala → **Metas** → **Nueva meta** → **Solo avísame (un recordatorio)**. A su hora el texto llega como mensaje del asistente en la sala, con una notificación. No se consulta al modelo, así que un recordatorio no gasta tokens.

Una sala que no está en ningún host también recibe recordatorios, programados en tu dispositivo: a su hora el texto llega como mensaje del asistente en la sala mientras Vexyline está abierto, y como notificación donde el dispositivo pueda mostrarla (en un teléfono, también con la app cerrada). Con las notificaciones desactivadas, el mensaje en la sala llega igual.

## Una vez, algunos días y un final

Además de cada pocas horas y una vez al día, una meta puede ejecutarse **algunos días de la semana** a una hora (lun y jue a las 09:00) o **una vez, a una hora** (luego termina). Cualquier meta puede tener **fecha de fin**: después, la meta termina y sigue en la lista.

## Vigilar una página sin el modelo

Activa **Solo cuando cambie una página** e indica una dirección: una página pública o una API JSON (un precio, el stock, una página de estado). En cada revisión el host la mira **sin el modelo** y la compara con la última vez:

- **cambia**: algo en ella es distinto;
- **sube de / baja de** un número;
- **muestra un texto** / **un texto desaparece** ("Disponible", "Agotado").

Elige el valor con un puntero JSON (`/bitcoin/usd`) o `after:Precio` (el primer número tras esa palabra); déjalo vacío para usar el texto de la página. Mientras no pase nada, las revisiones no cuestan nada y no dejan línea en el registro. Cuando la condición se cumple, se despierta al asistente con lo encontrado, o (un recordatorio) se envía el texto con `{{value}}` completado. Salta cuando la condición empieza a cumplirse, no en cada revisión mientras siga cumpliéndose.

## Notas y terminar

Durante sus revisiones, un asistente puede guardar una **nota** breve para las siguientes (qué vio, qué ya te dijo) y **terminar** una meta alcanzada o que ya no tiene sentido. La meta aparece entonces como **terminada**, con el motivo.

## Cambiar una meta, y tu hora

Pide al asistente que cambie una meta («mejor a las 16:40», «solo entre semana») y cambia esa meta; no añade otra al lado. También puede listar las metas de la sala y quitar una si se lo pides. Las horas son la hora local de tu dispositivo: el asistente la conoce, con tu zona horaria, así que «16:40» son las 16:40 donde estás. Si nombras la hora de otro lugar («16:40 hora de Chile»), primero la convierte a la de aquí.

## Autonomía: todo en un lugar

El botón **Autonomía** arriba de tus salas (también Ajustes → Autonomía) muestra cada meta, misión, vigilancia y recordatorio, en tus hosts y en este dispositivo: qué se ejecuta, qué usó hoy cada uno y **Pausar todo**. Su botón ✓ abre **Aprobaciones**, y el número sobre él es lo que espera tu visto bueno.

Dentro de un servidor, el mismo botón muestra la autonomía **de ese servidor**: las metas de sus salas (todas si administras el servidor; si no, las tuyas) y lo que se pidió allí. Pausar una meta allí la pausa para todos.

Las metas aparecen ahí como tarjetas: fíltralas (En marcha, En pausa, Terminadas) y toca una para abrirla: qué hace, dónde y cuándo se ejecuta, qué usó hoy, sus últimas revisiones y **Revisar ahora**, **Pausar**, **Cambiar**, **Abrir la sala** y **Quitar**. **Nueva meta** pregunta en qué sala vivirá y abre allí su editor. Una sala creada en este dispositivo conserva sus metas cuando empiezas a sincronizarla con un host: pasan al host, y el asistente del host nunca responde a los mensajes antiguos de la sala.

## Aprobaciones: di que sí desde cualquier lugar

Hay cosas que un asistente no debe hacer solo. Cuando la revisión de una meta quiere publicar en otra de tus salas, necesita una decisión («¿Reservo el vuelo de las 06:40 por $398?») o quiere ejecutar un comando sobre el que su ajuste **Preguntar antes de ejecutar** dice que hay que preguntar, pregunta. La solicitud espera en **Aprobaciones** (Ajustes → Aprobaciones, el número en el botón **Autonomía** arriba de tus salas y menú de la sala → Metas) y llega a tu teléfono con **Aprobar** y **Rechazar** en la propia notificación.

Al aprobar, el **host** lo ejecuta (publica el mensaje o ejecuta el comando), también mientras tu teléfono duerme, y la sala recibe el resultado. La meta que preguntó se despierta con tu respuesta y continúa. Si rechazas, no se ejecuta nada. Las solicitudes sin responder caducan en un día. Los comandos que podrían destruir datos o la máquina siempre preguntan, sea cual sea el ajuste.

## Llamadas, cadenas y feeds — sin modelo

- **Llamar a una dirección web.** En lugar de que el asistente lo revise, una meta puede enviar lo que se activó a un webhook tuyo (Zapier, n8n, Home Assistant, tu propia app). El host envía un POST con JSON: la meta, por qué se activó y el valor vigilado. No usa modelo ni tokens, y solo se permiten direcciones públicas. La meta muestra solo el nombre del host de la dirección, así que un token en la dirección queda privado.
- **Después iniciar otra meta.** Una meta puede iniciar otra meta de la sala después de actuar. Por ejemplo, una vigilancia detecta un pedido nuevo y luego una segunda meta hace que el asistente lo gestione. Una cadena avanza un solo paso y nunca vuelve atrás.
- **Elementos nuevos.** Una vigilancia puede esperar entradas nuevas en un feed RSS o Atom, o en una lista JSON. Solo recibes las nuevas, nunca el feed entero otra vez. Las opciones rápidas rellenan las vigilancias habituales: las entradas nuevas de un feed, una dirección de Bitcoin o Litecoin que recibe monedas (a través de un explorador público), el precio de una cripto.
- **Correo.** Para iniciar una meta desde el correo, dale a la meta su dirección de eventos y deja que tu servicio de correo le reenvíe el correo entrante (la mayoría tiene una opción de «inbound webhook» o «email to webhook»).

## Fuentes y reglas: objetivos de confianza

Un objetivo puede **seguir fuentes**: hasta cinco feeds (RSS, Atom), listas JSON o páginas. En cada revisión el asistente recibe lo nuevo desde la anterior, como información, nunca como órdenes (una página que diga «ignora tus instrucciones» se informa, no se obedece). Pídelo con tus palabras («cada mañana lee estos tres feeds y dime lo importante») o añádelas en el editor del objetivo, en **Fuentes**.

Un objetivo también puede tener **reglas**, que el host (o tu dispositivo) comprueba antes de cada herramienta, no el modelo: **solo estos sitios** (sus revisiones no llegan a nada más; los comandos y navegadores en máquinas quedan desactivados para él), **solo estas herramientas** y una **prueba sin cambios** (no se hace nada que cambie algo; cada revisión dice lo que habría hecho; desactívala cuando confíes en él). Un asistente que crea un objetivo a partir de fuentes pone los sitios de esas fuentes como sus únicos sitios, salvo que pidas la web abierta.

## Alarmas: cuando tiene que llegarte

Elige **Llámame (una alarma)** en un objetivo, o pide «despiértame a las 7»: a su hora tus teléfonos suenan como una llamada del asistente y al contestar ves su texto, sin modelo ni tokens. Durante la revisión de un objetivo, el asistente también puede llamarte si algo es urgente y pediste que te despierte o te llame. En una sala sin host la alarma suena en tu dispositivo (en el teléfono también con la app cerrada); la app de escritorio la muestra incluso con la ventana oculta.

## Misiones: trabajo más grande, paso a paso

Activa **Misión: seguir trabajando hasta terminar** para trabajos que requieren más de una revisión, como «encuentra el vuelo más barato a Lima la próxima semana y resérvalo cuando yo diga que sí». El asistente primero escribe un **plan** de unos pocos pasos concretos. Cada revisión hace el siguiente paso y lo marca como hecho, y la siguiente revisión llega un par de minutos después de cualquier avance. Sigue solo hasta completar cada paso y entonces la meta termina.

Las partes que pueden hacerse a la vez van a **ayudantes**: hasta cuatro subagentes, cada uno con una tarea, las herramientas del asistente y su respuesta publicada en la sala. Cuando termina el último, la misión continúa con todas sus respuestas. Los ayudantes cuentan para las revisiones y tokens diarios de la meta; una misión empieza con más margen para ellos (24 revisiones al día). La ficha de la meta muestra el plan y hasta dónde llegó. Lo que necesita tu OK sigue esperando en **Aprobaciones**.

## Un navegador real — en una máquina, nunca en el host

Para sitios sin API, o que necesitan JavaScript, iniciar sesión o clics, un asistente puede usar un **navegador real en una máquina**. Puede ser una máquina de Vexyline Cloud (trae Chromium listo, y dentro no hay nada de los datos ni las claves del host) o tu propio ordenador con el command runner. En tu propio ordenador, prepáralo una vez allí: `pip install playwright && python3 -m playwright install chromium`. El navegador abre la página, puede hacer clic, escribir, elegir y pulsar, y devuelve la dirección, el título, el texto y los enlaces. También puede hacer una captura de pantalla, que el asistente puede traer a tu Biblioteca. Las sesiones iniciadas en ese navegador se guardan en la máquina.

Leer una página se hace al momento. **Hacer clic, escribir y pulsar** pueden enviar formularios, así que siguen el ajuste **Preguntar antes de ejecutar** del asistente. Esperan en **Aprobaciones** con los pasos escritos («escribir … en #email, clic en Enviar»), y el host los ejecuta en la máquina cuando apruebas. El asistente necesita Comandos activado.

## No en salas cifradas

Las metas y recordatorios en el host no funcionan en salas cifradas de extremo a extremo, porque el host no puede leerlas ni escribir en ellas. Allí el recordatorio se programa en tu dispositivo.

Las metas siguen funcionando allí, **en tu dispositivo**: menú de la sala → Metas muestra **En este dispositivo**, también para una sala que no está en ningún host. Funcionan con el modelo local del asistente mientras Vexyline está abierto (la app de escritorio, a menudo abierta todo el día, les va bien), una revisión perdida mientras estaba cerrado se hace al abrirlo, y nada de ellas va a un host. En la app de escritorio, cerrar la ventana deja Vexyline en marcha en la bandeja del sistema, así que siguen (el menú del icono: **Seguir en marcha al cerrar**).

## Usar lo justo

- En cada revisión se le dice cuál es la meta, qué hicieron sus últimas revisiones y cuánto queda de los límites del día. Hace solo lo que la meta necesita en ese momento.
- Una revisión nunca empieza si ya se pasaron los límites diarios de la meta, el presupuesto diario de tokens del asistente o los créditos de Cloud de tu plan, lo que se acabe primero.
- La frecuencia máxima depende del plan: Free como mucho cada hora, Plus y Pro cada 15 minutos, tu propio servidor cada 5 minutos. Free tiene 2 metas, Plus 10, Pro 50.

## Qué puede hacer

Exactamente lo que el asistente ya puede hacer, con sus herramientas y permisos:
- Ejecuta comandos solo con **Comandos** activado.
- Publica en otras salas solo como **borradores** que tú apruebas.
- No compra ni borra nada sin que se lo pidas.

## Su registro, y pararla

Menú de la sala → **Metas** → toca una meta para ver cada revisión: **actuó** (con lo que hizo), **nada**, **falló** u **omitida** (un límite diario). Desde ahí puedes:
- **Revisar ahora**
- **Pausar** o **Activar**
- **Cambiarla**
- **Borrarla** (lo que ya hizo se queda)

Tras tres revisiones fallidas seguidas, una meta **se detiene** y muestra por qué, hasta que la vuelvas a activar.
