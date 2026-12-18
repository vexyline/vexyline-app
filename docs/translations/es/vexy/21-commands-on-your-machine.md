# Ejecutar comandos en tu ordenador

Los asistentes pueden ejecutar comandos en un ordenador tuyo (revisar un proyecto, pasar pruebas o un script) mediante un pequeño programa llamado **ejecutor de comandos**. Apruebas cada comando antes de que se ejecute.

## Preparar el ejecutor

1. En el ordenador, crea un usuario aparte para él (recomendado), para que los asistentes solo lleguen a lo que puede ese usuario.
2. Consigue el runner en el repositorio **vexyline-tools** — `git clone https://github.com/vexyline/vexyline-tools` (o descarga `vexyline-runner/runner.py` de https://github.com/vexyline/vexyline-tools) — e inícialo como ese usuario:
   `python3 runner.py --token <un secreto largo y aleatorio> --cwd <carpeta> --port 8765`
   Sin token no arranca. Añade `--readonly` para permitir solo comandos de lectura, o `--allow <archivo>` con patrones de comandos permitidos. La terminal muestra cada comando y su salida mientras se ejecuta (con los secretos ocultos); añade `--quiet` para mostrar solo los comandos.
3. En la app: Ajustes → **Proveedores** → **Añadir un proveedor** → **Ejecutor de comandos**. Escribe `http://<la dirección del ordenador en tu wifi>:8765` y el token como clave, y toca **Comprobar la conexión**: muestra el usuario y el ordenador.

## Dejar que un asistente lo use

Abre los ajustes del asistente y activa la etiqueta **Comandos** en Responde con. Está desactivada por defecto.

## Aprobar comandos

Cuando el asistente quiere ejecutar algo, aparece en la sala una tarjeta con el ordenador, la carpeta y el comando exacto. Nada se ejecuta hasta que tocas **Aprobar y ejecutar**. **Denegar** hace que nunca llegue al ordenador; una tarjeta sin responder caduca a los pocos minutos y cuenta como denegada. El resultado (código de salida y salida) vuelve al asistente y aparece en sus pasos.

## Seguridad

El ejecutor funciona en tu red local por HTTP simple, protegido por el token. Se ejecuta como el usuario que lo inició, así que dale a ese usuario solo lo que deba tocar. Cada comando queda registrado en el ordenador.

## Con qué frecuencia pregunta

En el editor del asistente, con **Comandos** activado, elige **Preguntar antes de ejecutar un comando**:

- **Cada comando** (por defecto): cada uno espera a Aprobar.
- **Solo los arriesgados**: los comandos de solo lectura (`ls`, `git status`, `cat`, pruebas) se ejecutan al momento; todo lo que borra, mueve, instala, sube, escribe archivos, cambia permisos o envía datos te espera.
- **Nunca**: el asistente ejecuta comandos y scripts por su cuenta.

En cualquier modo, los comandos que podrían borrar un disco o tu carpeta personal, formatear una unidad, apagar la máquina o pasar una descarga a una shell **siempre preguntan**. Cada resultado dice si se aprobó o se ejecutó sin preguntar. Detener la respuesta retira al instante una aprobación pendiente.
