# Solución de problemas

## Un asistente dice «No se pudo generar una respuesta»

Mantén pulsada la respuesta y toca **Información del mensaje** para ver el error. Causas comunes:

- **Clave rechazada (401 o 403).** La clave de API es incorrecta, caducó o no tiene acceso. Abre Ajustes → Proveedores, toca el proveedor, pega la clave otra vez y toca **Enviar un mensaje de prueba**.
- **Modelo no encontrado (404).** El **Id del modelo** está mal escrito o no está disponible para tu cuenta. Toca **Obtener modelos** en los detalles del proveedor y elige uno de la lista.
- **Límite alcanzado o sin saldo (429).** El proveedor se negó por límites o facturación. Revisa tu cuenta en la web del proveedor, o espera y vuelve a intentarlo.
- **No se puede llegar al servidor.** No hay internet o, en un servidor propio, el teléfono no alcanza la **URL base**. Comprueba que el teléfono y el ordenador estén en la misma red y que la dirección incluya el puerto.
- **No hay modelo en el dispositivo.** Nada más respondió y no hay ningún modelo cargado en el teléfono. Descarga uno en Ajustes → **Modelos en este dispositivo**, o añade un proveedor en la nube.

## La prueba funciona pero las salas usan el dispositivo

Revisa **Responde con** en el asistente. **Igual que la app** sigue a **Respuestas del asistente** en Ajustes → Proveedores → **Enrutamiento**; esa fila debe apuntar a tu proveedor.

## Vexy no sabe algo sobre la app

Vexy responde a partir de este manual. Si una pregunta no está cubierta, Vexy debería decirlo en vez de adivinar. **Información del mensaje** → **Qué consultó** muestra qué partes del manual recibió Vexy.

## Se adjuntó un documento pero el asistente no lo usa

Abre el documento en la **Biblioteca**. Si dice que el PDF necesita OCR, es un escaneo sin texto legible y no se indexó. Los PDF con contraseña y los archivos antiguos de Word (.doc) se rechazan; la tarea en **Todas las tareas** explica por qué. Los documentos solo se pueden buscar en la sala donde se adjuntaron, y no cuando **Cuánto recuerda** está en **Sin memoria**.

## No aparecen notas

Las notas necesitan que el asistente tenga categorías en **Recuerda sobre ti**. El modelo escribe las notas después de cada respuesta. Si nada puede escribirlas (ningún modelo en el teléfono ni proveedor), no aparece ninguna.

## La app va lenta en algún sitio

Anota la pantalla y lo que hiciste justo antes, y si sigue lenta después de cerrar y abrir la app. La lentitud que solo aparece tras una sesión larga y desaparece al reiniciar apunta a algo que se acumula. Los desarrolladores la miden con las herramientas de la versión de desarrollo: el **Perf Monitor** del menú de desarrollo, el perfilador de React DevTools y el de Android Studio.

## La app ocupa demasiado espacio

Ajustes → **Datos y almacenamiento** muestra en un gráfico lo que guarda la app — archivos de la Biblioteca, espacios de trabajo, voz generada, modelos en el dispositivo, la caché. **Vaciar caché** libera archivos temporales; los modelos en el dispositivo suelen ser lo más grande y se pueden borrar en **Modelos en el dispositivo**. En Android, **Guardar descargas en** elige la carpeta de todas las descargas (crea una carpeta «Vexyline» en Descargas). En la app de escritorio los archivos y la base de datos (salas, mensajes, el índice de la Biblioteca) se guardan en el disco del ordenador, en la carpeta de datos de la propia app: el espacio libre es el del disco. Cuando la app web o de escritorio no puede guardar (el disco o el almacenamiento del navegador está lleno), lo dice y guarda en cuanto vuelve a haber espacio; hasta entonces, lo que hagas se conserva solo mientras la app siga abierta.

## Lenta justo después de actualizar

Tras una actualización, la app puede necesitar volver a mapear tus espacios de trabajo y la Biblioteca. Espera a que lleves unos segundos con la app abierta sin nada en movimiento, y luego lo hace como tarea en segundo plano (**Actualizando mapas** en Tareas), con pausas entre espacios para que los toques y el desplazamiento sigan fluidos. Se hace una vez por actualización.

## «No se pudo leer el estado guardado de la app»

Si la app se cierra de golpe mientras guarda, su lista guardada de salas, entradas de la Biblioteca y ajustes puede volver dañada. Entonces la app carga la última copia buena que guarda (un aviso lo dice) o — si no hay ninguna — arranca **sin sobrescribir** el estado dañado, y lo dice. Tus mensajes, documentos y archivos se guardan por separado y no se ven afectados. Ajustes → Diagnóstico → **Estado guardado de la app** muestra su tamaño y qué pasó. Un PDF cuyo texto salía con caracteres equivocados (signos chinos en un texto en español) ahora se lee bien: impórtalo otra vez.
