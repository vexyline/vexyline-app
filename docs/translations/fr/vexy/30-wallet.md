# Portefeuille

L’onglet **Portefeuille** contient vos portefeuilles Solana, Ethereum, BNB Smart Chain, Monero et Wownero, ainsi que des jetons comme USDC et USDT. Ils viennent tous de 12 mots — au départ votre phrase de récupération, les mêmes mots qui protègent vos salons chiffrés. Vous n’avez besoin d’aucun autre compte ni mot de passe. Vous seul détenez les clés : Vexyline ne les voit jamais, et ne peut ni déplacer ni récupérer ce qui se trouve dans vos portefeuilles.

```figure:cards
key | Un seul jeu de 12 mots | Les mots reçus en configurant le chiffrement ouvrent aussi vos portefeuilles. Ils restent dans le trousseau de ce téléphone.
shield | Vos clés, pas les nôtres | Chaque clé est créée sur le téléphone à partir des mots, au moment où elle est nécessaire. Rien à leur sujet ne part vers un serveur.
phone | Les mêmes fonds ailleurs | Tapez les mots dans Phantom, MetaMask ou Cake Wallet (Monero, en BIP39) et les mêmes fonds apparaissent.
```

## Ouvrir vos portefeuilles

- **D’abord un PIN de verrouillage de l’app** : les portefeuilles ne s’ouvrent qu’avec lui (Paramètres → Confidentialité → **Verrouillage de l’app**). Sans PIN, l’onglet Portefeuille affiche **Définir un PIN** ; retirer le PIN ferme les portefeuilles jusqu’à ce qu’un nouveau soit défini.
- **Configurer le chiffrement ici** (Paramètres → Sécurité et confidentialité → Chiffrement) : vos portefeuilles sont prêts aussitôt.
- **Vous avez déjà vos mots** : Portefeuille → **Utiliser mes 12 mots**, puis tapez-les.
- **De nouveaux mots rien que pour les portefeuilles** : Paramètres → Sécurité et confidentialité → Chiffrement → **Jeux de clés** → **Nouveau jeu de clés**.

Le portefeuille s’ouvre aussitôt : il part des adresses gardées sur le téléphone et remplit les soldes à mesure qu’ils arrivent.

## Monnaies et jetons

La barre sous le titre fonctionne comme les dossiers de la Bibliothèque. Touchez une monnaie pour l’ouvrir ; touchez **+** pour en ajouter :

- **Bitcoin et Litecoin** : présents dès le départ, chacun avec une adresse SegWit native (bc1q…, ltc1q…).
- **Ethereum** : présent dès le départ aussi, juste après Bitcoin. **BNB Smart Chain** s’ajoute avec **+** ; les deux partagent une adresse (celle que MetaMask affiche pour vos mots).
- **Jetons** : USDC et USDT sur Solana, Ethereum et BNB Smart Chain, aux adresses publiées par leurs émetteurs.
- **Votre propre jeton** : choisissez le réseau et collez l’adresse du jeton. Ses décimales sont lues sur le réseau. N’importe qui peut créer un jeton sous n’importe quel nom, n’ajoutez donc que des adresses venant des créateurs du jeton eux-mêmes.

L’icône de **recherche** de l’en-tête trouve une monnaie ou un jeton par nom, symbole ou réseau, y compris ceux que vous pouvez encore ajouter. **…** → **Masquer** retire une monnaie ajoutée de la barre ; ses fonds restent où ils sont.

## Vos avoirs

**Vos avoirs** montre ce que vous détenez en dollars et la variation sur 24 heures (prix de CoinGecko — seul le nom de la monnaie est envoyé, jamais votre adresse). Touchez-le pour ouvrir le graphique du prix sur **1J**, **1S**, **1M** ou **1A** ; touchez la courbe pour voir la date, l’heure et la valeur à ce point. Le prix de Wownero vient de Neroswap (le prix pondéré par le volume des marchés qu’il suit).

## Recevoir

Touchez **Recevoir**. Un code QR s’affiche avec le logo Vexyline et l’adresse, avec **Copier** et **Partager**. N’envoyez que cette monnaie, sur ce réseau, à cette adresse. Un jeton arrive à l’adresse de son réseau (l’USDC sur Solana à votre adresse Solana).

Pour Monero et Wownero, **Nouvelle adresse** donne à tout moment une adresse neuve (une sous-adresse), et **Pour un salon** donne à un salon sa propre adresse, choisie parmi vos salons avec une recherche. Les paiements vers différents salons ne peuvent alors pas être reliés entre eux. Un salon garde son adresse. Les adresses sont numérotées dans l’ordre, donc tout portefeuille qui restaure vos mots les retrouve.

## Envoyer

Sur Solana, Ethereum et BNB Smart Chain, pour les monnaies et les jetons : **Envoyer** → collez ou scannez l’adresse → montant (**Max** laisse de quoi payer les frais de réseau) → **Vérifier** → **Envoyer maintenant** → confirmez que c’est vous. Un paiement envoyé ne peut pas être récupéré.

- **Frais de réseau** : Lent, Normal ou Rapide, chacun chiffré dans la monnaie du réseau avant l’envoi. Rapide paie au plus 35 % au-dessus du prix du réseau sur Ethereum et BNB ; sur Solana, le supplément est plafonné à 0,0005 SOL.
- Un jeton nécessite un peu de la monnaie de son réseau pour les frais (SOL, ETH ou BNB) — les frais se paient toujours dans cette monnaie, jamais en jeton. S’il en manque, le message l’explique en entier.
- Coller l’adresse de ce portefeuille lui-même le signale.
- Sur Solana, si le destinataire n’a jamais détenu ce jeton, un compte est créé pour lui — environ 0,002 SOL, une seule fois.
- Une demande de paiement (un code QR d’une boutique, ou le paiement de Vexyline) remplit l’adresse, le montant et le jeton, et sa référence accompagne le paiement pour que la boutique le retrouve.

## Monero et Wownero

Votre téléphone (ou navigateur) trouve lui-même vos Monero et Wownero : il lit la chaîne avec votre clé de lecture — depuis la création du jeu de clés ici (rien n’a pu arriver avant), ou 2 jours avant pour les jeux de clés de versions antérieures ou saisis à la main (paiements plus anciens : **Scanner depuis**) — et affiche **Lecture de la chaîne… %** sous le solde jusqu’à **À jour · bloc …**. Tant que le Portefeuille est ouvert, il cherche de nouveaux blocs toutes les 20 secondes, et le solde et l’Activité se mettent à jour d’eux-mêmes. Si un scan s’arrête, la ligne dit pourquoi — touchez-la pour réessayer. Vous n’avez pas besoin de votre propre nœud : votre hôte utilise des nœuds publics et lit les blocs par paquets de quelques centaines. Un paiement qui vous est destiné apparaît dès qu’il est dans la mempool (**dans la mempool**, compté comme en arrivée), puis **confirmation (1/10)** et ainsi de suite. Un nouveau **Scanner depuis** prend la main aussitôt — le scan en cours s’arrête. Pendant le scan, la ligne montre les blocs restants et, une fois sa vitesse connue, une durée approximative — et dessous, où le scan a commencé et ce qu’a pris la dernière étape. Si le nœud est lent, la ligne compte les secondes d’attente, dit ce que fait votre hôte (interroger le nœud, télécharger — combien de Mo — ou vérifier les blocs) et pourquoi le dernier essai a échoué. Si un scan semble bloqué, **… → Scanner depuis → Tester la connexion** montre comment répond chaque nœud utilisé par votre hôte, demande à chaque nœud sa hauteur sur de nouvelles connexions (des serveurs derrière une même adresse qui sont désynchronisés apparaissent comme « les hauteurs diffèrent » — la raison habituelle d’un scan qui ralentit près du sommet), essaie le vrai chemin de scan près du sommet, chronomètre le scan de cet appareil — et **Copier le rapport** met le tout dans le presse-papiers pour le transmettre. **Vérifier un paiement** (sur cette page) : collez l’ID de transaction d’un paiement — votre appareil détermine avec votre clé de lecture s’il est à vous, combien et dans quel bloc, et **Scanner depuis ce bloc** le retrouve. S’il indique qu’il n’est pas pour ce portefeuille, il est allé à une adresse d’un autre jeu de clés, ou à un autre portefeuille. Rien de vos clés ne quitte l’appareil : les blocs viennent de votre hôte Vexyline (tous les blocs, il n’apprend donc rien sur vous) ou de votre propre nœud.

- **Solde** : tout ce qui est arrivé. Ce qui est arrivé dans les derniers blocs (10 sur Monero, 4 sur Wownero — environ 20 minutes dans les deux cas) est affiché en arrivée : cela peut être dépensé ensuite.
- **Envoyer** : les mêmes étapes que pour les autres monnaies. Le paiement est construit et signé sur votre appareil quand vous touchez **Vérifier** (le bouton dit ce qu’il fait : lecture de la chaîne, demande des frais, choix des sorties avec lesquelles mélanger), donc les frais affichés sont exacts ; il ne part qu’après votre confirmation. Si une étape échoue, la ligne rouge dit laquelle et pourquoi. **Max** envoie tout ce qui est disponible, moins les frais exacts.
- **… → Scanner depuis un bloc ou une date** : pour un portefeuille qui a reçu de l’argent avant d’être configuré ici — le dernier mois, 6 mois, un an, un jour que vous tapez, ou un numéro de bloc (une « hauteur de restauration » d’un autre portefeuille). La page affiche la hauteur actuelle de la chaîne. Plus loin prend plus de temps (une année représente environ 260 000 blocs Monero, 105 000 blocs Wownero).
- Dans un navigateur, ils nécessitent votre hôte Vexyline connecté (leurs nœuds refusent les pages web). Les navigateurs n’ont pas de tirer-pour-actualiser : utilisez le bouton d’actualisation en haut.

Wownero suit ses propres règles — anneaux de 22, blocs de cinq minutes, en-tête de bloc et préfixes d’adresse propres — et le moteur de Vexyline pour lui est celui de Monero, adapté exactement à ces règles.

## Bitcoin et Litecoin

Des adresses SegWit natives (bc1q…, ltc1q…) — les mêmes que BlueWallet, Sparrow et Electrum (Bitcoin), et Electrum-LTC, Trust et Exodus (Litecoin) affichent pour vos 12 mots. Chaque monnaie utilise une adresse ; la monnaie rendue d’un paiement y revient.

- **Solde et activité** : lus sur mempool.space (Bitcoin, puis blockstream.info) et litecoinspace.org. Ce qui n’est pas encore dans un bloc apparaît en attente. Si l’app ne peut pas les joindre, votre hôte Vexyline les interroge.
- **Envoyer** : le paiement est construit et signé sur votre appareil quand vous touchez **Vérifier**, à chaque vitesse (Lent, Normal, Rapide d’après les taux de frais actuels du réseau), donc les frais affichés sont exacts. **Max** envoie tout, moins les frais. Seul le paiement signé quitte l’appareil.
- **Clé de compte (xpub)** : sur Bitcoin ou Litecoin, **⋯ → Adresse et clés** affiche l’adresse et la clé de compte (m/84'/0'/0' pour Bitcoin, m/84'/2'/0' pour Litecoin) sous forme de **zpub** (Sparrow, BlueWallet, Electrum, Electrum-LTC), d’**xpub** (la même clé, pour les services qui en demandent une) et de **descripteur** (Bitcoin Core, Litecoin Core). Elle ne peut pas déplacer de fonds, mais qui la détient voit chaque paiement du compte.
- **Le compte entier** : le portefeuille trouve chaque adresse du compte qui a été utilisée — comme le font les autres portefeuilles, jusqu’à 20 inutilisées d’affilée — donc les paiements vers ses autres adresses comptent dans le solde et l’activité, et peuvent être envoyés. C’est ainsi que la clé de compte peut recevoir des paiements ailleurs : collez-la dans le paiement de Vexyline (`PAY_BTC_XPUB` / `PAY_LTC_XPUB`) ou dans un service de paiement, et ce qu’ils reçoivent apparaît ici. Le paiement n’utilise jamais la première adresse (celle que ce portefeuille affiche), et un paiement antérieur à une facture n’est jamais compté pour elle.

## Activité

Chaque monnaie et jeton a son activité : reçu, envoyé, échoué, avec le montant et l’heure. Touchez une ligne pour l’ouvrir — l’ID de transaction, l’autre partie et les frais de réseau, chacun copiable — et **Voir dans l’explorateur**. Les monnaies et jetons Solana viennent du réseau ; les jetons Ethereum et BNB sont lus sur le réseau et gardés sur ce téléphone (**Plus ancien** remonte plus loin) ; l’ETH lui-même vient de l’index public de Blockscout, avec **Plus ancien** pour davantage. Pour BNB et les autres réseaux, ajoutez l’API d’un explorateur dans **… → Réseaux et nœuds** (toute adresse compatible Etherscan avec votre clé, par exemple celle de BscScan) et tout ce qui a été reçu et envoyé s’affiche ; sans cela, seul ce que vous avez envoyé d’ici apparaît. Monero vient du scan propre à votre appareil.

## Plus (…)

- **Clés publiques** (Monero, Wownero) : l’adresse, la clé de dépense publique et la clé de lecture publique — sans risque à partager. La clé de lecture privée, après confirmation que c’est vous, permet à un portefeuille en lecture seule de voir ce qui arrive sans pouvoir le dépenser. Les autres monnaies affichent leurs adresses.
- **Afficher la phrase de récupération** : les 12 mots s’ouvrent dans Chiffrement → Jeux de clés. Pour Monero et Wownero, vous choisissez : **12 mots** (tous les portefeuilles du jeu de clés) ou **25 mots** (la graine propre à cette monnaie, affichée dans la fenêtre).
- **Jeu de clés** : quels 12 mots le portefeuille utilise. Chaque jeu de clés a ses propres portefeuilles — d’autres adresses, d’autres fonds.
- **Réseaux et nœuds** : le nœud de chaque réseau, s’il répond, et **Utiliser mon nœud** pour le vôtre. Pour les réseaux EVM, aussi l’**API d’explorateur** qui remplit l’activité.
- **Scanner depuis une date** (Monero) : voir ci-dessus.
- **Retirer de ce téléphone** : supprime les mots du jeu de clés de ce téléphone uniquement. Les fonds restent où ils sont, et les mots les ramènent.

## Confirmer que c’est vous

Afficher des mots ou des clés, et envoyer de l’argent, demandent d’abord — directement dans la fenêtre : votre empreinte ou votre visage, ou votre PIN de verrouillage sur le pavé numérique affiché (le clavier du téléphone ne s’ouvre pas).

## Nœuds

L’app interroge par défaut des nœuds publics : PublicNode pour Solana, Ethereum et BNB Smart Chain (le point d’accès de la Solana Foundation refuse les navigateurs web, ce n’est donc qu’un secours), le nœud de Cake Wallet pour Monero et celui du projet Wownero (node.wownero.org). Un nœud voit votre adresse IP et les adresses sur lesquelles vous l’interrogez ; votre propre nœud ne voit que vous. Dans un navigateur, un nœud doit autoriser les pages web à l’interroger — les nœuds Monero ne le font pas, donc l’app web lit Monero via votre hôte Vexyline. Sur un téléphone avec votre propre nœud Monero configuré, le téléphone l’interroge directement.

Votre propre nœud Monero ou Wownero : dans un navigateur, votre hôte l’interroge pour vous (une page web ne le peut pas), et la ligne Réseaux indique s’il a répondu — et pourquoi pas, sinon (le nœud par défaut est utilisé en attendant). Un nœud de l’autre réseau — un nœud Wownero réglé comme nœud Monero — est refusé avec cette raison (il rendrait chaque bloc illisible). Quand les points d’accès publics de Solana refusent de donner les soldes de jetons (USDT, USDC), votre hôte les demande. Quand un réseau est injoignable, un bouton **Réessayer** apparaît sous le solde.

**Ajouter un réseau** (dans Réseaux et nœuds) ajoute n’importe quel réseau EVM, comme dans MetaMask : son nom, l’adresse de son nœud, son chain ID, le symbole de sa monnaie et (facultatif) un explorateur. L’app demande d’abord au nœud son chain ID et refuse un nœud qui répond pour une autre chaîne. Sa monnaie apparaît ensuite sous **+**, et ses jetons peuvent être ajoutés par adresse.

## Le même portefeuille dans d’autres apps

```figure:steps
key | Solana | Dans Phantom, Solflare ou Backpack : importez avec les 12 mots. Le premier compte est le vôtre (m/44'/501'/0'/0').
layers | Ethereum, BNB | Dans MetaMask, Rabby ou Trust : importez avec les 12 mots. Le premier compte est le vôtre (m/44'/60'/0'/0/0).
lock | Monero | Dans Cake Wallet : Restaurer → Monero → BIP39 (12 mots). Dans Feather ou Monero GUI : … → Afficher la phrase de récupération → 25 mots.
words | Wownero | Dans un portefeuille Wownero : … → Afficher la phrase de récupération → 25 mots.
key | Bitcoin | Dans BlueWallet, Sparrow ou Electrum : importez les 12 mots comme portefeuille SegWit natif (BIP84).
key | Litecoin | Dans Electrum-LTC, Trust ou Exodus : importez les 12 mots (SegWit natif, m/84'/2'/0').
```

Quand un portefeuille demande une **hauteur de restauration**, choisissez une date antérieure à votre premier paiement. Plus tôt est toujours sûr, juste plus lent.

## Les garder en sécurité

- Quiconque a vos 12 mots peut prendre ce qu’il y a dans vos portefeuilles. Ne les tapez jamais sur un site web, et ne les envoyez jamais à personne. L’assistance Vexyline ne vous les demandera jamais.

## D’où viennent les clés

Les clés de vos portefeuilles suivent des standards ouverts : BIP-39 transforme les mots en graine ; SLIP-10 et BIP-32 en tirent la clé de chaque monnaie.

| Monnaie | Chemin | Comme |
| --- | --- | --- |
| Solana | m/44'/501'/0'/0' | Phantom, Solflare, Backpack |
| Ethereum, BNB Smart Chain | m/44'/60'/0'/0/0 | MetaMask, Rabby, Trust |
| Monero | m/44'/128'/0'/0/0, puis sc_reduce32 | Cake Wallet (BIP39), Spice, Unstoppable |
| Wownero | m/44'/417'/0'/0/0, puis sc_reduce32 | sa graine de 25 mots dans n’importe quel portefeuille Wownero |
| Bitcoin | m/84'/0'/0'/0/0 (SegWit natif) | BlueWallet, Sparrow, Electrum |
| Litecoin | m/84'/2'/0'/0/0 (SegWit natif) | Electrum-LTC, Trust, Exodus |
