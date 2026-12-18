# Monedero

La pestaña **Monedero** guarda tus monederos de Solana, Ethereum, BNB Smart Chain, Monero y Wownero, y tokens como USDC y USDT. Todos salen de 12 palabras: al principio, tu frase de recuperación, las mismas palabras que protegen tus salas cifradas. No necesitas otra cuenta ni otra contraseña. Solo tú tienes las claves: Vexyline nunca las ve, y no puede mover ni recuperar lo que hay en tus monederos.

```figure:cards
key | Un solo juego de 12 palabras | Las palabras que recibiste al configurar el cifrado también abren tus monederos. Se quedan en el llavero de este teléfono.
shield | Tus claves, no las nuestras | Cada clave se crea en el teléfono a partir de las palabras, cuando hace falta. Nada de ellas va a un servidor.
phone | Los mismos fondos en otras apps | Escribe las palabras en Phantom, MetaMask o Cake Wallet (Monero, como BIP39) y aparecen los mismos fondos.
```

## Abre tus monederos

- **Primero un PIN de bloqueo**: los monederos solo se abren con uno (Ajustes → Privacidad → **Bloqueo de la app**). Sin él, la pestaña Monedero muestra **Poner un PIN**; si quitas el PIN, los monederos se cierran hasta que pongas otro.
- **Configura el cifrado aquí** (Ajustes → Privacidad y seguridad → Cifrado): tus monederos quedan listos al instante.
- **Ya tienes tus palabras**: Monedero → **Usar mis 12 palabras** y escríbelas.
- **Palabras nuevas solo para monederos**: Ajustes → Privacidad y seguridad → Cifrado → **Juegos de claves** → **Nuevo juego de claves**.

El monedero se abre al instante: se dibuja con las direcciones guardadas en el teléfono y los saldos aparecen a medida que llegan.

## Monedas y tokens

La barra bajo el título funciona como las carpetas de la Biblioteca. Toca una moneda para abrirla; toca **+** para añadir más:

- **Bitcoin y Litecoin**: están desde el principio, cada uno con una dirección SegWit nativa (bc1q…, ltc1q…).
- **Ethereum**: también está desde el principio, justo después de Bitcoin. **BNB Smart Chain** se añade con **+**; las dos comparten una dirección (la que MetaMask muestra para tus palabras).
- **Tokens**: USDC y USDT en Solana, Ethereum y BNB Smart Chain, con las direcciones que publican sus emisores.
- **Tu propio token**: elige la red y pega la dirección del token. Sus decimales se leen de la red. Cualquiera puede crear un token con cualquier nombre: añade solo direcciones de quienes hacen el token.

El icono de **búsqueda** en la cabecera encuentra una moneda o un token por nombre, símbolo o red, también los que aún puedes añadir. **…** → **Ocultar** quita de la barra una moneda añadida; sus fondos se quedan donde están.

## Lo que tienes

**Lo que tienes** muestra su valor en dólares y el cambio en 24 horas (precios de CoinGecko: solo se envía el nombre de la moneda, nunca tu dirección). Tócalo para abrir el gráfico del precio en **1D**, **1W**, **1M** o **1Y**; toca la línea para ver la fecha, la hora y el valor en ese punto. El precio de Wownero viene de Neroswap (el precio ponderado por volumen de los mercados que cuenta).

## Recibir

Toca **Recibir**. Muestra un código QR con la marca de Vexyline y la dirección, con **Copiar** y **Compartir**. Envía a esa dirección solo esa moneda, en esa red. Un token llega a la dirección de su red (USDC en Solana, a tu dirección de Solana).

En Monero y Wownero, **Nueva dirección** da una dirección nueva (una subdirección) cuando quieras, y **Para una sala** da a una sala la suya, eligiéndola entre tus salas con un buscador. Así los pagos a distintas salas no se pueden vincular entre sí. Una sala conserva su dirección. Las direcciones se numeran en orden, así cualquier monedero que restaure tus palabras las encuentra.

## Enviar

En Solana, Ethereum y BNB Smart Chain, para monedas y tokens: **Enviar** → pega o escanea la dirección → monto (**Máx.** deja la comisión de la red) → **Revisar** → **Enviar ahora** → confirma que eres tú. Un pago enviado no se puede deshacer.

- **Comisión de la red**: Lenta, Normal o Rápida, cada una con su precio en la moneda de la red antes de enviar. En Ethereum y BNB, Rápida paga como mucho un 35 % sobre el precio de la red; en Solana el extra tiene un tope de 0,0005 SOL.
- Un token necesita un poco de la moneda de su red para la comisión (SOL, ETH o BNB): la comisión siempre se paga en esa moneda, nunca en el token. Si falta, el mensaje lo dice completo.
- Si pegas la dirección de este mismo monedero, te lo dice.
- En Solana, si quien recibe nunca tuvo ese token, se crea una cuenta para él: unos 0,002 SOL, una vez.
- Una solicitud de pago (un código QR de una tienda, o el cobro propio de Vexyline) completa la dirección, el monto y el token, y su referencia viaja con el pago para que la tienda lo encuentre.

## Monero y Wownero

Tu teléfono (o navegador) encuentra tu Monero y tu Wownero por sí mismo: lee la cadena con tu clave de visualización —desde el momento en que se creó aquí el juego de claves (antes no pudo llegar nada), o 2 días antes para juegos de claves de versiones anteriores o escritos a mano (pagos más antiguos: **Recorrer desde**)— y muestra **Recorriendo la cadena… %** bajo el saldo hasta que queda **Al día · bloque …**. Mientras el Monedero está abierto busca bloques nuevos cada 20 segundos, y el saldo y la Actividad se actualizan solos. Si un recorrido se detiene, la línea dice por qué: tócala para reintentar. No necesitas un nodo propio: tu host usa nodos públicos y lee los bloques de a un par de cientos. Un pago a ti aparece en cuanto está en la mempool (**en la mempool**, contado como en camino), y luego **confirmando (1/10)**, etc. Un nuevo **Recorrer desde** toma el control al instante: el recorrido en curso se detiene. Mientras recorre, la línea muestra los bloques que faltan y, cuando conoce su velocidad, cuánto tardará más o menos; debajo, desde qué bloque empezó y cuánto tardó el último paso. Si el nodo va lento, la línea cuenta los segundos de espera, dice qué hace tu host (pedir al nodo, descargar —cuántos MB— o comprobar los bloques) y por qué falló el último intento. Si parece atascado, **… → Recorrer desde → Probar la conexión** muestra cómo responde cada nodo que usa tu host, pregunta a cada nodo su altura en conexiones nuevas (los servidores detrás de una misma dirección que no van al día aparecen como «las alturas difieren», la causa habitual de que el recorrido se frene cerca de la cima), prueba el camino real del recorrido cerca de la cima, mide el recorrido de este dispositivo, y **Copiar el informe** lo deja en el portapapeles para enviarlo. **Comprobar un pago** (en la misma página): pega el ID de transacción de un pago; tu dispositivo calcula con tu clave de vista si es tuyo, cuánto y en qué bloque, y **Recorrer desde ese bloque** lo encuentra. Si dice que no es de este monedero, fue a una dirección de otro juego de claves o a otro monedero.

- **Saldo**: todo lo que llegó. Lo que llegó en los últimos bloques (10 en Monero, 4 en Wownero: unos 20 minutos en ambos) aparece como en camino: se puede gastar después.
- **Enviar**: los mismos pasos que en otras monedas. El pago se construye y se firma en tu dispositivo al tocar **Revisar** (el botón dice qué está haciendo: leer la cadena, pedir la comisión, elegir las salidas con las que se mezcla), así la comisión que ves es exacta; solo sale cuando confirmas. Si un paso falla, la línea roja dice cuál y por qué. **Máx.** envía todo lo que se puede gastar, menos la comisión exacta.
- **… → Recorrer desde un bloque o una fecha**: para un monedero que recibió dinero antes de configurarse aquí: el último mes, 6 meses, un año, el día que escribas o un número de bloque (la "altura de restauración" de otro monedero). La página muestra la altura actual de la cadena. Más atrás tarda más (un año son unos 260 000 bloques de Monero, 105 000 de Wownero).
- En un navegador necesitan tu host de Vexyline conectado (sus nodos rechazan las páginas web). Los navegadores no tienen "deslizar hacia abajo": usa el botón de actualizar arriba.

Wownero sigue sus propias reglas —anillos de 22, bloques de cinco minutos, su propia cabecera de bloque y sus prefijos de dirección— y el motor de Vexyline para él es el de Monero adaptado exactamente a esas reglas.

## Bitcoin y Litecoin

Direcciones SegWit nativas (bc1q…, ltc1q…): las mismas que BlueWallet, Sparrow y Electrum (Bitcoin), y Electrum-LTC, Trust y Exodus (Litecoin) muestran para tus 12 palabras. Cada moneda usa una dirección; el cambio de un pago vuelve a ella.

- **Saldo y actividad**: se leen de mempool.space (Bitcoin, y luego blockstream.info) y de litecoinspace.org. Lo que aún no está en un bloque aparece como pendiente. Si la app no los alcanza, tu host de Vexyline lo pide por ella.
- **Enviar**: el pago se arma y se firma en tu dispositivo al tocar **Revisar**, a cada velocidad (Lenta, Normal, Rápida según las tarifas actuales de la red), así que la comisión que ves es exacta. **Máx.** envía todo, menos la comisión. Solo el pago firmado sale del dispositivo.
- **Clave de la cuenta (xpub)**: en Bitcoin o Litecoin, **⋯ → Dirección y claves** muestra la dirección y la clave de la cuenta (m/84'/0'/0' para Bitcoin, m/84'/2'/0' para Litecoin) como **zpub** (Sparrow, BlueWallet, Electrum, Electrum-LTC), **xpub** (la misma clave, para los servicios que piden una) y **descriptor** (Bitcoin Core, Litecoin Core). No puede mover fondos, pero quien la tenga ve todos los pagos de la cuenta.
- **Toda la cuenta**: la cartera encuentra cada dirección usada de la cuenta —como las demás carteras, hasta 20 sin usar seguidas—, así que los pagos a otras direcciones suyas están en el saldo y la actividad, y se pueden enviar. Así la clave de la cuenta sirve para cobrar en otros sitios: pégala en el cobro de Vexyline (`PAY_BTC_XPUB` / `PAY_LTC_XPUB`) o en un servicio de pagos, y lo que reciban aparece aquí. El cobro nunca usa la primera dirección (la que muestra esta cartera) y un pago anterior a una factura nunca cuenta para ella.

## Actividad

Cada moneda y token tiene su actividad: recibido, enviado, fallido, con el monto y la hora. Toca una línea para abrirla —el ID de la transacción, la otra parte y la comisión, cada uno se puede copiar— y **Verla en el explorador**. Solana y sus tokens vienen de la red; los tokens de Ethereum y BNB se leen de la red y se guardan en este teléfono (**Anteriores** lee más atrás); ETH viene del índice público de Blockscout, con **Anteriores** para más. Para BNB y otras redes, añade la API de un explorador en **… → Redes y nodos** (cualquier dirección compatible con Etherscan con tu clave, por ejemplo la de BscScan) y aparece todo lo recibido y enviado; sin ella, aparece lo que enviaste desde aquí. Monero viene del propio recorrido de tu dispositivo.

## Más (…)

- **Claves públicas** (Monero, Wownero): la dirección, la clave pública de gasto y la clave pública de visualización, que se pueden compartir. La clave privada de visualización, después de confirmar que eres tú, permite a un monedero de solo lectura ver lo que entra sin gastarlo. Las demás monedas muestran sus direcciones.
- **Mostrar la frase de recuperación**: las 12 palabras se abren en Cifrado → Juegos de claves. En Monero y Wownero eliges: **12 palabras** (todos los monederos del juego de claves) o **25 palabras** (la semilla propia de esa moneda, en la hoja).
- **Juego de claves**: qué 12 palabras usa el monedero. Cada juego de claves son sus propios monederos: otras direcciones, otros fondos.
- **Redes y nodos**: el nodo de cada red, si responde, y **Usar mi nodo** para el tuyo. En redes EVM, también la **API del explorador** que llena la actividad.
- **Recorrer desde una fecha** (Monero): ver arriba.
- **Quitar de este teléfono**: borra las palabras del juego de claves solo de este teléfono. Los fondos se quedan donde están, y las palabras los traen de vuelta.

## Confirma que eres tú

Mostrar palabras o claves, y enviar dinero, piden confirmación antes, en la misma hoja: tu huella o tu cara, o el PIN del bloqueo de la app en el teclado numérico de ahí (no se abre el teclado del teléfono).

## Nodos

La app consulta nodos públicos por defecto: PublicNode para Solana, Ethereum y BNB Smart Chain (el de la Fundación Solana rechaza los navegadores web, así que queda solo de respaldo), el nodo de Cake Wallet para Monero y el nodo del proyecto Wownero (node.wownero.org). Un nodo ve tu dirección IP y qué direcciones consultas; tu propio nodo solo te ve a ti. En un navegador, el nodo debe permitir que las páginas web le pregunten; los nodos de Monero no lo permiten, así que la web lee Monero a través de tu host de Vexyline. En un teléfono con tu propio nodo de Monero, el teléfono le pregunta directamente.

Tu propio nodo de Monero o Wownero: en un navegador tu host le pregunta por ti (una página web no puede), y la fila de Redes dice si respondió, y por qué no si no lo hizo (mientras tanto se usa el predeterminado). Un nodo de la otra red —un nodo de Wownero puesto como tu nodo de Monero— se rechaza con ese motivo (haría ilegible cada bloque). Cuando los puntos públicos de Solana se niegan a dar saldos de tokens (USDT, USDC), tu host los pide. Cuando no se alcanza una red, aparece un botón **Reintentar** bajo el saldo.

**Añadir una red** (en Redes y nodos) añade cualquier red EVM, como en MetaMask: su nombre, la dirección del nodo, el ID de cadena, el símbolo de la moneda y (opcional) el explorador. La app pregunta antes al nodo su ID de cadena y rechaza un nodo que responde por otra cadena. Luego su moneda aparece en **+**, y sus tokens se pueden añadir por dirección.

## El mismo monedero en otras apps

```figure:steps
key | Solana | En Phantom, Solflare o Backpack: importa con las 12 palabras. La primera cuenta es la tuya (m/44'/501'/0'/0').
layers | Ethereum, BNB | En MetaMask, Rabby o Trust: importa con las 12 palabras. La primera cuenta es la tuya (m/44'/60'/0'/0/0).
lock | Monero | En Cake Wallet: Restaurar → Monero → BIP39 (12 palabras). En Feather o Monero GUI: … → Mostrar la frase de recuperación → 25 palabras.
words | Wownero | En un monedero de Wownero: … → Mostrar la frase de recuperación → 25 palabras.
key | Bitcoin | En BlueWallet, Sparrow o Electrum: importa las 12 palabras como monedero SegWit nativo (BIP84).
key | Litecoin | En Electrum-LTC, Trust o Exodus: importa las 12 palabras (SegWit nativo, m/84'/2'/0').
```

Cuando un monedero pida una **altura de restauración**, elige una fecha anterior a tu primer pago. Antes siempre es seguro, solo más lento.

## Mantenlas a salvo

- Quien tenga tus 12 palabras puede llevarse lo que hay en tus monederos. Nunca las escribas en una página web ni se las envíes a nadie. El soporte de Vexyline nunca te las pedirá.

## De dónde salen las claves

Las claves de tus monederos siguen estándares abiertos: BIP-39 convierte las palabras en una semilla; SLIP-10 y BIP-32 crean a partir de ella la clave de cada moneda.

| Moneda | Ruta | Igual que |
| --- | --- | --- |
| Solana | m/44'/501'/0'/0' | Phantom, Solflare, Backpack |
| Ethereum, BNB Smart Chain | m/44'/60'/0'/0/0 | MetaMask, Rabby, Trust |
| Monero | m/44'/128'/0'/0/0, luego sc_reduce32 | Cake Wallet (BIP39), Spice, Unstoppable |
| Wownero | m/44'/417'/0'/0/0, luego sc_reduce32 | su semilla de 25 palabras en cualquier monedero de Wownero |
| Bitcoin | m/84'/0'/0'/0/0 (SegWit nativo) | BlueWallet, Sparrow, Electrum |
| Litecoin | m/84'/2'/0'/0/0 (SegWit nativo) | Electrum-LTC, Trust, Exodus |
