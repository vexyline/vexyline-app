# Des assistants dans d’autres apps, et l’hébergement de vos projets

## Utiliser un assistant dans une autre app

Un assistant qui répond sur un hôte peut aussi répondre dans n’importe quelle app ou site web, avec ses propres
instructions, modèles, Bibliothèque et outils. Ouvrez l’éditeur de l’assistant → l’onglet **Connecter** (il apparaît
pour un assistant qui répond sur un hôte, une fois enregistré). Si l’hôte n’a pas encore l’assistant, créer une clé lui transmet d’abord les réglages de l’assistant (comme le fait **Répond sur l’hôte**) ; un assistant dont le modèle tourne uniquement sur votre téléphone doit d’abord obtenir le modèle d’un fournisseur.

**Nouvelle clé** en crée une de trois types :

- **Site web** — pour la bulle de discussion sur une page web. Indiquez les sites auxquels elle répond (`velora.example`,
  `www.velora.example`) ; elle refuse tous les autres. Copiez le code affiché et collez-le avant
  `</body>` :
  `<script src="https://YOUR-HOST/v1/widget.js" data-key="vxw_…" data-title="Help" async></script>`.
  Chaque visiteur a sa propre conversation privée.
- **Serveur d’app** — pour le serveur de votre app (une clé secrète, `vxa_…` ; ne la mettez jamais dans une page web ni
  dans une app mobile). Votre serveur démarre une conversation (`POST /v1/api/conversations`), envoie des messages
  (`POST /v1/api/conversations/ID/messages` avec `"wait": 60` pour la réponse, ou `"stream": true` pour
  la recevoir au fil de l’écriture) et les lit (`GET …/messages?after=SEQ`).
**Où apparaissent ses conversations.** Chaque conversation est un salon : par défaut parmi vos propres salons.
Une clé Site web ou Serveur d’app peut plutôt les placer dans un **serveur** que vous gérez, dans l’**espace** que vous
choisissez — un espace « Support » de tickets, par exemple, que les personnes du serveur ayant accès à cet espace voient
et auxquelles elles répondent. L’assistant doit être l’un des assistants de ce serveur.

- **Agent (MCP)** : permet à un agent IA d’utiliser l’assistant, comme un jeton de bot permet à un programme d’utiliser un
  bot Telegram. Claude Code, Cursor, Claude Desktop ou votre propre agent se connecte via le Model
  Context Protocol (`https://YOUR-HOST/v1/mcp`, clé `vxm_…`). Choisissez ce qu’il peut faire :
  - **Demander** : parler à l’assistant et lire ces conversations.
  - **Ses outils** : appeler directement les outils d’app de l’assistant.
  - **Construire dans un serveur** : l’agent devient le modèle de cet assistant dans UN serveur que vous
    choisissez (l’assistant doit être l’un de ceux de ce serveur, et vous devez pouvoir modifier sa Bibliothèque).
    Il range la Bibliothèque en dossiers, écrit et déplace les fichiers des projets, déploie les projets
    hébergés et lit leurs journaux, enregistre des workflows et, avec les **Commandes** activées, exécute
    des commandes — en votre nom, avec vos autorisations. Tout le serveur voit chaque étape en direct en haut de sa Bibliothèque.
    Les connecteurs de claude.ai prennent une adresse plutôt qu’un en-tête : l’onglet donne aussi
    `https://YOUR-HOST/v1/mcp/k/vxm_…`, qui contient la clé — gardez-la comme la clé.
    Il donne aussi sa forme au serveur : espaces, salons (avec des assistants dedans), rôles, **nouveaux assistants** qui répondent sur l'hôte comme celui-ci, avec leur propre nom et leurs instructions — jamais sa machine ni ses Commandes — et leurs objectifs. Chaque action demande la même permission que dans l'app (Ajouter des assistants pour un nouvel assistant ; un agent en crée au plus 24 dans un serveur) ; il ne modifie que vos propres assistants.
    Il peut connecter l'un de vos assistants à une app hébergée (le chat d'une boutique et ses outils) : la clé et les secrets des outils vont directement dans les variables du projet, montrés à personne. Il ne supprime que ce qu'un agent du même assistant a créé, et les dossiers vides.

  Les groupes désactivés et la limite par minute s’appliquent comme pour toute clé. Une fois la clé créée,
  l’onglet affiche la commande à coller (`claude mcp add --transport http … --header "Authorization:
  Bearer vxm_…"`) et le JSON pour les autres clients. Les conversations d’agent sont aussi des salons : suivez-les ou
  intervenez.

Une clé n’est affichée **qu’une fois** — copiez-la à ce moment-là. **Révoquer** l’arrête aussitôt. Pour chaque clé, vous pouvez choisir
ce que l’assistant ne peut **pas** utiliser dans ces conversations (recherche web, commandes sur les machines,
images, documents, projets, outils connectés, outils propres à l’app…), et si l’assistant
répond en premier ou si **les personnes répondent en premier** (il ne répond alors que lorsqu’on l’appelle par son nom).

### Les personnes et l’assistant ensemble

Chaque conversation venant d’une app est aussi l’un de vos salons, nommé d’après le visiteur et la clé. Suivez-la ;
quand vous y écrivez, le visiteur voit votre message et l’assistant se tait pendant 30
minutes (il répond de nouveau ensuite, ou aussitôt si la clé indique que les personnes répondent en premier et que le visiteur
le demande). C’est ainsi que fonctionne un chat d’assistance : l’assistant répond à ce qu’il peut, une personne prend le relais.

### Les outils propres à l’app

**Ajouter un outil** donne à l’assistant une action sur le serveur de votre app : un nom (`search_products`), ce qu’il
fait, son adresse et ses paramètres (JSON Schema). Quand l’assistant en a besoin, l’hôte envoie
`{ tool, arguments, conversation }` à l’adresse avec `X-Vexyline-Timestamp` et
`X-Vexyline-Signature: sha256=HMAC(secret, "timestamp.body")` — vérifiez la signature avec le secret
affiché lors de l’ajout de l’outil. Ce que votre serveur répond est ce que l’assistant lit. Sur Vexyline
Cloud, l’adresse doit être en https et publique.

## Des apps qui agissent pour vous

Une app de votre Bibliothèque peut proposer des actions : un créateur de cartes dessine une carte, un convertisseur convertit. Demandez-le dans une conversation, par exemple « fais une carte qui dit C’est lancé » : l’app s’exécute sans s’afficher, et l’image apparaît dans la réponse et dans votre Bibliothèque. L’app ne voit que ce qui a été demandé, rien d’autre de vous. Pour commencer, demandez une app de création de cartes. Ses informations montrent ce qu’elle sait faire. Pour l’arrêter pour une app, ouvrez ses réglages et désactivez **Les assistants peuvent lire les données partagées**.

## Chaque changement d’un projet est conservé

Sur un hôte, chaque changement d’un projet de la Bibliothèque d’un serveur est conservé : une étape par
réponse d’un assistant ou par séance de modification d’une personne. Demandez à un assistant :

- « Qu’est-ce qui a changé dans la boutique aujourd’hui ? » — chaque changement, qui l’a fait et quels
  fichiers.
- « Montre ce qui a changé dans cart.js » — ligne par ligne.
- « Remets cart.js comme ce matin » — ou tout le projet. Revenir en arrière est un changement de plus :
  rien n’est perdu.
- « Essaie un nouveau design dans une branche » — une branche est une copie modifiée à part du projet ;
  l’app en ligne reste telle quelle. « Fusionne la branche » apporte ses changements, fichier par fichier
  et ligne par ligne, en gardant ce qui a changé entre-temps. Si les deux ont modifié les mêmes lignes,
  l’assistant dit où et demande lesquelles garder.

Dans l’app, le menu ⋯ du projet → **Historique** montre la même chronologie : touchez un changement pour voir ses lignes et récupérer cette version, ou fusionnez une branche depuis son onglet. Un changement raté peut être annulé à lui seul : touchez-le → **Annuler ce changement**. Ce qu’il a fait est défait et tout ce qui a changé depuis reste ; si un changement plus récent a touché les mêmes lignes, rien ne change et l’app indique quels fichiers. Un assistant fait de même si on le lui demande : « Annule ce que tu as fait au paiement ». Sur une branche, **Voir ce qu’elle change** montre ce que la fusion apporterait ; sur n’importe quel changement, **Comparer avec maintenant** montre tout ce qui a changé depuis cette version ; et un fichier supprimé par un changement peut être récupéré seul depuis ce changement.

Supprimer un projet supprime aussi son historique.

## Mettre en ligne

Une app, un projet de site web ou une page web importée (`.html`) peut être sur le web en une minute, à sa
propre adresse. Ni serveur ni conteneurs : Vexyline sert ses fichiers tels quels.

1. Sur l’élément dans la Bibliothèque (ou quand il est ouvert) : **⋯ → Mettre en ligne**. La fenêtre examine les fichiers et
   ne propose que ce qui leur convient : une page ou un site à partir de ses fichiers, un jeu compilé comme page, un projet
   avec un `docker-compose.yml` avec des conteneurs. Un jeu pas encore compilé demande d’abord de le compiler ;
   des fichiers qui ne peuvent pas aller en ligne le disent au lieu de proposer une page. Ce qui est déjà en ligne affiche
   **En ligne — où il tourne** à la place.
2. Choisissez où, si vous avez plus d’un hôte (Vexyline Cloud vient en premier), et un **nom d’adresse**,
   ou laissez vide et un nom est créé à partir du titre : `https://NAME.vexy.online` sur Vexyline
   Cloud, `https://NAME.<apps domain>` sur un de vos hôtes.
3. **Mettre en ligne**. La fenêtre affiche alors l’adresse avec **Ouvrir** et **Copier le lien**.

Ce qui va en ligne est une copie. Après avoir modifié l’app, ouvrez la même fenêtre et touchez **Mettre à jour**. Un nouveau
nom d’adresse dans le champ la déplace là (l’ancien ne répond plus). **Retirer du web** la supprime.

- **Une app** part sous forme de sa page. Quiconque a le lien l’ouvre dans un navigateur, sans compte. Ce
  qu’elle enregistre reste dans le navigateur de cette personne, et elle ne peut pas utiliser vos données Vexyline.
- **Un projet** part du dossier qui contient son `index.html` : le projet lui-même, ou son dossier `dist/`,
  `build/`, `out/` ou `public/` (compilez-le d’abord). Les adresses sans fichier (`/about`) ouvrent son
  `index.html`, donc les apps d’une seule page fonctionnent. Ses fichiers `.env`, clés, dépendances et `.git` ne partent jamais.
- Sur Vexyline Cloud, chaque offre a **un** site de 10 Mo au plus ; **Plus** et **Pro** en ont 25 de
  100 Mo chacun au plus. Un hôte que vous gérez vous-même ne fixe pas de nombre ; il lui faut un domaine d’apps
  (`VEXYLINE_APPS_DOMAIN`).

Pour ce qui doit continuer à tourner (un processus serveur, une base de données), la même fenêtre mène plus loin : **L’exécuter avec des conteneurs**
pour un projet de votre Bibliothèque ou de celle d’un serveur (ci-dessous), et **Machines cloud** sur Vexyline Cloud.

Une fois en ligne, le **⋯** de l’élément indique **En ligne — où il tourne** : il ouvre **Vexyline Cloud**
avec vos machines et tout ce que vous avez en ligne là-bas — sites et projets — chacun avec son
adresse (Paramètres → **Machines et projets** montre la même chose, pour tous les hôtes). Un projet arrêté
n’est plus affiché comme en ligne. Un assistant peut aussi mettre une app en ligne pour vous
(quand vous le lui demandez).

## Héberger vos projets

Un projet fait n’importe où — dans Claude Code, dans un autre éditeur, par un assistant dans un espace de travail — peut tourner
sur votre hôte ou sur Vexyline Cloud, depuis **votre propre Bibliothèque** ou celle d’un serveur. Depuis votre propre
Bibliothèque, il tourne sur l’hôte avec lequel votre Bibliothèque se synchronise, à partir des fichiers que la Bibliothèque y a synchronisés (activez d’abord
la synchronisation de la Bibliothèque ; la fenêtre le signale si ses fichiers ne sont pas encore synchronisés).

1. **Importez** le projet comme espace de travail dans votre Bibliothèque ou dans la Bibliothèque d’un **serveur** : un `.zip` de son dossier
   (dépendances, fichiers de build, `.git` et fichiers `.env` sont exclus — les secrets vont dans les
   variables du projet). Pour apporter une version plus récente : sur le projet dans la Bibliothèque, **⋯ → Mettre à jour depuis un .zip plus récent**
   — il liste ce qui a été ajouté, modifié et supprimé. Pour un projet de votre propre Bibliothèque : importez le
   `.zip` plus récent avec le même nom de fichier dans le même dossier — le projet est mis à jour sur place
   (les fichiers absents du `.zip` sont supprimés), jamais une seconde copie.
2. Sur le projet dans la Bibliothèque : **⋯ → Mettre en ligne → L’exécuter avec des conteneurs → Hôte « … »**. Il faut un `docker-compose.yml`. Vexyline trouve le
   service qui répond au web (un service nommé `web`, `app` ou `frontend` avec un port), ou vous l’indiquez dans
   `vexyline.json` : `{ "expose": { "service": "web", "port": 3000 } }`.
3. Définissez ses **variables** (ce que contenait son `.env`) : une par une, **Coller une liste** (`NAME=value` par ligne ;
   `export`, les guillemets et les commentaires `#` sont compris ; les lignes non comprises sont listées), ou **Depuis un fichier .env**.
   Elles sont scellées sur l’hôte ; seuls les noms sont affichés.
4. **Déployer** dans la fenêtre du projet (**Redéployer** après une mise à jour). **Afficher les dernières lignes**
   montre son journal ; **Arrêter** et **Supprimer** sont là aussi. Le projet tourne isolé : pas de conteneurs privilégiés, pas de réseau de l’hôte, pas de dossiers de
   l’hôte, pas de capacités ajoutées ; seul son service web est joignable, via Vexyline ; la mémoire et le
   CPU sont limités par l’offre.

**Dans l’une de vos machines cloud** (Vexyline Cloud). Sur Vexyline Cloud, un projet tourne dans l’une de vos
machines cloud — la même machine où vos assistants exécutent des commandes. Un nouveau projet va dans votre première
machine ; la ligne **Machine** de la fenêtre le déplace vers une autre (sans machine encore : **Nouvelle machine cloud**). Un
projet qui tourne déjà dans ses propres conteneurs continue d’y tourner jusqu’à ce que vous choisissiez une machine. Dans
la machine, **Déployer** la démarre, y place les fichiers du projet et lance l’app, et l’adresse du projet
répond depuis là :

- il démarre avec `"start"` dans `vexyline.json` (`{ "start": "node server.js" }`) ; sinon avec le script `start`
  de `package.json` (installé — et compilé, s’il a un script `build` — d’abord) ; sinon avec son **Dockerfile** :
  ce que son dossier doit installer (`package.json`, `requirements.txt`), puis son `CMD` — un site compilé
  dans une étape et servi par nginx dans la dernière est compilé, puis son dossier de sortie servi ; sinon un dossier
  avec `index.html` est servi comme site ;
- l’app doit écouter sur `$PORT` (8080), sur toutes les adresses (`0.0.0.0`) ; ses variables sont dans son
  environnement ;
- une machine fait tourner **une** app : les autres services d’un `docker-compose.yml` (une base de données) n’y démarrent
  pas — mettez l’adresse d’une base de données dans les variables ;
- il utilise la taille de la machine ; la machine n’est pas mise en veille tant qu’elle héberge un projet en cours ;
  **Afficher les dernières lignes** montre ce que l’app a écrit ;
- un déploiement dispose de 30 minutes ; un déploiement interrompu par un redémarrage de l’hôte le signale, et **Déployer** fonctionne de nouveau;
- **son build** : `"build"` dans `vexyline.json` (`{ "build": "npm ci && npm run build", "start": "npm start" }`) s'exécute d'abord, avec jusqu'à 25 minutes ; le démarrage ne fait ensuite que démarrer. Un build qui échoue montre ce qu'il a écrit ;
- **une base de données dans la machine** : PostgreSQL et Redis sont installés (ainsi que Node 22 et Python 3). La commande de démarrage lance ceux dont elle a besoin — `vexy-service postgres --port 5432 --user store --password "$DB_PASSWORD" --db store`, `vexy-service redis --port 6379` — sur 127.0.0.1 seulement, Postgres avec son mot de passe même là ;
- **ses données** : `$VEXY_DATA` est le dossier propre du projet dans la machine, hors de ses fichiers — ses bases de données, ses envois, tout ce qu'il garde. Il reste avec **Redéployer** et **Arrêter** ; **Supprimer** l'efface ;
- **dans Vexyline** : **Ouvrir dans Vexyline** sur sa fiche l'ajoute à votre Bibliothèque comme app ; un agent qui construit dans un serveur l'ajoute à la Bibliothèque du serveur, pour tous ceux qui y sont (`hosting_app`).

Sur un hôte que vous gérez vous-même (sans machines cloud), un projet tourne dans ses propres conteneurs, à partir de son
`docker-compose.yml`, comme décrit plus haut.

**Ses données.** Un projet garde ses données dans les volumes nommés de son `docker-compose.yml` (les
`volumes:` d’une base de données). Ils survivent à **Redéployer**, **Arrêter** et aux mises à jour de l’hôte ; seul **Supprimer**
les efface (la confirmation le dit). Les fichiers écrits dans un conteneur sans volume sont perdus
quand il est recréé. La fenêtre du projet liste ses volumes sous **Données** :

- **Télécharger les données** — tous les volumes dans un seul `.tar.gz`, un dossier par volume (`db_data/…`).
- **Importer des données** — une telle archive dans ce projet ou un autre (une migration, ou une copie pour essayer
  quelque chose) : chaque dossier nommé comme l’un des volumes du projet remplace le contenu de ce volume ;
  les autres dossiers sont ignorés et listés. Le projet s’arrête pour l’opération puis redémarre. Lancez le projet
  une première fois pour que ses volumes existent.

Un projet ne peut utiliser que ses propres volumes, jamais ceux d’un autre projet ni de l’hôte.

Il répond à `https://NAME.<apps domain>` — sur Vexyline Cloud `https://NAME.vexy.online`. NAME est
le **nom d’adresse** du projet : créé à partir de son nom, ou choisi dans la fenêtre (**Changer le nom d’adresse**
: 3 à 40 lettres minuscules, chiffres et tirets ; certains noms sont réservés par le service). L’ancien
nom cesse aussitôt de répondre.

**Les connexions en direct (WebSockets)** — chats, mises à jour en direct, socket.io — atteignent le projet quand vous les
activez dans sa fenêtre, ou avec `"websockets": true` dans `vexyline.json` (lu à chaque déploiement). Elles sont
désactivées par défaut. Chaque projet a une limite de connexions ouvertes, et une connexion sans rien d’envoyé
dans un sens ni dans l’autre pendant 10 minutes est fermée (la bibliothèque de votre app se reconnecte). Pour utiliser votre propre domaine, ajoutez-le au projet et créez
les enregistrements qu’il liste chez votre fournisseur DNS :

- un enregistrement **TXT** `_vexyline-challenge.yourdomain.com` avec la valeur affichée (prouve qu’il est à vous) ;
- pour un sous-domaine (`shop.yourdomain.com`) un **CNAME** vers `NAME.<apps domain>` ;
- pour le domaine nu (`yourdomain.com`) des enregistrements **A / AAAA** vers les adresses affichées (ou un ALIAS /
  ANAME / CNAME aplati, si votre fournisseur DNS en propose).

Puis **Vérifier**. Le certificat (https) est créé automatiquement à la première visite.

**Ouvrir dans Vexyline** (sur un projet en cours) l’ajoute à votre Bibliothèque comme **app** : il s’ouvre dans
Vexyline comme vos autres apps, en page web (un site n’a pas accès aux données propres de Vexyline, contrairement
aux apps créées dans la Bibliothèque).

Sur Vexyline Cloud, l’hébergement fait partie de **Plus** et **Pro**, sans limite de nombre de projets : tant qu’ils
tournent, ils partagent la puissance de calcul cloud de votre offre avec vos machines cloud (voir « Machines cloud » dans
Serveurs). Chaque projet a une **Taille** (processeur et mémoire) dans sa fenêtre ; une nouvelle taille compte à partir du
prochain **Déployer**, et un déploiement qui dépasserait la réserve dit ce qui manque. Sur un hôte que vous gérez
vous-même, il en fait tourner autant que sa machine le permet.

## Vexyline Cloud : votre compte

**Créer un compte** (sur le premier écran, ou dans Salons via « Connecter un hôte ou un compte ») crée
un compte sur Vexyline Cloud : un identifiant (comment les gens vous trouvent et vous mentionnent), votre nom, un e-mail (pour
les codes et la réinitialisation du mot de passe — jamais montré aux autres) et un mot de passe. **Se connecter** accepte votre identifiant ou
votre e-mail confirmé. **Mot de passe oublié ?** envoie un code à cet e-mail. **Utiliser un autre serveur**
vous connecte plutôt à un hôte que vous ou votre équipe gérez.

**Votre compte sur vexyline.com** (Paramètres → touchez votre profil en haut → **Paramètres du compte**) ouvre le site déjà
connecté, avec un lien à usage unique valable deux minutes. Vous y voyez votre offre et vos crédits,
pouvez les acheter sur le web, et acheter une licence pour faire tourner Vexyline sur les serveurs de votre organisation.

**Quand une offre se termine**, rien ne disparaît ce jour-là. Vous recevez un e-mail une semaine avant et un jour avant (pour
une offre achetée sur le site ; Google Play renouvelle tout seul), puis **7 jours de grâce** pendant lesquels
tout continue de fonctionner. Ensuite, votre compte a les limites de l’offre gratuite : les machines cloud se mettent en veille et
les projets s’arrêtent, mais leurs fichiers sont **conservés 60 jours** ; une semaine avant la fin, vous recevez un
rappel, et c’est seulement alors que les machines cloud sont supprimées (votre Bibliothèque et les fichiers des projets restent). Si
Google Play ne peut pas débiter votre abonnement, un e-mail vous demande de mettre à jour le moyen de paiement.

Tout ce qui est sur votre téléphone continue de fonctionner sans le Cloud ; vous connecter le lie comme n’importe quel hôte, pour que vos
salons, serveurs et Bibliothèque puissent se synchroniser.

Pour **supprimer votre compte** : Paramètres → touchez votre profil → **Paramètres du compte** → **Supprimer mon compte**, puis votre
mot de passe. Vos projets et machines s’arrêtent, vos clés sont effacées, vous quittez tous les serveurs et tous les
appareils sont déconnectés. Se déconnecter d’un appareil (l’app, le site ou le panneau d’équipe) le retire aussi de votre
liste d’Appareils. Les serveurs dont vous êtes propriétaire doivent d’abord être supprimés (ou cédés). Les messages que vous avez écrits dans
des salons avec d’autres personnes y restent sous « Compte supprimé ».

## Vexyline sur votre ordinateur

L’**app de bureau** pour Windows, macOS et Linux est la même app que sur le web, dans sa propre fenêtre,
plus ce qu’un onglet de navigateur ne peut pas faire : des **modèles GGUF sur votre ordinateur** avec llama.cpp (Paramètres → Modèles sur
cet appareil — ils répondent en tant que « Sur cet appareil », en privé et hors ligne), des téléchargements directement dans votre
dossier Téléchargements, des liens dans votre propre navigateur, les notifications du système, une seule fenêtre (la rouvrir
l’affiche). Téléchargez-la sur vexyline.com : Windows (.msi ou .exe), macOS (.dmg — Apple silicon ou Intel),
Linux (.deb, .rpm, .AppImage ; sur Arch Linux `yay -S vexyline-desktop-bin`). Elle se connecte à Vexyline
Cloud ou à n’importe quel hôte comme l’app mobile.

Les liens qui commencent par **vexyline://** s’ouvrent dans l’app de bureau — invitations, appairage, un salon
(`vexyline://rooms/<id>`), un élément partagé, n’importe quelle page (`vexyline://settings/gguf`) ; avec l’app ouverte, le
lien va dans sa fenêtre. Sur le téléphone, les mêmes liens ouvrent l’app, tout comme les adresses app.vexyline.com
des salons, de la Bibliothèque et des éléments partagés une fois l’app installée.

**Mises à jour :** sur Windows, macOS et l’AppImage, l’app cherche d’elle-même une nouvelle version et propose
**Redémarrer et mettre à jour** (chaque mise à jour est signée ; l’app la vérifie). Les paquets .deb, .rpm et AUR sont
mis à jour par votre gestionnaire de paquets — l’app indique quand une version est sortie. **Paramètres → À propos → Rechercher des mises à jour**
vérifie tout de suite. À propos renvoie aussi au **code source** de l’app : les apps sont open source (AGPL-3.0).

## Vexyline sur le web

Ouvrez **app.vexyline.com** dans n’importe quel navigateur et connectez-vous avec le même compte : salons, serveurs,
assistants, la Bibliothèque, les appels et les messages vocaux y fonctionnent (le navigateur demande le micro
la première fois). Tant qu’un onglet Vexyline est ouvert — même en arrière-plan — les nouveaux messages s’affichent comme
notifications du navigateur, si vous les autorisez. Les fichiers (images, enregistrements, projets) sont gardés dans ce
navigateur d’une visite à l’autre, dans l’espace que le navigateur accorde à un site ; effacer les données du site les
supprime. Les jetons de connexion restent dans le stockage de ce site. **Paramètres → Données et stockage → Garder mes données** demande
au navigateur de ne pas les effacer quand le disque est presque plein.

Sans compte, avec « Essayer sans compte », Vexy répond quand même avec le modèle gratuit de Vexyline Cloud.

Vexyline tourne dans **un seul onglet à la fois**. Ouvrez-le dans un second onglet et celui-ci l’indique, avec **Utiliser ici** :
touchez-le et l’app passe dans cet onglet (l’autre s’efface). Sur le web, **Entrée** commence une nouvelle ligne
et **Maj+Entrée** (ou Ctrl/⌘+Entrée) envoie le message. Les offres et crédits achetés dans l’app web ouvrent le paiement sur
vexyline.com, déjà connecté.

Les fichiers fonctionnent comme dans n’importe quel navigateur : **Télécharger** enregistre via le navigateur, et **Partager** ouvre la feuille de partage du téléphone (sur un ordinateur, cela télécharge). Dans le graphe de la Bibliothèque, la molette de la souris zoome. Connecté à l’app web ? vexyline.com/account vous connecte aussi, sans mot de passe. Ce que l’app web garde (salons, paramètres, jusqu’où chaque salon a été lu) est dans le stockage de ce navigateur pour le site ; si le navigateur l’efface, les salons sur un hôte reviennent depuis l’hôte. Quand une nouvelle version de l’app web est disponible, un avis propose **Recharger** — rien n’est perdu.

Ce qui a besoin du téléphone lui-même n’est pas proposé sur le web : les modèles sur l’appareil, la traduction
et la reconnaissance vocale sur l’appareil, les notifications quand le navigateur est fermé, le déverrouillage par empreinte et les machines
sur votre réseau local.

## Centre d’aide

**help.vexyline.com** répond à partir de ce même manuel — cherchez dans la grande zone — et propose des formulaires pour
le reste : impossible de se connecter, offres et paiements, signaler un contenu sur Vexyline Cloud, vos données, quelque chose
qui ne marche pas, hébergement et domaines. Chaque formulaire donne un lien pour suivre votre demande et répondre ;
les réponses arrivent aussi par e-mail.

**Plusieurs projets sur une machine Cloud** : chacun a son propre port dans la machine (jusqu’à huit en même temps), donc chaque adresse ouvre sa propre app. Dans un serveur, chaque membre qui peut voir sa Bibliothèque voit les projets du serveur — qui héberge chacun, son adresse et son état ; seul son propriétaire le déploie, l’arrête ou le supprime (il tourne sur ses machines et son forfait).

## Vexyline Chess

Vexyline Chess est une application d’échecs complète, dessinée par l’application elle-même, livrée dans son propre fichier : dans la Bibliothèque, touchez **+** → **Importer depuis des fichiers** et choisissez `vexyline-chess.zip` — elle arrive comme une application. Importer un `.zip` plus récent du même nom la met à jour. Jouez en ligne avec des personnes d’une conversation de votre hôte (chaque coup est vérifié des deux côtés : le bon joueur, le coup suivant, la même position, un coup légal), contre l’ordinateur à trois niveaux, ou à deux sur un même appareil. Ouvrez des parties de Lichess, Chess.com ou de toute autre application (PGN), enregistrez les vôtres, et consultez votre bilan et votre classement. La barre à côté de l’échiquier montre où en est la partie : l’évaluation de Stockfish depuis le cloud de Lichess quand il connaît la position, sinon l’estimation de l’application (elle indique laquelle). **Analyser** interroge un assistant sur votre partie, et l’assistant peut dessiner sur votre échiquier : flèches, cases, chaleur et signes courts. Sous **Apparence**, choisissez un échiquier et un jeu de pièces. Comme toute application, vous pouvez la modifier ou l’enrichir avec un assistant.
