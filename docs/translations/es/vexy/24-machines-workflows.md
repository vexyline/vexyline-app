# Tus máquinas y flujos de trabajo

Un asistente con **Comandos** activado puede ejecutar comandos en tus ordenadores mediante un **ejecutor de comandos**, un pequeño programa que inicias en cada máquina. Apruebas cada comando (o un flujo de trabajo entero de una vez) antes de que se ejecute nada.

## Añadir otro PC (por ejemplo un PC con Arch Linux)

1. Pon `vexyline-runner/runner.py` del repositorio vexyline-tools (https://github.com/vexyline/vexyline-tools) en el PC.
2. Ejecútalo **como el usuario con el que debe actuar**: solo puede hacer lo que ese usuario puede. Para un usuario aparte, p. ej. `assistant`:
   `sudo -iu assistant python3 runner.py --token <un token largo y aleatorio>`
   Para que arranque con la sesión de ese usuario, conviértelo en un servicio de usuario (`~/.config/systemd/user/vexy-runner.service` y luego `systemctl --user enable --now vexy-runner`).
3. En la app: Ajustes → Proveedores → **Máquinas** → **Añadir una máquina**. Dale un nombre corto (p. ej. `arch`), la dirección del PC (`192.168.1.20`, `192.168.1.20:8765`, `mipc.local` o un dominio sirven) y el token. **Probar** se conecta al ejecutor y muestra con qué usuario y sistema funciona, y si la sincronización de espacios de trabajo está disponible.
4. Activa **Comandos** en el asistente que deba usarla. Con varias máquinas, el asistente nombra la que quiere (`arch`); ves la máquina en cada tarjeta de aprobación.

Los comandos con `sudo` solo funcionan sin pedir contraseña (`sudo -n`), y solo para lo que hayas permitido a ese usuario en `sudoers`: mantén esa lista corta.

## Flujos de trabajo

Un flujo de trabajo es una rutina guardada: una entrada de la Biblioteca escrita en Markdown sencillo, que puedes leer y editar.

```
# Actualizar el PC Arch
Machine: arch
Stop on failure: yes

## 1. Comprobar el espacio libre
    df -h /
## 2. Actualizar paquetes
    sudo -n pacman -Syu --noconfirm
```

(el comando de cada paso va en un bloque ```sh)

Pide a un asistente que **ejecute** un flujo de trabajo: recibes una tarjeta con todos los comandos; tras aprobarla, los pasos se ejecutan en orden, parando en el primero que falle, y el asistente te cuenta qué hizo cada uno. Pídele que **guarde** una rutina que acaba de resolver («guarda estos pasos como flujo de trabajo») y crea uno con los comandos que funcionaron.

## Espacios de trabajo: el código en tu teléfono, la ejecución en tu máquina

Sube un proyecto como **.zip** en una conversación: se convierte en un **espacio de trabajo** en la Biblioteca y su código se mapea (archivos, funciones, cómo se llaman entre sí). Las ediciones de código se hacen **en el espacio de trabajo de tu teléfono**, y el espacio guarda su historial.

Abre la entrada del espacio de trabajo para:
- **Sincronizar con <máquina>** (el botón con el nombre de la máquina), en ambos sentidos: los archivos creados o cambiados **en la máquina** desde la última sincronización vuelven primero al teléfono (registrados en el Historial, para poder deshacerlos; los resultados de compilación, las dependencias y `.git` se quedan allí), y luego salen los cambios del teléfono (allí solo se borran archivos que puso el teléfono). Un archivo cambiado en ambos lados conserva la versión del teléfono, y la de la máquina se guarda al lado como `<archivo>.machine`. Los asistentes que trabajan en la máquina sincronizan igual, así que su trabajo aparece en el espacio del teléfono.
- **README**: un espacio con un `README.md` lo muestra arriba, renderizado.
- **Archivos** e **Historial** son cabeceras que se pliegan al tocarlas: Archivos empieza abierto, Historial cerrado (se lee al abrirlo). Un archivo `.md` se abre **Renderizado**, con **Texto** para su fuente.
- **Punto de control**: marca este momento; tú (o un asistente, tras preguntarte) podéis volver a él.
- **Historial**: cada lote de ediciones de código (por respuesta, por paso de flujo, por descarga), con un botón para revertirlo. Revertir nunca sobrescribe un archivo editado después; revertir una reversión recupera las ediciones.

## Una tarea de programación en tu máquina (sin el teléfono)

Una tarea de programación larga puede ejecutarse sola en un ordenador, con el mismo motor que usa la app: en esa máquina, desde la carpeta del código de Vexyline, ejecuta

`node server/agent-worker/run.mjs --dir ruta/al/proyecto --task "qué hacer" --provider openai --model gpt-4.1 --key-env OPENAI_API_KEY`

(`--allow-shell` le deja pasar tus pruebas y compilar; `--continue` retoma una tarea desde su plan guardado; las claves se leen de la variable de entorno que nombres, nunca se escriben en la línea de comandos).

## Un flujo por rutina

Para cambiar un flujo de trabajo, el asistente lo edita en su sitio (sus pasos, un paso, su título, su disparador o sus entradas): no crea otro con el mismo nombre. Una rutina que aprobaste debe aprobarse otra vez tras un cambio.

## Ejecutar cosas sin máquina

Los pasos escritos en `js` o `python` se ejecutan **dentro de la app** (un entorno aislado), incluso sin conexión para JavaScript. Python se descarga una vez la primera vez. Necesita la versión de la app que incluye el entorno aislado (`react-native-webview`).

## Los pasos de un flujo, completos

Bajo cada título `## paso` puedes añadir:
- `> target: arch` o `> target: sandbox`: dónde se ejecuta (por defecto: sh → la máquina, js/python → la app)
- `> on failure: continue` o `> on failure: retry 2`
- `> timeout: 300` (segundos)
- `> action: sync push` o `> action: sync pull src/main.py`: en lugar de código
- `{{prev.stdout}}` en un comando: la salida del paso anterior
- `> capability: image-generation` con las entradas en un bloque ```json: el paso hace lo que puede hacer un asistente, en la app (por ejemplo una imagen a partir de referencias). Su salida es el registro completo: id de la petición, modelo, las referencias usadas, el id y la carpeta de la imagen nueva. Una imagen hecha así es una **candidata**: solo tú puedes aprobarla.

Y arriba: `Workspace: mi-app` y `Trigger: every 6h` / `daily 09:00` / `after sync`.

## Rutinas: flujos que se ejecutan solos

Abre un flujo con disparador y activa **Ejecutar solo**. Eso aprueba **estos pasos exactos**: si el flujo cambia en lo que sea, deja de ejecutarse solo hasta que lo apruebes otra vez. Los asistentes pueden escribir flujos y pedir ejecutarlos, pero solo tú puedes hacer que uno se ejecute solo. Las rutinas se ejecutan mientras la app está abierta. Para algo que un asistente revise por su cuenta también con el teléfono apagado, usa una **meta** (Menú de la sala → Metas).

## Scripts y flujos sin máquina

Cualquier asistente puede escribir scripts y flujos que se ejecutan **dentro de la app**, sin activar Comandos. Pide por ejemplo: *«crea un espacio de trabajo con un script que genere un valor y otro que lo use, y luego un flujo que ejecute ambos»*. Crea los archivos (python puede hacer `import` del otro archivo; JavaScript puede usar `require()`), y el segundo paso recibe la salida del primero. Solo los pasos que se ejecutan en una **máquina** necesitan Comandos activado para ese asistente.
