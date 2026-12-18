# Servidores MCP

Un **servidor MCP** da a los asistentes herramientas de otro servicio (GitHub, una base de datos, un calendario, tu propio servidor) mediante el Model Context Protocol. Vexyline habla con los servidores por **Streamable HTTP** (una dirección que suele terminar en `/mcp`).

## Añadir un servidor

Ajustes → **Servidores MCP** → **Añadir un servidor MCP**:

- **Nombre**: cómo lo llamáis tú y los asistentes («GitHub»).
- **URL**: la dirección MCP del servidor, por ejemplo `https://example.com/mcp`.
- **Token**: si el servidor lo necesita. Se guarda en el llavero del dispositivo y nunca se muestra a los asistentes. **Enviado como cabecera**: `Authorization` envía `Bearer <token>`; algunos servidores quieren otra cabecera, como `X-API-Key`.
- **Probar** se conecta y lista las herramientas del servidor; aparecen bajo el formulario.

## Qué asistentes pueden usarlo

- **Todos los asistentes**: todos, siempre.
- **Los asistentes que elija**: abre el editor de un asistente → pestaña **Modelo** → **Servidores MCP que puede usar**, y toca los que debe tener.

**Activado** apaga un servidor para todos sin borrarlo.

## Aprobación

**Preguntar antes de una llamada**:

- **Cada llamada**: apruebas cada llamada, con sus argumentos.
- **Solo cambios** (por defecto): las herramientas que el servidor marca como *de solo lectura* se ejecutan al momento; todo lo demás espera tu **Aprobar**.
- **Nunca**: las llamadas se hacen solas. Solo para servidores en los que confías del todo.

Una llamada rechazada nunca se envía, y al asistente se le dice que no la vuelva a intentar.

## Cómo lo usan los asistentes (y lo mantienen barato)

Un asistente solo ve los nombres de los servidores y los **nombres** de sus herramientas. Cuando necesita una, primero lee los parámetros de esa herramienta y luego la llama. La app comprueba los parámetros obligatorios antes de enviar nada, responde desde memoria durante un minuto a la misma llamada de solo lectura, recorta los resultados muy largos (con una nota pidiendo menos) y, tras dos fallos idénticos, le dice al asistente que pare y cambie de rumbo. Las herramientas de los servidores se cargan para un mensaje que menciona **MCP** o el nombre de un servidor; si no, el asistente las carga cuando las necesita.

Los pasos bajo la respuesta muestran cada llamada (**Usando GitHub: search_issues**).
