# Privacidad

Vexyline está hecho para que el teléfono haga el trabajo y la nube se use solo cuando tú lo eliges.

## Qué se queda en el dispositivo

Las salas, las notas sobre ti, la biblioteca, el índice de búsqueda y los modelos en el dispositivo se guardan en tu teléfono.

## Qué sale del dispositivo

El texto se envía a un proveedor en la nube solo si añadiste ese proveedor y lo asignaste a una tarea, ya sea para toda la app en **Enrutamiento** o para un asistente en **Responde con**. La petición contiene lo que el asistente necesita en ese turno: sus instrucciones, la parte relevante de la sala, los pasajes consultados y las notas. **Información del mensaje** muestra exactamente lo que se envió.

## Salas cifradas (de extremo a extremo)

Una sala puede ir **cifrada de extremo a extremo**: solo se lee en los dispositivos de sus miembros, en Vexyline Cloud y en un servidor propio. Las claves se quedan en tus dispositivos; 12 palabras las llevan a uno nuevo. Todo sobre esto: [Salas cifradas](29-encryption.md).

## Claves de API

Las claves se guardan en el llavero del dispositivo, nunca en los datos de la app, y se envían solo al proveedor al que pertenecen. Quitar un proveedor borra su clave.

## Borrar

Borrar una nota, un mensaje o una entrada de la biblioteca la borra. Los registros de respuestas anteriores apuntan a lo que usaron en vez de guardar copias, así que muestran **borrado** en lugar del contenido.

## Contraseñas y secretos

Ajustes → Seguridad y privacidad → **Contraseñas y secretos**: el PIN de la app y los **Secretos** — tokens para servicios que la app no trae como proveedor (por ejemplo `CIVITAI_API_KEY`, `RUNPOD_API_KEY`). Se nombran como variables de entorno, se guardan en el llavero del teléfono y no se vuelven a mostrar después de guardarlos. Las claves de los proveedores de IA quedan con su proveedor (Inteligencia → Proveedores).
