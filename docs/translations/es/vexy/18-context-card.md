# Lo que recuerda el asistente (tarjeta de contexto)

Antes de que un asistente busque más contexto (combinar lo que sabe, traer contexto de otras salas o revisar tu Biblioteca), primero te muestra una **tarjeta de contexto**.

## Qué muestra la tarjeta

- **Tema**: de qué cree que trata esto.
- **Lo que recuerdo**: los datos más firmes que tiene, con lo seguro que está.
- **Entradas de la Biblioteca que usaría**: por nombre. Si coinciden muchas, dice cuántas.
- **Dudoso**: datos de los que no está seguro, con su antigüedad.
- **En conflicto**: un dato afirmado de dos maneras distintas.

La tarjeta solo la ves tú, y es pequeña a propósito, para no ocupar la sala a la que quiere ayudar. Se construye en tu teléfono: sin peticiones a un proveedor.

También puedes preguntar sin más: «¿qué recuerdas de mí?».

## Datos

Los datos son notas breves de clave y valor con una confianza: qué idiomas hablas, en qué trabajas, cómo te gustan las respuestas. Son distintos de las notas escritas de un asistente y se pueden compartir entre tus asistentes, así no te repites con cada uno.

Un dato que repite otro asistente pasa a confirmado. Una afirmación más segura sustituye a una más débil. Una contradicción se marca como en conflicto. Los datos con fecha de caducidad caducan solos.

## Guardar datos desde una entrada de la Biblioteca

Una entrada que ES contexto estructurado (líneas como `languages.spoken=en,ru,zh|conf:1.0`, o una marcada como documento de esquema, contexto, configuración o datos) se puede convertir en datos. Ocurre al importarla, y también puedes pedirlo: «guarda estos datos en el contexto». La prosa normal nunca se convierte en datos.
