# Salas cifradas

Una sala **cifrada de extremo a extremo** solo se puede leer en los dispositivos de quienes están en ella. Sus mensajes, fotos, archivos y mensajes de voz se cierran en tu dispositivo antes de salir. El host los guarda como ruido, tanto en Vexyline Cloud como en un servidor propio. Nadie que gestione el host puede leerlos, tampoco Vexyline.

```figure:flow
phone | Tu teléfono | El contrato está firmado: nos vemos a las nueve.
host | El host | 9fQxL2vT+aB0kz7WcR1nHq3sYp8uE5mJ4dGt6oVyXi
phone | Su teléfono | El contrato está firmado: nos vemos a las nueve.
```

## Tus claves son tus conjuntos de claves

Tus salas cifradas se abren con las mismas **12 palabras** que tus monederos: tus **conjuntos de claves**, en Ajustes → Privacidad y seguridad → **Cifrado**. No hay nada más que configurar:

```figure:steps
key | Un conjunto de claves crea tus claves | En tu dispositivo, a partir de sus 12 palabras: una clave X25519 y una ML-KEM-768 (poscuántica). El host solo recibe las mitades públicas.
lock | Tu primera sala cifrada usa Main | Si aún no tienes ningún conjunto de claves, se crea Main en ese momento; sus 12 palabras están en Conjuntos de claves, para anotarlas.
words | Cada conjunto de claves abre sus salas | En cada host, por sí solo: no hay que volver a escribir nada.
```

Crear las claves tarda un segundo la primera vez a propósito: esa lentitud hace inútil adivinar palabras.

## Crea una sala cifrada

Nueva sala → elige un host (o abre un servidor) → activa **Cifrado de extremo a extremo**. Se decide al crear la sala; no se puede cambiar después.

- **Una sala tuya**: su nombre también va cifrado. Compártela con menú de la sala → **Código de la sala**.
- **Una sala en un servidor**: sus miembros son todos los que pueden ver la sala. Su nombre sigue visible en el servidor, como los demás nombres de salas; los mensajes y archivos van cifrados.

Una sala cifrada muestra un pequeño **candado** junto a su nombre en la lista.

Con varios conjuntos de claves, elige cuál usa en **Claves de** (Main si no eliges otro).

## Otro dispositivo

En un teléfono nuevo o en la app web, inicia sesión y añade tus 12 palabras en **Conjuntos de claves** → **Traer 12 palabras**. Tus salas cifradas de cada host se abren solas. La parte de cada host en la página de Cifrado dice qué conjunto de claves abre sus salas; si usan palabras que no son ningún conjunto de claves del dispositivo, lo dice y ofrece **Traer 12 palabras**.

## ¿Perdiste las palabras?

Si ningún dispositivo tiene las palabras que usan las salas de un host, elige allí **Empezar de nuevo con claves nuevas**: tu conjunto de claves principal pasa a ser sus claves.

```figure:cards
users | Las salas con otras personas vuelven | En cuanto una de ellas abre la sala, su dispositivo da a tus claves nuevas cada clave de la sala desde que entraste.
lock | Una sala en la que solo estabas tú queda cerrada | Nadie más tiene su clave, así que no se puede volver a abrir.
phone | Tus otros dispositivos necesitan el conjunto de claves | Trae allí una vez las 12 palabras de Main.
```

## Cuando alguien sale

Cuando alguien que podía leer la sala sale de ella, o lo quitan del servidor, el siguiente mensaje espera a que el dispositivo de un miembro cree una **clave nueva de la sala** para quienes quedan. Pasa solo. Quien salió conserva lo que podía leer antes y nunca recibe la clave nueva.

## Qué cambia dentro de una sala cifrada

Nada de lo que se escribe o se dice en la sala va a un proveedor:

- la traducción y la voz a texto funcionan solo en el dispositivo;
- las llamadas no tienen subtítulos;
- los asistentes responden solo con un modelo en el dispositivo; los demás lo dicen;
- un espíritu al que preguntas ve solo tu pregunta, no la conversación;
- las notificaciones dicen solo «Nuevo mensaje cifrado».

## Documentos y entradas de la Biblioteca

Una entrada que envías en una sala cifrada (un documento, una nota, una imagen o un archivo de tu Biblioteca) va completa y sellada como una foto. Su clave viaja dentro del mensaje cifrado. Los demás ven su título y sus primeras líneas; al tocarla se abre en su Biblioteca. Los proyectos y las apps van solo como texto.

Las entradas que vienen de una sala cifrada se quedan en el dispositivo: escritas allí por un asistente, pegadas allí o abiertas desde un mensaje. La sincronización de la Biblioteca nunca las envía a un host, y la sala no ofrece la Biblioteca de un servidor. Un enlace para compartir es la única forma de dejar una copia legible en un host, y el panel del enlace lo avisa.

## Lo que el host sí ve

El host no puede leer los mensajes, los archivos ni el nombre de una sala tuya. Sí ve quién está en la sala, cuándo se envían los mensajes y el tamaño de los mensajes y archivos. Las llamadas van cifradas entre los dispositivos con WebRTC; sus claves se acuerdan a través del host y aún no se comprueban con los códigos de seguridad. En tus dispositivos, los mensajes y archivos abiertos se guardan como los demás: bloquea la app (Bloqueo de la app) si otros usan tu teléfono.

## Código de seguridad

**Tu código de seguridad** (Ajustes → Cifrado) es un código corto hecho con tus claves públicas. En una sala cifrada, **⋯ → Códigos de seguridad** muestra el código de cada miembro tal como TU dispositivo tiene sus claves (con las que sella para él la clave de la sala). Pide a esa persona que te lea el suyo, en persona o en una llamada: los mismos dígitos significan que son sus claves reales y que nadie, ni el host, las cambió por el camino. Dígitos distintos: sus claves se sustituyeron (o creó otras); no compartas secretos ahí hasta saber por qué.

## Conjuntos de claves

Ajustes → Privacidad y seguridad → Cifrado empieza con **Tus conjuntos de claves: salas y billeteras**: conjuntos de 12 palabras guardados en este teléfono. Cada uno dice qué abre: **Salas y monederos**, solo salas, solo monederos o **Sin usar**. **Nuevo conjunto de claves** crea 12 palabras nuevas (se muestran una vez; puedes volver a verlas tras tu PIN o huella), y **Traer 12 palabras** añade las de otro monedero. Toca un juego para ver sus palabras, **Usar para salas y monederos**, **Renombrar** o **Quitar de este teléfono**. **Usar para salas y monederos** cambia el monedero a ese juego y pasa tus salas cifradas de cada host a claves hechas con sus palabras: antes se mueve cada clave de sala que este dispositivo puede leer; las palabras antiguas dejan de abrir tus salas y tus otros dispositivos necesitan las nuevas una vez. Cada conjunto de claves abre sus propias salas por sí solo; en Sala nueva, **Claves de** elige el conjunto que usa una sala cifrada nueva. Debajo, las **Salas cifradas** de cada host dicen qué conjuntos de claves las abren en este dispositivo (si ninguno: **Traer 12 palabras**).

## La parte técnica

```figure:cards
key | X25519 + ML-KEM-768 | La clave de la sala llega a cada miembro envuelta con ambas. Sigue segura mientras cualquiera resista, también frente a futuros ordenadores cuánticos.
shield | XChaCha20-Poly1305 | Sella cada mensaje y archivo. Un byte cambiado se rechaza.
words | scrypt | Convierte tus 12 palabras en la clave que cierra tus claves (N = 2^15, r = 8, p = 1).
```

Las claves usan las bibliotecas auditadas noble. La frase usa la lista de palabras en inglés BIP-39: 128 bits aleatorios más una comprobación. En la app web las claves se guardan en el almacenamiento de ese navegador, no en el llavero de un teléfono.
