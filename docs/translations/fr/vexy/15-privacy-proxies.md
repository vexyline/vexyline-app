# Proxys

Paramètres → **Proxys** fait passer les requêtes internet de l’app par des relais que vous gérez, pour que les services que vous utilisez voient l’adresse du relais au lieu de la vôtre.

## Ce qu’est un proxy ici

Dans Vexyline, un proxy est un relais : un petit service web qui transmet chaque requête à sa destination et renvoie la réponse. Un relais prêt à l’emploi tourne gratuitement sur Cloudflare Workers (le fichier docs/privacy-relay-worker.js dans le code source de l’app, avec les étapes de configuration en tête). Les proxys HTTP ou SOCKS ordinaires ne peuvent pas être utilisés directement par l’app.

## Ajouter des proxys

1. Ouvrez **Paramètres** → **Proxys**.
2. Touchez **Ajouter un proxy**. Saisissez un nom, l’adresse https du relais, la façon dont il reçoit la cible (**Cible dans l’en-tête** pour le relais Cloudflare) et son jeton.
3. Touchez **⚡** pour le tester. Il affiche l’adresse qu’internet voit à travers le relais, à côté de votre adresse directe.
4. Activez **Faire passer le trafic par les proxys**.

## Le pool

Ajoutez plusieurs proxys pour plus de fiabilité. Ils sont essayés dans l’ordre (montez-en un avec la flèche). Si un proxy est en panne, il est ignoré pendant une minute et le suivant prend la requête. Les erreurs des services eux-mêmes, comme une clé API refusée, s’affichent comme d’habitude et ne comptent pas contre le proxy.

**Se connecter directement si tous les proxys échouent** est désactivé par défaut : si tous les proxys sont en panne, les requêtes s’arrêtent au lieu de révéler votre adresse. **Ne pas passer par le proxy pour le réseau local** garde en direct les serveurs de votre Wi-Fi, comme Ollama.

## Ce qui passe par les proxys

Les fournisseurs de modèles (y compris les réponses en flux), la recherche web, Wikipédia et la lecture de pages web. Non couverts : le téléchargement des modèles sur l’appareil et les salons en direct, qui utilisent le réseau du téléphone lui-même.

## Confiance

Un relais voit quels services vous utilisez, et peut voir ce que vous leur envoyez. Utilisez des relais que vous gérez vous-même ou en qui vous avez confiance.
