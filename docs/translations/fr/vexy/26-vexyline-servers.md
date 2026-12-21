# Hôtes et serveurs Vexyline

Deux choses différentes partagent un mot, alors l’app les distingue :

- un **hôte** est un backend Vexyline — le cloud Vexyline, ou `vexyline-server` qui tourne sur votre propre ordinateur. C’est là que vos appareils se synchronisent et que vivent les serveurs. Les hôtes sont dans **Paramètres → Connexions**.
- un **serveur** est un espace partagé avec des salons, des personnes et des rôles (comme un serveur Discord). Les serveurs vivent sur un hôte et se créent et se rejoignent depuis **Salons → Ajouter**.

Un hôte garde vos conversations synchronisées entre vos téléphones, tablettes et ordinateurs — et accueille des espaces partagés avec des salons, beaucoup de personnes et beaucoup d’assistants, du travail qui continue pendant que votre téléphone dort, des notifications et des appels. Vous pouvez faire tourner **le vôtre** (chez vous, sur un ordinateur ou un NAS) ou utiliser celui qui est hébergé. L’app fonctionne pleinement sans aucun.

## Appareils et Connexions

Paramètres a deux endroits pour cela :

- **Appareils** — ce téléphone et chaque appareil connecté avec vous sur chaque hôte : **Lier ce téléphone**, **Ajouter un autre appareil** (un code QR à scanner sur l’autre appareil — partagez-le en image ou en lien) et **Déconnecter** un appareil.
- **Connexions** — les hôtes qu’utilise ce téléphone : le **cloud Vexyline** (quand il est disponible) et vos hôtes personnels ou personnalisés, chacun avec son état (connecté, hors ligne — nouvelle tentative). Plusieurs à la fois, c’est possible. Touchez-en un pour **Synchroniser ma Bibliothèque**, l’e-mail, **Reconnecter**, **Délier**.

## Lier un hôte

Paramètres → **Appareils et connexions** (sous Intelligence) → **Connexions** → **Lier un hôte**. Touchez l’**appareil photo** pour scanner le code QR affiché par votre hôte, ou collez son lien. Toucher un champ ouvre la fenêtre en pleine hauteur.

Lier **le même hôte à nouveau** depuis le même téléphone reconnecte l’appareil de ce téléphone — cela n’ajoute jamais une seconde copie du téléphone à vos appareils. **Délier** déconnecte l’appareil de ce téléphone sur l’hôte. Tant qu’un hôte est injoignable, Appareils propose **Réessayer** au lieu de *Ajouter un autre appareil*.

Les cadres QR (une invitation, un nouvel appareil) ont trois boutons ronds : **Copier**, **Partager le lien** et **Partager l’image**.

- **Lien d’appairage** (recommandé) : l’hôte affiche un lien qui commence par `vexyline://pair?` (et un code QR dans sa fenêtre). Collez-le. Le premier téléphone qui l’utilise devient le **propriétaire** du serveur ; vous pouvez choisir un identifiant, un nom et un mot de passe pour vous connecter plus tard depuis d’autres appareils (tout est facultatif). Un lien ne fonctionne qu’une fois et pour un temps limité.
- **Adresse et mot de passe** : pour un compte qui a déjà un mot de passe — tapez l’adresse du serveur (par exemple `192.168.1.20:7480`), votre identifiant et votre mot de passe.

L’app vérifie que le lien mène au serveur qui l’a créé ; un lien qui pointe ailleurs est refusé avant que quoi que ce soit ne soit envoyé.

## Vos appareils

Paramètres → **Appareils** : pour chaque serveur, vos appareils dessus, **Ajouter un autre appareil** (un lien à usage unique valable 10 minutes — ouvrez-le sur l’autre appareil) et **Déconnecter** un appareil (il perd l’accès aussitôt). Vexyline Cloud est listé en premier. Touchez un appareil pour ses détails — son système, le navigateur ou l’app qu’il utilise, sa dernière adresse et son pays (un drapeau à côté de son nom), quand il s’est connecté, quand il a été vu pour la dernière fois, si les notifications lui parviennent — et **Déconnecter tous les autres appareils** retire tous les appareils sauf celui-ci (un indicateur tourne jusqu’à la fin). Dans l’app web, cet appareil s’appelle « ce navigateur ». Paramètres → **Connexions** → un serveur : **Reconnecter**, **Sessions en cours** (les appareils connectés à cet hôte uniquement) et **Délier** (ce téléphone se déconnecte ; rien n’est supprimé sur le serveur).

**Déconnecté d’un hôte** (il indique *Déconnecté*, ou cet appareil a été déconnecté depuis un autre) : ouvrez-le dans Paramètres → Connexions — un champ de mot de passe et **Se reconnecter** s’y trouvent. Le même hôte et le même compte reviennent avec tout ce qui est sur cet appareil ; inutile de délier puis relier.

## Le code QR de votre hôte, à tout moment

Dans la fenêtre où tourne `vexyline-server`, tapez `link` et appuyez sur Entrée : un code QR s’affiche (et un lien, valable 10 minutes, une seule fois) qui ajoute un appareil au compte du propriétaire ; `link <handle>` le fait pour un autre compte.

## Le serveur propre à votre organisation

Les organisations peuvent faire tourner Vexyline sur leurs propres serveurs avec une licence auto-hébergée : tout reste sur leurs machines, et l’app fonctionne de la même façon. Si votre équipe en a un, connectez-vous avec **Utiliser un autre serveur** et saisissez son adresse (par exemple `https://cloud.example.com`), ou scannez le code QR que votre équipe partage. Pour obtenir une licence pour votre organisation, utilisez le formulaire **Vexyline pour votre organisation** dans le Centre d’aide. Un serveur sans licence fonctionne en essai pour 5 comptes au plus.

## Garder un salon synchronisé

Dans un salon : **⋮ → Garder synchronisé…**. Le salon et son historique partent vers votre serveur (les plus anciens d’abord), et à partir de là tout reste synchronisé avec vos autres appareils : nouveaux messages, modifications, suppressions et nom du salon. Un salon que vous créez sur un autre appareil synchronisé apparaît ici de lui-même ; supprimer un salon synchronisé le supprime aussi sur vos autres appareils. **⋮ → Synchronisé avec … — arrêter** y met fin (le serveur garde sa copie). Les messages écrits hors ligne partent quand le serveur est de nouveau joignable, dans l’ordre, jamais deux fois.

Photos, vidéos et enregistrements accompagnent leurs messages : chaque fichier est envoyé une fois et téléchargé sur vos autres appareils quand le message arrive.

## Synchroniser votre Bibliothèque

Paramètres → **Connexions** → un hôte → **Synchroniser ma Bibliothèque**. Choisissez ce que cet hôte garde : documents et notes, photos et enregistrements, apps, workflows, projets (avec leurs fichiers), vos assistants — et tous les dossiers ou seulement certains. L’hôte stocke ce que vous synchronisez, et la personne qui le gère peut le lire ; ne synchronisez donc que ce que vous acceptez d’y garder. L’envoi tourne comme une tâche que vous pouvez suivre dans **Tâches**. Vos éléments, dossiers, photos et enregistrements partent vers le serveur et restent synchronisés sur chaque appareil où c’est activé : nouveaux éléments, modifications, renommages, suppressions. Si le même élément a été modifié sur deux appareils avant qu’ils aient pu se synchroniser, les deux versions sont gardées — l’autre apparaît comme « … (copie en conflit) », et vous gardez celle que vous voulez. Les projets (espaces de travail, apps faites de fichiers) se synchronisent avec leurs fichiers : un fichier modifié monte un instant après son enregistrement et arrive sur vos autres appareils.

**Supprimer, c’est pour toujours.** Un élément que vous supprimez quitte aussi l’hôte, sur chaque appareil, et rien n’en est gardé là-bas. Seul ce que vous supprimez est supprimé sur l’hôte : si de nombreux éléments quittent un appareil d’eux-mêmes en même temps (une mise à jour, un autre onglet qui enregistre une copie plus ancienne), l’hôte les garde et les renvoie. Une suppression faite hors ligne est envoyée quand l’hôte revient.

**La Bibliothèque d’un serveur** appartient à tout le monde : un élément n’en part que lorsque quelqu’un l’y supprime volontairement — jamais parce qu’il a quitté un appareil (déconnexion, navigateur vidé). Supprimer un élément de la Bibliothèque d’un serveur est **définitif** : il disparaît pour chaque membre et rien n’en est gardé sur l’hôte, donc l’app demande d’abord et le dit. Seuls les membres autorisés à modifier la Bibliothèque peuvent supprimer. Supprimer un espace de travail qui tourne en ligne comme projet laisse le projet tourner avec ses données, mais il ne peut plus être mis à jour ni redémarré à partir de ces fichiers.

## E-mail et mot de passe oublié

Votre profil (touchez votre nom dans Paramètres) → **Paramètres du compte**, une page avec votre e-mail et votre mot de passe (et, pour Vexyline Cloud, votre compte sur vexyline.com et **Supprimer mon compte**). Le profil lui-même montre, sous votre bio, la ligne Cloud (connecté, vos serveurs là-bas, si votre Bibliothèque se synchronise) et trois boutons : **Paramètres du compte**, **Offre et crédits**, **Synchronisation et appareils**. L’adresse est toujours affichée masquée (`al•••@ex•••.com`) — l’app ne l’affiche jamais en entier.

- **Changer le mot de passe** : votre mot de passe actuel, puis le nouveau deux fois. Vos autres appareils doivent se reconnecter ; celui-ci reste connecté.
- **Ajouter / changer l’adresse e-mail** : la nouvelle adresse et votre mot de passe. Un code part vers la nouvelle adresse — et, si vous avez déjà une adresse confirmée, un autre vers l’ancienne. L’adresse ne change que lorsque les deux codes sont saisis, donc personne qui n’a que votre téléphone en main ne peut déplacer votre compte.
- **Confirmer** : une adresse pas encore confirmée affiche **Confirmer l’e-mail** dans Paramètres du compte — un code part vers cette adresse (l’app l’affiche toujours masquée) ; saisissez-le et l’adresse est confirmée.
- Une adresse e-mail appartient à un seul compte. Vous pouvez vous connecter avec votre @identifiant ou votre adresse.
- **Mot de passe oublié ?** (à la connexion) envoie un code à votre adresse — même une que vous n’avez jamais confirmée — pour en définir un nouveau ; chaque appareil doit ensuite se reconnecter.

Les e-mails arrivent dans la langue de votre app. Un serveur que vous faites tourner chez vous garde les e-mails dans un dossier, sauf si son propriétaire connecte un service de messagerie.

## Serveurs : des salons avec d’autres personnes

Un **serveur** est un espace partagé — votre équipe, votre famille ou votre classe — avec ses propres salons, membres et autorisations. Il vit sur un hôte lié (le vôtre chez vous, ou celui qui est hébergé).

- **En créer un** : sur l’écran Salons, touchez **Ajouter** (la première bulle de la barre du haut) → **Créer un serveur**. Il a son propre écran : un nom, son objet, une image (facultative) et — avec plus d’un hôte lié — l’hôte sur lequel il vit. Il commence avec un salon nommé *general*, et vous en êtes le **propriétaire** (vous pouvez tout faire).
- **Rejoindre** : Salons → **Ajouter** → **Rejoindre un serveur** ouvre *Rejoindre un serveur* : le lien d’invitation est rempli depuis le presse-papiers (ou scannez son code QR avec le bouton appareil photo). Le lien d’appairage d’un hôte n’est pas une invitation — c’est indiqué. Si vous êtes nouveau sur cet hôte, choisissez un identifiant et un mot de passe : votre compte y est créé par l’invitation. Votre téléphone doit pouvoir joindre ce serveur (même Wi-Fi, un VPN comme Tailscale, ou une adresse publique — demandez à la personne qui le gère).
- **Ses salons** apparaissent dans la liste des Salons ; touchez la bulle du serveur dans la barre du haut pour ne voir qu’eux. Les messages des autres affichent leur nom.
- **Nouveau salon** : avec le serveur sélectionné, touchez le **+** rond — le même écran Nouveau salon que d’habitude, créé dans le serveur, avec un choix d’**espace** (il faut le droit de gérer les salons).
- **Les espaces** regroupent les salons d’un serveur (comme des dossiers) : dans le serveur, **Ajouter** → **Créer un espace** ouvre son propre écran (il faut le droit de gérer les salons). Les espaces se trouvent dans la barre du haut après les membres ; touchez-en un pour ne voir que ses salons, touchez de nouveau pour tout voir. Avec un espace ouvert, un nouveau salon y est placé.
- **Une personne** — un membre, un contact, ou quelqu’un qui a écrit dans un salon : touchez-la pour UNE fiche de profil : son nom, son **@identifiant** (touchez pour copier), l’hôte de son compte, quand elle a rejoint, ses **rôles** (ceux qui peuvent attribuer des rôles touchent pour en donner ou en retirer un). Le **⋮** de l’en-tête : l’ajouter ou la retirer des **contacts**, **Notifications**, **Bloquer** (vous ne voyez plus ses messages), et pour ceux qui en ont le droit, **Retirer du serveur** (expulser) ou **Bannir** (elle ne peut pas revenir, même avec une invitation).
- **Notifications** pour une personne ou un serveur : un interrupteur, puis **Mettre en sourdine pendant…** — un curseur de 15 minutes à des heures, des jours et des semaines jusqu’à **pour toujours** ; à mesure que le temps passe, le curseur recule avec lui.
- **Les espaces** ont **#** pour icône. Touchez-en un et l’en-tête l’affiche ; son **⋮** propose **Modifier l’espace** (son nom, sa description et ses **assistants par défaut**), **Nouveau salon** et **Copier le lien**.
- **Un assistant** dans la barre du haut du serveur : touchez-le pour voir les salons où il se trouve ; **+** crée un nouveau salon où il est déjà présent. Ajouter un assistant à un salon de serveur ne propose que les assistants du serveur.
- **Les infos du serveur** : touchez son image et son nom dans l’en-tête — une fenêtre avec son propre en-tête (les notifications y sont), sa description, ses membres, ses salons et espaces, l’hôte sur lequel il vit. Les propriétaires y modifient directement le nom, la description, l’**image** (touchez-la), le **#identifiant** du serveur et **Toute personne ayant le lien peut rejoindre** ; **Copier le lien d’invitation** copie `vexyline://join?…` pour les personnes du même hôte.
- **Les infos d’un salon** dans un serveur listent les **personnes qui y ont écrit** (pas les assistants), vingt à la fois avec **Afficher plus**.

### Messages en direct, saisie et alertes

Les messages des autres arrivent **dès qu’ils sont envoyés** (l’hôte les pousse), et pendant que quelqu’un tape, une ligne sous la conversation indique **… est en train d’écrire**. Quand l’app n’est pas sur cette conversation, une **notification du téléphone** affiche le message (touchez-la pour ouvrir le salon) — sauf si cette personne ou ce serveur est en sourdine, ou si la personne est bloquée.

### Qui peut vous joindre, et les personnes bloquées

**Paramètres → Accessibilité → Qui peut me joindre** indique, pour votre compte sur chaque hôte (Vexyline Cloud en premier), qui peut **vous écrire et vous inviter dans des salons** (un premier message crée un salon, c’est donc la même règle) et qui peut **vous appeler** : Tout le monde, Mes contacts ou Personne. L’hôte l’applique ; quelqu’un que vous n’autorisez pas apprend seulement que vous ne pouvez pas être joint de cette façon. Vos **contacts** et les personnes que vous **bloquez** sont gardés sur votre compte, si bien que chacun de vos appareils a la même liste — **Paramètres → Sécurité et confidentialité → Personnes bloquées** les affiche et les débloque.

**Se déconnecter** (Paramètres → **Se déconnecter**) déconnecte aussi cet appareil de vos hôtes : les salons, éléments de Bibliothèque et contacts venus de votre compte quittent cet appareil, avec leurs messages (se reconnecter les ramène), tandis que les salons créés sur cet appareil restent, sans plus être synchronisés. Un appareil que vous déconnectez depuis un autre appareil fait de même dès qu’il apprend qu’il a été déconnecté. **Se déconnecter de Vexyline Cloud** ou **Se déconnecter de** votre propre serveur (la dernière ligne des Paramètres, si vous vous êtes connecté avec **Utiliser un autre serveur**) et **Délier** un hôte (Paramètres → Connexions) font la même chose pour cet hôte seul : ce qui en vient quitte cet appareil, ce qui a été créé ici reste.

**Quand l’app est fermée**, votre hôte envoie lui-même la notification (via le service push du téléphone) : chaque hôte lié apprend l’adresse push de ce téléphone quand il se connecte. Ce que vous avez mis en sourdine, qui vous avez bloqué, **Seulement quand on me mentionne** et **Afficher le texte du message** (la fenêtre Notifications d’un serveur) sont aussi communiqués à l’hôte, qui ne pousse donc jamais ces éléments. Une réponse que votre assistant termine sur l’hôte pendant votre absence sonne aussi.

### Les assistants qui répondent sur votre hôte

Un assistant peut répondre **sur votre hôte** plutôt que sur ce téléphone — il répond alors dans vos salons synchronisés et dans les serveurs **pendant que votre téléphone dort**. Ouvrez l’assistant → onglet **Modèle** → **Répond sur** → **Mon hôte**. Il y répond avec ce qu’indique **Répond avec** (son premier fournisseur et modèle) — sa clé est scellée vers l’hôte depuis ce téléphone ; il n’y a rien d’autre à remplir. En option, des **jetons par jour** — une fois épuisés, il s’arrête jusqu’au lendemain et vous prévient. **Aujourd’hui : … jetons** montre ce qu’il a utilisé. Ses instructions suivent ses modifications d’elles-mêmes.

**Les serveurs passent d’abord par l’hôte** : quand vous ajoutez l’un de vos assistants à un serveur, ses instructions et son modèle vont vers l’hôte du serveur, si bien que **tout le monde là-bas peut l’interroger**, que votre téléphone soit éveillé ou non (un assistant dont le premier modèle tourne sur ce téléphone continue de répondre d’ici). Dans les salons d’un serveur, seuls les assistants de ce serveur peuvent être interrogés, et un @identifiant tapé reste dans le message.

Sur l’hôte, il travaille avec la **Bibliothèque du serveur** comme sur un téléphone : il liste et lit les éléments (les dossiers qu’il peut utiliser) et y garde les résultats — dans un dossier adapté — plutôt que dans la Bibliothèque de quelqu’un. Sur un téléphone, pareil : ce qu’un assistant crée dans un salon de serveur (documents, apps) va dans la Bibliothèque du serveur, et il peut ranger des choses dans des dossiers existants.

Où il répond : dans un salon où il est le **seul assistant**, à chaque message ; ailleurs, quand quelqu’un le **@mentionne**. Sa réponse grandit dans le salon à mesure qu’elle s’écrit, et il peut envoyer une **notification** quand quelque chose demande de l’attention (à tout le salon, ou à vous seul). Dans un serveur, l’écran Assistants du serveur indique où chacun répond.

### Les clés sur l’hôte — comment elles sont gardées

Paramètres → Connexions → l’hôte → **Clés sur l’hôte** (les clés propres à un serveur : son écran Assistants → **Clés sur l’hôte**, pour les personnes qui gèrent les assistants). Une clé :

- part vers l’hôte **une seule fois** et n’est **plus jamais affichée** — ni à vous, ni à personne ; la liste montre son nom, ses quatre derniers caractères et sa dernière utilisation ;
- est **chiffrée** sur l’hôte avec sa **clé maîtresse**, qui n’est pas dans la base de données de l’hôte (un fichier créé au premier démarrage, ou issu du gestionnaire de secrets de l’hôte) — une base copiée ou une sauvegarde ne contient aucune clé utilisable ;
- n’est ouverte que **pour l’appel de modèle** qui en a besoin, dans le programme de l’hôte ; l’agent de code et toute commande qu’il exécute **ne la voient jamais** (l’hôte fait les appels de modèle pour eux).

Ce que personne ne peut honnêtement promettre : la machine qui appelle le fournisseur garde la clé en mémoire pendant l’appel. Sur **votre propre hôte**, cette machine est à vous. Sur un serveur **géré par quelqu’un d’autre**, utilisez une clé avec une **limite de dépense** — ou laissez l’assistant répondre sur votre téléphone.

### Le travail sur votre hôte

**Tâches** est une seule liste : ce qui tourne sur ce téléphone et ce qui tourne sur vos hôtes, sous forme des mêmes lignes — la tâche d’un hôte porte une petite **marque d’hôte** sur son anneau et le nom de l’hôte dans sa ligne, avec **Annuler** pendant qu’elle tourne. Les réponses d’un assistant qui répond **comme une personne** ne sont pas listées. Pour faire avancer un projet pendant que votre téléphone dort, demandez-le, dans un salon, à un assistant qui répond sur votre hôte — il modifie les fichiers du projet là-bas et ils reviennent dans le projet (l’hôte doit avoir son agent activé — `--agent-worker`).

Touchez une tâche pour l’ouvrir **en direct** : un petit terminal noir avec chaque étape, chaque fichier et chaque phrase au fil de l’eau, et un bouton rouge pour l’arrêter. Quand une tâche s’arrête parce qu’elle a besoin de quelque chose de votre part, vous recevez une notification (**Une tâche a besoin de vous**), la tâche est marquée **Besoin de vous**, et sa question est la dernière ligne — tapez la réponse à cet endroit et la tâche continue.

**Compiler un jeu.** Un projet de jeu Bevy a **⋯ → Compiler**. La fenêtre liste chaque hôte lié et chaque ordinateur connecté (Exécuteur de commandes), et dit pourquoi l’un d’eux ne peut pas compiler — sur un service hébergé comme le cloud Vexyline, la compilation est une fonction **Premium** ; sur votre propre hôte, il faut l’agent de code. Choisissez **Release** (petit et rapide) ou **Debug** (plus rapide à compiler). Sur un hôte, la compilation tourne en arrière-plan et vous recevez une notification ; sur un ordinateur, la fenêtre la suit étape par étape, et le jeu — gros .wasm compris — revient dans le projet, prêt à jouer. Un assistant peut faire de même avec son outil **build_game**. Si le jeu est plus gros que ce qui se synchronise vers les téléphones (la limite de l’hôte ou de l’offre), la page du jeu indique **Compilé — trop gros**, avec ce qu’il faut alléger ; un jeu jamais compilé l’indique à la place.

### Les liens qui ouvrent l’app

`vexyline://pair…` (lier un hôte), `vexyline://invite…` (une invitation) et `vexyline://join…` (un serveur ouvert) ouvrent l’app sur la bonne fenêtre, déjà remplie.

### Identifiants et mentions

Les personnes ont des **@identifiants** ; les serveurs et les espaces ont des **#identifiants**. Dans un message, tapez **@** pour les personnes ou **#** pour les espaces et serveurs — des suggestions apparaissent (dans un serveur, ses espaces d’abord, puis les serveurs du même hôte). Touchez une mention dans un message pour ouvrir cette personne, cet espace ou ce serveur ; un serveur dont vous ne faites pas partie propose de le **rejoindre** quand il est ouvert à tous. On peut aussi rejoindre par identifiant : Salons → **Ajouter** → **Rejoindre un serveur** accepte `#handle`. Chaque serveur a un #identifiant — un nouveau serveur le reçoit à partir de son nom (`Design Team` → `#design-team`), et ceux créés avant en ont reçu un aussi ; les propriétaires peuvent le changer mais pas le supprimer. Touchez-le dans les infos du serveur pour le copier (un ✓ s’affiche). Une longue description s’ouvre avec **Afficher plus**.

Les fournisseurs d’un serveur (paramètres du serveur → fournisseurs des assistants) proposent d’abord **Vexyline Cloud** sur un serveur du Cloud : ses modèles sans rien à saisir — ce qu’utilisent les assistants du serveur est payé par l’offre et les crédits du membre qui l’a ajouté. Un de vos assistants qui répond avec Vexyline Cloud peut aussi répondre sur l’hôte (« Répond sur » : Vexyline Cloud en premier) ; l’hôte utilise sa propre clé pour vous, donc redémarrer l’app ne le casse jamais.

### Assistants par défaut

Paramètres → **Assistants** (en mode serveur) liste les assistants du serveur avec un interrupteur **Par défaut** : les assistants par défaut sont ajoutés à chaque nouveau salon. Un espace a ses propres valeurs par défaut — choisies lors de **Créer un espace**, modifiées dans **Modifier l’espace** (**Enregistrer** est en haut). Touchez un assistant pour sa fenêtre : quels **dossiers** de la Bibliothèque du serveur il peut lire (tous, ou certains) et **Retirer du serveur**.

### Inviter

Tout est dans UNE seule fenêtre : dans le serveur, **Ajouter** dans la barre du haut (ou **+** sur *Membres et invitations*), avec **‹** pour revenir :

- **Inviter un assistant** — l’un des vôtres (cherchez dans la liste) ; il apparaît dans la barre du haut du serveur et sur *Membres et invitations*. Les appareils de son propriétaire répondent pour lui. Il faut le droit d’ajouter des assistants.
- **Inviter un contact** — des personnes que vous connaissez **sur le même hôte** (vos contacts là-bas, et les personnes de vos autres serveurs là-bas) ; elles sont ajoutées aussitôt.
- **Lien d’invitation** — un lien valable **7 jours** avec son code QR (**Nouveau lien** en crée un autre), ou le lien **Permanent** du serveur : il n’expire jamais, affiche le même lien à chaque fois, et **Remplacer le lien permanent** en crée un nouveau s’il est arrivé chez les mauvaises personnes. Des liens de 7 jours peuvent toujours être créés à côté. Seules les personnes ayant le droit d’inviter les voient.

### Contacts

Salons → **Ajouter** → **Ajouter un contact** : avec un hôte lié (le cloud Vexyline ou le vôtre), tapez son **@identifiant** là. Un contact appartient à cet hôte (un compte est propre à chaque hôte) et c’est quelqu’un que vous pouvez ajouter à vos serveurs sur cet hôte.

La fiche d’une personne (touchez son avatar n’importe où) a **Message**, une **cloche** (ses notifications : la mettre en sourdine un moment ou jusqu’à ce que vous la réactiviez) et un bouton **personne +** qui l’ajoute à vos contacts ; une fois ajoutée, il affiche une coche, et le toucher à nouveau la retire (après confirmation). Une personne en sourdine a une petite marque de sourdine à côté de son nom. Chaque fenêtre peut être tirée vers le bas par sa partie haute, pas seulement par la poignée.

### L’apparence d’un serveur

Un serveur a un avatar et une **image d’en-tête** (⋯ dans ses infos → **Modifier le serveur** → **Ajouter une image d’en-tête** ; elle est redimensionnée sur le téléphone avant l’envoi). Sa fenêtre d’infos les montre, avec son #identifiant et sa description ; **⋯** contient la modification, les notifications, les membres et invitations, et le lien pour rejoindre. Les espaces ont une **icône et une couleur** (préréglages, ou le dernier cercle pour n’importe quelle couleur). Votre propre image et votre couleur (Paramètres → le cadre en haut → **⋯**) vont aussi vers vos hôtes, pour que les personnes de vos serveurs les voient ; l’image d’en-tête et la couleur d’un assistant le suivent dans les serveurs.

### Paramètres du serveur

En mode serveur, Paramètres ne montre que le serveur, dans les mêmes groupes que vos propres paramètres :

- **Votre profil** — le cadre en haut : votre compte sur l’hôte du serveur (le cloud Vexyline ou le vôtre), vos rôles et ce que vous pouvez y faire. (Hors des serveurs, le même cadre vous montre sur ce téléphone et votre compte sur chaque hôte lié.) Touchez votre nom dans votre profil pour le changer sur place, et la ligne en dessous pour écrire quelques mots sur vous (une bio, sur Vexyline Cloud) ; les autres la voient sur votre profil, avec la marque PRO / PLUS de votre offre.
- **Serveur** — **Infos du serveur** (son avatar, son nom et sa description, pour ceux qui le gèrent) et **Notifications** (mettre tout le serveur en sourdine).
- **Personnes** — **Membres et invitations** : **Tous les membres** (cherchez, touchez-en un pour sa fiche ; **⋮** sur une ligne pour retirer ou bannir), **Utilisateurs bloqués** (les bannis, avec **Débannir**) et les **liens d’invitation** actifs (**Révoquer** — un indicateur tourne pendant la révocation). **+** ouvre la fenêtre d’invitation. **Rôles et autorisations** : **@everyone** (ce que chaque membre peut faire) et les **rôles** — **Nouveau rôle** (un nom, une couleur, ses autorisations, groupées : salons et messages, personnes, assistants, Bibliothèque et travail, appels, et Administrateur — seules les autorisations réellement vérifiées aujourd’hui sont affichées), touchez-en un pour le modifier ou le **Supprimer**. Attribuez les rôles depuis la fiche d’un membre. Personne ne donne plus qu’il n’a ; le propriétaire a tout.
- **Intelligence** — **Assistants** (voir *Assistants par défaut* ; pour ceux qui les gèrent, sa partie **Intelligence** contient les fournisseurs, le routage et les serveurs MCP du serveur, ci-dessous) et **Compétences** pour les salons de ce serveur.
- **Sécurité et confidentialité** — **Secrets** (pour ceux qui gèrent les assistants) et **Accessibilité** (à qui s’adresse le serveur).
- **Quitter le serveur**, ou pour son propriétaire **Supprimer le serveur**.

Le cercle d’ajout de la barre des entités et le **+** de la Bibliothèque n’apparaissent que si vous pouvez y ajouter quelque chose.

Les pages Intelligence du serveur (Assistants → Intelligence) :

- **Fournisseurs** : ce avec quoi ses assistants répondent — un nom, compatible OpenAI ou Anthropic, son adresse, sa **clé** (saisie directement dans le formulaire : elle est enregistrée comme l’un des secrets du serveur, liée à cette adresse) et ses modèles. **Depuis ce téléphone** apporte l’un de vos fournisseurs, clé comprise.
- **Routage** : l’ordre dans lequel les fournisseurs répondent pour les assistants réglés sur « le routage du serveur » — quand l’un échoue avant d’écrire un mot (en panne, plus de crédit), le suivant répond. Et si les membres peuvent utiliser leur propre fournisseur par défaut.
- **Serveurs MCP** : des outils sur d’autres services que les assistants du serveur peuvent utiliser sur l’hôte — une adresse, un jeton (saisi dans le formulaire, enregistré comme secret lié à cette adresse), et lesquels de ses outils sont autorisés. **Depuis ce téléphone** apporte l’un des vôtres.

**Secrets** (Sécurité et confidentialité) : les clés et jetons du serveur. Plus jamais affichés une fois enregistrés — pas même à vous. Chacun est enregistré avec **Où il peut être envoyé** — les adresses (une par ligne, par ex. `https://api.openai.com`) vers lesquelles il peut aller ; la liste les montre. Un fournisseur, un serveur MCP ou un assistant ne peut l’utiliser qu’à ces adresses : personne d’autre qui gère le serveur ne peut le diriger vers les siennes. **Depuis ce téléphone** apporte vos clés de fournisseurs et vos secrets (en demandant où ils peuvent être envoyés). Chacun quitte le téléphone **scellé avec la clé propre de l’hôte**, ses adresses scellées avec : seul cet hôte peut l’ouvrir, et les adresses ne peuvent pas être modifiées en chemin (la page montre l’empreinte de la clé de l’hôte ; l’hôte affiche la même au démarrage). Pour utiliser une clé ailleurs, enregistrez-la de nouveau avec la nouvelle adresse.

### Configurer un serveur en le demandant

Dans un salon de votre serveur, écrivez ce qu’il vous faut, par exemple « prépare ce serveur pour une boutique avec un espace d’assistance ». Votre aide lit d’abord le serveur, puis crée les espaces, salons et rôles, ajoute vos propres aides et les place dans les salons. Elle ne fait que ce que vous pourriez faire vous-même, et seulement pour vos propres messages. Elle ne crée jamais un deuxième espace ou salon du même nom. Les rôles qu’elle crée n’incluent jamais Administrateur, Gérer le serveur ni Gérer les rôles : ceux-là, vous les donnez vous-même.

### Fournisseurs, routage et serveurs MCP du serveur

Ce sont les **mêmes écrans** que vos propres Paramètres, pour le serveur : **Fournisseurs** (fournisseurs d’IA — OpenAI, Anthropic, Groq, Gemini, un fournisseur personnalisé compatible OpenAI — **moteurs de recherche** : SearXNG, Brave, Tavily — et **machines** faisant tourner l’exécuteur de commandes), le même formulaire **Ajouter un fournisseur** (service, adresse, modèle, **Récupérer les modèles**, la clé, test), **Routage** et **Serveurs MCP**. Les différences : pas d’en-têtes supplémentaires ; une clé saisie dans le formulaire est scellée vers l’hôte et liée à cette adresse ; **Tester** s’exécute depuis ce téléphone avec une clé saisie ici. **Depuis ce téléphone** apporte l’un des vôtres.

**Routage** contient les **valeurs par défaut** du serveur, comme votre propre Routage : **Chat** (qui répond) et **Recherche web** (le moteur avec lequel cherchent les assistants servis). Sous **Autres tâches**, un fournisseur pour chacune : **Voir les images**, **Traduction**, **Créer des images**, **Voix**, **Reconnaissance vocale**, **Embeddings** (la recherche de la Bibliothèque) et **Détection d’intention**. Les modèles de repli ne sont pas ici : chaque assistant a ses propres modèles suivants, comme sur votre téléphone. Les machines ne sont pas non plus une tâche de routage : ce sont des fournisseurs, et chaque assistant reçoit celles qu’il peut utiliser dans **Comment il répond ici** → **Ce qu’il peut utiliser** → **Machines**. Un assistant peut suivre les valeurs par défaut ou avoir les siennes : avec **Son propre** ordre, chaque tâche affiche **Celui du serveur : …** jusqu’à ce que vous en choisissiez un autre pour lui.

### Comment répond l’assistant d’un serveur

Touchez un assistant dans **Assistants** → **Comment il répond ici** (le vôtre ouvre son éditeur sur l’onglet **Modèle**, avec une partie pour le serveur) :

- **Répond avec** : les réglages de son propriétaire (son téléphone ou son hôte), le **routage du serveur** (ses valeurs par défaut), ou **son propre** ordre — **Chat** et **En cas d’échec**, choisis comme dans Routage. Avec les fournisseurs du serveur, il répond sur l’hôte, pendant que les téléphones dorment, et c’est le serveur qui paie.
- **Instructions ici** : comment il doit aider dans ce serveur (vide : celles de son propriétaire).
- **Les membres peuvent utiliser leur propre fournisseur** : un membre peut alors activer **Lui demander avec mon fournisseur** dans sa fiche — ses @mentions reçoivent une réponse sur son propre téléphone, avec son modèle et sa clé, et les instructions d’ici lui sont partagées.
- **Public** : n’importe qui sur cet hôte peut le trouver (**Rechercher → Assistants**), l’ajouter à ses assistants et lui parler dans ses propres salons — avec le fournisseur du serveur pour répondre.
- **Ce qu’il peut utiliser** : quels serveurs MCP et secrets ; **Jetons par jour**.

Les fournisseurs, secrets, outils, la visibilité publique et le budget du serveur sont décidés par ceux qui gèrent ses assistants ; le propriétaire d’un assistant décide de ses instructions et de la possibilité pour les membres d’apporter leur propre fournisseur.

### Le profil de l’assistant d’un serveur

Sa fiche ressemble aux profils de vos propres assistants : ce **pour quoi il aide**, ce qu’il **retient de vous**, Web / Documents, où il répond, à qui il appartient, ce qu’il lit de la Bibliothèque. Le téléphone de son propriétaire partage ce profil avec le serveur (et de nouveau quand il le modifie). Les boutons ronds : **Message** (son @identifiant dans le salon, ou un nouveau salon avec lui), et **personne +** — **l’ajouter à vos contacts** : il apparaît dans votre barre Salons comme les vôtres, et un salon avec lui est un salon de son serveur (où il répond). Toucher la coche le retire.

Chaque assistant a un **@identifiant** : son nom en un seul mot (Part Part2 → `@part-part2`). La liste @ de la zone de saisie l’insère dans le message, si bien que la mention est un seul lien ; un assistant qui est à la fois le vôtre et celui du serveur n’apparaît qu’une fois. Si vous @mentionnez un assistant qui répond depuis le téléphone de son propriétaire et que ce téléphone est hors ligne, vous en êtes informé aussitôt.

Dans les salons d’un serveur, vous apparaissez sous votre compte sur son hôte (pas comme invité de ce téléphone) ; votre avatar y ouvre votre profil. L’image d’un serveur est gardée sur le téléphone, elle s’affiche donc aussi hors ligne.

### Trouver des assistants

Salons → **Rechercher** → **Assistants** (l’interrupteur au-dessus des résultats) : les vôtres et les assistants publics des serveurs de vos hôtes liés, trouvés d’abord par **@identifiant**, puis par nom, puis par ce qu’ils font. **Ajouter** place un assistant public parmi vos assistants et dans la barre Salons ; un salon avec lui vit sur cet hôte, qui répond. Un assistant de serveur ajouté à vos contacts fonctionne de la même façon : **+** avec lui sélectionné crée un salon ici, synchronisé avec son hôte, qui lui répond.

La recherche s’ouvre aussitôt avec ses pastilles : **Discussions**, **Assistants**, **Serveurs** (les serveurs ouverts de vos hôtes — **Rejoindre**, ou ouvrir un serveur dont vous faites partie) et **Apps** (les apps publiées sur vos hôtes — ou, sans compte, les apps publiées sur Vexyline Cloud — touchez-en une pour ouvrir son propre écran, puis **Ajouter à ma Bibliothèque** en haut et choisissez un dossier). Les assistants, serveurs et apps au-dessus du niveau autorisé dans **Afficher le contenu pour adultes** ne sont pas montrés.

### Notifications quand l’app est fermée

Vos hôtes notifient ce téléphone quand l’app est fermée ou en arrière-plan — messages des personnes, réponses de vos assistants, notification d’un assistant, tâche terminée. Paramètres → **Notifications** vérifie chaque maillon : notifications autorisées, l’**adresse push** de ce téléphone, et pour chaque hôte s’il envoie ici (ou ce qu’a répondu le service push). Touchez un hôte pour **envoyer un test** — touchez, puis quittez l’app pour le voir arriver comme en vrai. Toucher une notification ouvre son salon, y compris quand elle a lancé l’app.

Sur Android, il faut Firebase dans la build (`google-services.json` à côté de `app.config.js`) et la clé FCM dans le projet Expo (`eas credentials`) ; sans eux, le téléphone n’obtient pas d’adresse push et la page le dit.

### Supprimer un serveur

Son propriétaire : paramètres du serveur → **Supprimer le serveur** (encadré en rouge, en bas), puis tapez son nom. Tout le monde le perd aussitôt (salons, Bibliothèque, assistants ; son #identifiant redevient libre). Ses données restent sur l’hôte jusqu’à ce que la personne qui le gère tape `purge-servers` (serveurs supprimés depuis 30 jours ou plus ; `purge-servers 7` pour 7).

### Un serveur dont l’hôte a disparu

Si un hôte n’est plus joignable (il a été éteint, déplacé, ou n’existe plus), ses serveurs resteraient pour toujours dans la barre du haut, car quitter et supprimer nécessitent l’hôte. Il y a deux issues :

- **Quitter** ou **Supprimer le serveur** propose **Retirer de ce téléphone** quand l’hôte ne répond pas.
- Les paramètres du serveur affichent **Retirer de ce téléphone** tant que l’hôte est injoignable.

Retirer un serveur de ce téléphone l’oublie, ainsi que ses salons et ses copies dans votre Bibliothèque. Rien ne change sur l’hôte : si l’hôte revient, liez-le de nouveau et les serveurs reviennent.

### Contenu pour adultes

Le propriétaire d’un serveur définit à qui il s’adresse — **Tout le monde**, **13+**, **16+** ou **18+** (paramètres du serveur → **Sécurité et confidentialité** → **Accessibilité** ; le changement est immédiat). Les infos du serveur et ses assistants portent alors une petite marque neutre avec le niveau. Dans vos Paramètres → **Accessibilité** → **Filtres**, vous choisissez jusqu’à quel niveau vous voyez les serveurs, leurs assistants publics et les apps dans la recherche (seulement ce qui est pour tout le monde, par défaut).

### L’apparence d’une réponse depuis l’hôte

Un assistant qui répond sur un hôte montre son travail comme sur votre téléphone — ou parle comme une personne. Son éditeur → **Modèle** → **Répond sur** → **Mon hôte** → **Ses réponses** :

- **Montrer son travail** : sa bulle apparaît aussitôt avec un indicateur, comme sur votre téléphone ; les étapes qu’il suit (recherches, commandes, fichiers, **Chargement du web** quand il charge un groupe d’outils), ce qu’il dit entre elles, les éléments qu’il crée sous forme de cartes dans la réponse, et les mêmes **Infos du message** qu’une réponse du téléphone — **Répondu sur**, la chronologie (l’hôte qui prépare, le fournisseur qui réfléchit, l’écriture, les outils), **Comment il en est arrivé là** étape par étape, les modèles utilisés et les jetons — pour le travail technique.
- **Comme une personne** : seulement ses mots — pas d’étapes, ni modèle ni fournisseur dans les infos du message, et son travail n’est pas listé dans Tâches — pour un compagnon.

Les compagnons et personnages commencent en **Comme une personne** ; les autres en **Montrer son travail**. Pendant qu’il travaille, **… est en train d’écrire** reste affiché tout du long. Si la connexion tombe au milieu, la réponse reste telle quelle et se termine quand l’hôte réessaie. Il lit les messages envoyés **pendant qu’il travaille** avant son étape suivante (« stop », « fais aussi X »), et il peut décider de **ne rien envoyer** (quand quelqu’un lui a demandé de se taire). Sur l’hôte, il utilise aussi ses **modèles suivants** de « Répond avec » quand le premier échoue avant d’écrire un mot.

### Commandes et fichiers sur un hôte

Un assistant qui répond sur un hôte peut exécuter des commandes et créer des fichiers (un zip, une image convertie) — sur le premier qui s’applique :

1. **la machine de son propriétaire** — **Répond sur** → **Sa machine** (un de vos exécuteurs de commandes que l’hôte peut joindre ; son jeton est scellé vers l’hôte). Dans un serveur, cela fonctionne pour les personnes autorisées à **laisser les assistants exécuter du code** ;
2. **une machine du serveur** qui lui a été attribuée (**Comment il répond ici** → **Machines**), pour les personnes autorisées à laisser les assistants exécuter du code ;
3. **le bac à sable de l’hôte**, quand l’hôte tourne avec `--sandbox bwrap` (isolé : pas de réseau, seul le dossier de la conversation est modifiable) ou `--sandbox plain` (uniquement sur votre propre machine).

Il y copie des éléments de la Bibliothèque, travaille dessus, et rapporte les résultats sous forme de nouveaux éléments (dans le salon d’un serveur : sa Bibliothèque ; dans le vôtre : votre Bibliothèque).

**Hybride** : une réponse que ce téléphone est en train d’écrire quand vous quittez l’app quelques secondes est confiée à l’hôte du salon (quand il est en ligne et peut faire tourner ce modèle) — avec les étapes déjà faites : l’hôte reprend à partir de là au lieu de recommencer, et ses Infos du message indiquent **Transféré à l’hôte**.

### Appels

Le bouton téléphone avant ⋯ dans un salon y démarre un **appel** — ou rejoint celui en cours (le bouton est alors vert, et la barre des participants montre qui y est avec leur photo ; touchez-la pour ouvrir l’appel). Un appel est une session que l’on rejoint et quitte, comme un salon vocal : votre **micro et votre caméra sont coupés** quand vous rejoignez. L’écran d’appel montre tout le monde — leur caméra ou leur écran partagé, sinon leur photo dans un cercle qui s’illumine quand ils parlent — avec des boutons pour le micro, la caméra (et **changer de caméra**), le partage d’écran et quitter. **⋯** en haut à droite ouvre les actions de l’appel : **Inviter à l’appel** (choisissez des personnes — celles du salon d’abord, puis les membres du serveur — et elles sont appelées ; dans un serveur il faut **Appeler d’autres membres**), changer de caméra, la **discussion du salon** (le salon lui-même — l’appel continue) et les **Sous-titres en direct** : activés pour tout le monde dans l’appel — ce que dit chacun s’affiche sur l’appel pendant qu’il parle (sa ligne grandit, puis se fige à sa pause), et une ligne dans une autre langue en reçoit une dans la vôtre en dessous (Paramètres → Salons → Traduire les sous-titres d’appel). L’appareil de chacun transcrit son propre micro avec sa Transcription vocale (celle de Vexyline Cloud, ou celle du Routage) ; rien n’est envoyé quand personne ne parle, et l’hôte transmet les lignes sans les garder. Sur un téléphone, vous voyez les sous-titres de tout le monde ; vos propres paroles sont sous-titrées quand vous appelez depuis l’app web (l’appel d’un téléphone occupe le micro).

Dans l’**app de bureau Linux**, les appels passent par le moteur d’appel propre à l’app, car le moteur web du système (WebKitGTK) est compilé sans WebRTC sur la plupart des distributions. Tout fonctionne dans l’app : la voix avec annulation d’écho et suppression du bruit, votre caméra, le partage d’écran (votre bureau demande quel écran ou quelle fenêtre — GNOME et KDE le font via leur portail de partage d’écran), ainsi que les messages vocaux et la dictée. La vidéo est en VP8, que tous les navigateurs et téléphones affichent.

Sa vidéo est nette : les caméras partent en HD (1280×720, 30 images par seconde) et les écrans partagés en Full HD (1920×1080, 15 par seconde) pour que leur texte reste lisible ; un ordinateur plus lent envoie une image plus petite plutôt que de saccader, une image abîmée en route est réparée aussitôt (celui qui regarde demande une nouvelle image clé), et ce que vous recevez est dessiné à la taille où il est affiché — un écran partagé sur la scène en pleine résolution, une petite vignette à moindre coût. Les messages vocaux, la lecture à voix haute et les autres sons sont aussi lus par l’app elle-même (WAV, MP3, AAC, Vorbis, FLAC) : ils fonctionnent sans les plugins de GStreamer.

**Comment un appel est disposé** : à deux — l’autre personne en grand et vous dans un coin ; quelques-uns — une grille à la taille de votre écran (des vignettes larges sur un écran large) ; beaucoup — autant qu’il en reste lisible, ceux qui ont parlé en dernier d’abord, avec **+N** pour les autres ; un écran partagé, ou quelqu’un que vous touchez, prend la scène et tous les autres sont dans une bande à côté (en dessous sur un téléphone). Le bouton de disposition en haut de l’appel alterne **Auto**, **Grille** (tout le monde à la même taille) et **Orateur** (qui parle, en grand — il attend un instant avant de changer, une toux ne suffit donc pas). Des sons doux jouent quand vous coupez et réactivez votre micro et quand quelqu’un arrive ou part (discrets dans les grands appels) ; Réglages → **Appels** les coupe.

**Raccourcis clavier** (partout où il y a un clavier) : **Ctrl+Maj+M** (⌘⇧M sur un Mac) micro, **Ctrl+Maj+E** caméra, **Ctrl+Maj+S** partager l’écran, **Ctrl+Maj+G** disposition, **Ctrl+Maj+H** quitter, **Ctrl+K** rechercher, **Ctrl+,** Réglages, **Ctrl+/** la liste. Réglages → **Raccourcis clavier** : touchez-en un et appuyez sur votre propre combinaison. Dans l’app de bureau, les raccourcis du micro et de la superposition fonctionnent aussi avec l’app en arrière-plan — dans un jeu, par exemple ; sous Wayland, où les apps n’entendent les touches que dans leurs propres fenêtres, associez `vexyline --action toggleMic` (ou toggleOverlay, toggleCam, toggleScreen, cycleLayout, leaveCall) dans les réglages clavier de votre bureau.

**La superposition d’appel** (app de bureau) : Réglages → Appels → **Superposition d’appel** affiche une petite fenêtre transparente au-dessus des jeux et des autres apps pendant un appel — qui est là, qui parle, qui a coupé son micro. La souris la traverse ; **Ctrl+Maj+O** l’active et la désactive, même depuis un jeu ; vous choisissez son coin.

**Depuis la manche 138** : les phrases dites pendant l’appel apparaissent dans la propre boîte de chat de l’appel, parmi les messages, marquées d’un micro (et traduites dessous quand elles sont dans une autre langue) — plus de boîte à part. Elles ne sont transcrites que s’il y a vraiment de la parole, dans la langue choisie pour la voix (ou celle de vos dernières phrases), et les phrases que les modèles vocaux inventent à partir du silence sont écartées. La superposition a exactement la taille de ce qu’elle montre, presque transparente, cachée tant que Vexyline est au premier plan ; Réglages → Appels → **La déplacer** permet de la faire glisser n’importe où (elle y reste). Sous Linux et Windows, l’app de bureau n’a pas de cadre système : faites glisser la fenêtre par le haut, double-cliquez pour agrandir, redimensionnez par les bords ; les boutons apparaissent en haut à droite (Réglages → À propos rétablit le cadre système).

**Depuis la manche 139** : vous pouvez partager votre écran avec la caméra allumée — les autres voient votre écran sur la scène et votre visage à côté (quelqu’un sur une version plus ancienne de l’app voit votre écran à la place de votre caméra pendant le partage). Dans l’app de bureau pour Linux, Réglages → Appels → **Micro et haut-parleurs** choisit ceux qu’utilisent les appels, les messages vocaux et la dictée ; un appel en cours y passe aussitôt. Une traduction qui vient d’arriver apparaît dans sa bulle comme de l’encre qui se répand, un assistant au travail montre une lumière qui parcourt le bord de sa réponse, et un projet mis en ligne ou un paiement réussi a droit à une courte pluie de confettis — rien de tout cela si votre système demande de réduire les animations. Les sous-titres en direct écrivent désormais aussi vos propres paroles dans l’app pour Linux. **Appuyer pour parler** : Réglages → Raccourcis clavier → Appuyer pour parler — choisissez une touche (avec Ctrl, ⌘ ou Alt, ou une touche de fonction seule) ; maintenez-la pour parler, relâchez et vous êtes de nouveau en sourdine. Dans l’app de bureau, cela marche aussi avec Vexyline en arrière-plan, dans un jeu par exemple (pas sous Wayland).

**Depuis la manche 144** : un lien que vous partagez (Bibliothèque → ⋯ → Partager le lien) montre ce qu'il contient quand on le colle dans X, Telegram, Slack, Discord et autres — son titre et ses premiers mots, une image telle quelle, une app avec sa description. Un lien réservé aux personnes choisies, ou désactivé, n'en montre rien. L'app web s'ouvre aussi sans connexion une fois utilisée, et son premier écran n'attend plus le moteur de dessin. Les apps, documents et modèles 3D ont aussi leur propre image, dessinée par votre appareil quand vous créez le lien — titres dans toutes les langues sur téléphone ; sur le web, titres en lettres latines, cyrilliques ou grecques.

**Les paroles de l’appel dans la discussion** : tant que les sous-titres sont activés, ce que vous dites est aussi enregistré dans le salon comme vos messages, marqués d’un petit micro. Leurs infos (maintenez le message → Infos) indiquent quelle Transcription vocale l’a écrit, et les traductions disent ce qui les a traduites. Désactivez-le dans Paramètres → Salons → Garder les paroles de l’appel dans la discussion. Dans l’app web, on entend les autres même quand toutes les caméras sont coupées.

Paramètres → Salons → **Saisie vocale** (et la même chose dans les paramètres d’un salon) est un choix parmi trois : **Toucher pour parler** (touchez pour commencer et pour arrêter ; vos mots attendent Envoyer), **Maintenir pour parler** (maintenez le micro pendant que vous parlez ; glissez vers le haut pour annuler) et **Mains libres** (touchez une fois : chaque pause envoie ce que vous avez dit et l’écoute continue jusqu’à ce que vous touchiez de nouveau). Quand la transcription vocale passe par un modèle qui connaît beaucoup de langues, il n’y a pas de bouton de langue — il reconnaît la langue que vous parlez ; les sous-titres d’appel indiquent la langue de chaque ligne. Sur un téléphone, le mode vocal écoute d’abord avec la reconnaissance vocale du téléphone : vos mots s’affichent pendant que vous parlez et sont prêts dès que vous marquez une pause ; là où le téléphone ne peut pas (pas de service vocal, sa langue non installée), le fournisseur ou le modèle de l’app prend le relais. Paramètres → Salons → **Reconnaissance vocale du téléphone** la désactive. Une pause sans rien dire n’est pas une erreur : le mode mains libres continue d’écouter.

Dans votre propre salon (un tête-à-tête, des personnes que vous avez invitées), démarrer un appel **fait sonner** les autres : leur cercle indique la sonnerie jusqu’à ce qu’ils décrochent ou refusent. Dans un salon de serveur, vous rejoignez simplement ; personne ne sonne. Le profil d’une personne a aussi un bouton **Appeler** : il utilise votre dernier salon rien qu’à vous deux, ou en crée un.

Être appelé fait sonner : l’appel entrant s’ouvre avec sa sonnerie (décrocher ou refuser) ; avec l’app en arrière-plan ou fermée, une notification d’appel sonne sur le canal **Appels** du téléphone. Une vignette vidéo a un bouton plein écran — la vidéo remplit l’écran d’appel jusqu’à ce que vous la touchiez de nouveau. Les dernières lignes du salon flottent en bas de l’appel ; balayez-les vers le haut pour les agrandir, et jusqu’en haut pour aller dans le salon lui-même (l’appel continue — son bouton vous y ramène). Les messages vocaux fonctionnent pendant un appel : le micro de l’appel s’efface pendant que vous enregistrez.

L’appel continue quand vous quittez l’app ou verrouillez l’écran : une notification l’affiche, avec **Couper le micro** et **Quitter**. Si l’app a été fermée ou le téléphone redémarré, l’appel en cours est quitté au redémarrage — rejoignez-le de nouveau pour avoir le son. Pendant un appel, le logo en haut de Salons, Carnet et Paramètres (ou l’image du serveur en mode serveur) devient un téléphone vert — touchez-le pour revenir à l’appel. Les appels passent par un hôte : le salon doit être synchronisé avec un hôte. Qui gère un hôte configure TURN pour les appels avec `--turn` et `VEXYLINE_TURN_SECRET` (coturn).

**Les assistants peuvent vous appeler** — pour quelque chose qui ne peut pas attendre (une question qui bloque leur travail, quelque chose dont vous avez demandé à être informé tout de suite). Votre téléphone sonne ; décrochez et ce qu’il dit s’écrit devant vous.

Pendant l’appel, touchez quelqu’un pour ne voir que lui (touchez de nouveau pour tout le monde) ; le bouton plein écran d’une vidéo lui donne le centre de l’appel, votre propre caméra dans un coin. Faites un appui long sur quelqu’un pour son profil — et, si vous en avez le droit (**Couper le micro et déplacer les autres** dans un serveur, ou dans votre propre salon), coupez son micro ou retirez-le de l’appel. Le bouton caméra vous laisse choisir quelle caméra. La discussion en bas suit votre doigt et reste là où vous la laissez ; tirez-la jusqu’en haut pour le salon ; son bouton de discussion remplace les boutons d’appel par un champ de texte.

Si quelqu’un appelle pendant que l’app est fermée, l’ouvrir affiche aussitôt l’appel entrant. Balayez son en-tête vers le bas (ou touchez ⌄) pour le ranger — la sonnerie s’arrête. Le bouton rouge quitte aussitôt. Tant que l’hôte du salon est injoignable, l’appel n’est pas affiché (l’écran d’appel indique **Reconnexion…**). Votre micro est vraiment coupé en sourdine : le téléphone n’a aucun micro ouvert (le témoin micro du système s’éteint), donc rien ne peut être envoyé tant que vous ne le réactivez pas. Appuyer sur le bouton micro l’ouvre un instant plus tôt pour que votre premier mot ne soit pas perdu ; un appui qui ne devient pas une réactivation le referme.

**Bibliothèque du serveur** : le ⋯ d’un élément (dans la liste aussi) et le menu de sélection proposent **Enregistrer dans ma Bibliothèque** — une copie dans votre propre Bibliothèque. **Créer un serveur** a un interrupteur **Serveur privé**.

**Appels avec l’app fermée** : le téléphone sonne comme pour un appel téléphonique — en plein écran par-dessus l’écran de verrouillage, avec **Répondre** et **Refuser**. Sur Android 14 et plus, autorisez-le une fois : Paramètres → Notifications → **Appels sur l’écran de verrouillage**. Rangez l’écran d’appel entrant et l’appel attend tranquillement dans vos notifications jusqu’à ce qu’il cesse de sonner.

**Rejoindre un serveur** accepte aussi l’identifiant d’un serveur : tapez-le, et chaque hôte lié à votre téléphone est interrogé. Un serveur privé affiche **Demander à rejoindre**.

### Serveurs privés

Paramètres du serveur → **Sécurité et confidentialité** → **Accessibilité** → **Serveur privé** : il n’apparaît pas dans la recherche. Quelqu’un qui tape son #identifiant exact ne voit que son nom et son image et peut **Demander à rejoindre** ; les demandes attendent dans **Membres et invitations** (acceptées ou refusées par ceux qui gèrent les invitations).

### Les personnes dans vos salons et les marques de lecture

**⋯ → Inviter → Inviter depuis les contacts** dans l’un de VOS salons (synchronisé avec un hôte) liste les personnes avec qui vous partagez un serveur sur cet hôte : choisissez-en une, ✓, et le salon apparaît dans sa liste. Elle y lit et écrit ; le salon reste le vôtre (vous seul le renommez, le supprimez ou y invitez). Elle peut **Quitter ce salon**.

Vos messages dans un salon synchronisé portent une marque à l’endroit des coches de lecture : un petit indicateur pendant l’envoi, une coche une fois sur l’hôte, deux (dans votre couleur d’accent) quand quelqu’un l’a **lu**. Un nuage jaune signifie qu’il **n’est pas arrivé** — touchez-le pour le renvoyer (il passe en bas une fois envoyé ; si l’hôte est toujours injoignable, il reste et part quand vous êtes de retour).

Les infos d’un salon de serveur listent qui y a écrit — vous aussi — et montrent la dernière liste connue quand l’hôte est injoignable.

### Rechercher dans un serveur

En mode serveur, la recherche trouve les salons, membres, assistants et espaces de ce serveur — pas vos autres conversations.

### La Bibliothèque du serveur

Dans un serveur, la Bibliothèque est **celle du serveur** : ses éléments et dossiers (la même arborescence que la vôtre) sont gardés sur son hôte et partagés avec ses membres. Les membres ayant le droit de lire la Bibliothèque la voient ; avec le droit de la modifier, **+** ajoute **Ajouter depuis ma Bibliothèque** (des copies de vos éléments — les vôtres restent à vous), **Importer depuis des fichiers** et **Nouveau dossier**. Les **Infos** de chaque élément indiquent qu’il appartient au serveur, **qui l’a ajouté** et qui l’a modifié en dernier. Dans votre propre Bibliothèque, sélectionnez des éléments → **⋯** → **Envoyer à un serveur…** fait la même chose de l’autre côté. **Les apps et projets voyagent avec leurs fichiers** : les fichiers vont vers l’hôte avec l’élément, et le téléphone de chaque membre reçoit la même app, prête à démarrer (une modification de ses fichiers est renvoyée). Envoyer l’un des vôtres donne au serveur sa propre copie — la vôtre et celle du serveur évoluent séparément.

Ce n’est pas la même chose que synchroniser votre Bibliothèque avec un hôte : un élément synchronisé reste **le vôtre** (seuls vos appareils le voient) ; l’élément d’un serveur appartient au serveur. Si vous quittez un serveur ou en êtes retiré, sa Bibliothèque quitte aussi votre téléphone.

Retirer le salon d’un serveur de votre téléphone ne le retire qu’ici ; il reste dans le serveur (il revient au prochain rafraîchissement). Qui peut voir un salon, écrire, envoyer des fichiers ou gérer les salons est décidé par le serveur.

### Enregistrer dans votre Bibliothèque, publier, partager un lien

- L’élément d’un serveur → **⋯ → Enregistrer dans ma Bibliothèque** : vos dossiers apparaissent dans la même fenêtre (comme pour déplacer des éléments) ; **Enregistrer ici**, ou créez d’abord un dossier là où vous êtes. Il faut **Enregistrer des copies d’éléments** (activé pour tout le monde par défaut).
- Une app → ses **Paramètres → Publier → Les autres peuvent la trouver** : elle entre dans l’annuaire de son hôte (Rechercher → Apps). **Publier à nouveau** envoie les modifications suivantes. L’app d’un serveur nécessite le droit d’ajouter et de modifier ses apps.
- **N’importe quel élément** → **⋯ → Partager → Partager un lien** : **Créer un lien**, **Copier le lien**. Quiconque l’a ouvre la page propre de l’élément dans Vexyline sur le web — sans compte (il entre comme invité) — jusqu’à ce que vous **Désactiviez** le lien. Documents et notes, images, enregistrements et vidéos, modèles 3D, espaces de travail (leurs fichiers partent avec le lien) et apps fonctionnent tous. Une app est partagée telle quelle — sans publication préalable ; une fois publiée, le lien montre la copie publiée. Une scène 3D qui place d’autres de vos éléments est assemblée à la création du lien. Qui l’ouvre peut **Ajouter à ma Bibliothèque** pour en garder une copie. Un hôte sans app web affiche à la place une simple page en lecture seule.
- **Qui l’ouvre** : **Toute personne ayant le lien**, ou **Les personnes que vous choisissez** — vos contacts sur cet hôte ; seuls eux l’ouvrent, connectés là-bas (et vous). Le même choix est en haut de **⋯ → Qui peut voir ceci**, au-dessus des assistants qui peuvent le voir. Ouvrir un lien vers votre propre élément ouvre l’élément lui-même, et un lien déjà ajouté à votre Bibliothèque ouvre cette copie — jamais une seconde.
- Avant de le créer, choisissez **Publié par** (tout hôte qui garde votre Bibliothèque ; pour l’élément d’un serveur, c’est l’hôte de ce serveur, choisi pour vous). Il n’y a pas de durée à choisir : le lien reste actif jusqu’à ce que vous le désactiviez. Les liens créés auparavant avec une fin expirent toujours à ce moment-là.

## Créer des images sur un serveur

L’assistant d’un serveur peut créer des images à partir d’une consigne et de **plusieurs photos de référence** à la fois — des photos de la Bibliothèque du serveur (par leur élément) et des photos envoyées dans la conversation. Dites dans quel dossier enregistrer (« mets-la dans Olivia / Dataset ») ; la réponse indique où elle est allée. Si une référence n’est pas une photo (une trouvaille ou une note, par exemple) ou si un dossier n’existe pas, il le dit et ne crée rien.

Chaque image créée ainsi garde la **consigne et le modèle** avec lesquels elle a été faite — ouvrez ses infos pour les voir. Les assistants les lisent aussi, ils savent donc ce que montre une image générée sans la regarder à nouveau.

## Assistants de serveur : leurs modèles, replis et choix selon la tâche

Ouverts depuis un serveur, les réglages d’un assistant montrent **Modèles du serveur** : les fournisseurs du serveur avec lesquels il répond, dans l’ordre. **Modèle 1** répond ; **Ajouter un modèle de repli** ajoute des modèles qui répondent quand ceux du dessus échouent — même au milieu d’une réponse, après des étapes déjà faites. Sans choix, il utilise la valeur par défaut du serveur (son **Routage → Chat**, un modèle). Un modèle qui vient d’échouer (plus de crédit, surchargé) passe à l’arrière un moment. Avec deux ou plus, **Choisir le modèle selon la tâche** laisse chaque tour choisir : les tours courts ou simples vont au modèle le plus léger, la rédaction longue et l’analyse au plus puissant — et un modèle léger qui trouve un tour plus difficile qu’il n’y paraissait le passe à un plus puissant avant de modifier quoi que ce soit.

## Assistants de serveur : le manuel, les compétences et les projets

Les assistants de serveur qui répondent sur l’hôte connaissent l’app comme les assistants du téléphone : ils cherchent dans ce manuel, et ils ont les compétences intégrées (créer des apps, écrire des workflows…) — elles ne sont pas listées dans les paramètres **Compétences** du serveur, où n’apparaissent que les compétences propres au serveur. Ils travaillent aussi sur les projets du serveur : ils lisent et cherchent dans les fichiers d’un projet, les modifient par des retouches exactes (leur réponse montre le diff), ajoutent des fichiers, démarrent un nouveau projet et enregistrent des workflows ; le téléphone de chaque membre reçoit les fichiers modifiés. Un assistant n’exécute des commandes sur une machine que si **Commandes** est activé dans ses autorisations. Un message que vous envoyez pendant qu’il travaille attend la réponse en cours au lieu d’en lancer une seconde ; les Infos du message de sa réponse montrent les messages du salon qu’il a lus et ce qu’il a recherché.

## Offres du cloud Vexyline

Le cloud Vexyline est un hôte géré pour vous. Ses offres (gratuite, plus, pro) fixent combien vous pouvez garder, la taille maximale d’un fichier, les compilations, la durée des liens de partage, les téléchargements par mois, la publication pour les autres, et lesquels des modèles du cloud vous pouvez utiliser et à quelle fréquence. Un hôte que vous gérez vous-même n’a pas d’offres : vous fixez ses limites.

**Paramètres → Vexyline Cloud → Offre et crédits** (aussi dans votre profil, sous votre compte Vexyline Cloud) montre votre offre et les autres dans une seule fenêtre : touchez une offre pour voir tout ce qu’elle donne et son prix au mois ou à l’année. Les offres fixent aussi combien de serveurs vous pouvez posséder (un en gratuit) et combien de puissance de calcul cloud vous avez pour vos machines et projets (Plus et Pro). Une offre payante qui se termine repasse d’elle-même en gratuite ; rien n’est supprimé. **Le paiement se fait directement dans la fenêtre** (l’app web, l’app de bureau et l’app Android de vexyline.com) : choisissez une offre ou un pack de crédits, puis comment payer — par carte (Flow, qui ouvre sa page dans votre navigateur) ou en crypto : USDC ou USDT sur Solana, Ethereum ou BNB Smart Chain, Bitcoin, Litecoin, Monero ou Wownero, envoyés directement à Vexyline (notre propre paiement : aucune société de paiement entre nous). La facture montre la monnaie, puis son réseau, un code QR et le montant exact à copier ; **Payer avec mon portefeuille Vexyline** ouvre Portefeuille → Envoyer déjà rempli. La fenêtre se met à jour d’elle-même une fois que le réseau confirme le paiement. **Annuler le paiement** ferme la facture — un paiement déjà envoyé arrive quand même et compte. Les apps installées depuis l’App Store ou Google Play ne peuvent pas vendre d’offres hors de la facturation des stores, donc ces versions montrent les offres sans les vendre ; vexyline.com/account a le même paiement.

## Signaler quelque chose

**Le signalement n’existe que sur Vexyline Cloud.** Dans un salon qui est sur Vexyline Cloud, faites un appui long sur un message de quelqu’un d’autre ou d’un assistant et choisissez **Signaler** ; le profil d’une personne là-bas a **Signaler** sous ⋯. Choisissez la raison (spam, harcèlement, contenu sexuel, violence, quelque chose d’illégal, autre chose), ajoutez une ligne si vous voulez, et envoyez. Cela va à l’équipe de Vexyline Cloud. Elle voit ce que vous avez signalé et les deux messages précédents, pas le reste du salon. Elle peut le supprimer, avertir, suspendre un compte (il peut lire mais pas envoyer) ou le bannir.

Le même **Signaler** se trouve sur un serveur de Vexyline Cloud (son ⋯ dans la barre des salons), sur l’assistant public d’un serveur (son ⋯), et sur l’app de quelqu’un d’autre ajoutée depuis la recherche d’apps (son ⋯ dans la Bibliothèque). Tout le reste — une question, un bug, la facturation, la confidentialité — passe par **Paramètres → Aide et assistance** : les formulaires du Centre d’aide atteignent la même équipe, et sa réponse arrive par e-mail.

Partout ailleurs, il n’y a pas de Signaler, car personne d’autre ne le modère : un salon qui n’est que sur ce téléphone, ce qu’un assistant a écrit avec votre propre fournisseur ou un modèle du téléphone, un hôte que vous ou quelqu’un d’autre gérez. Rien de tout cela n’est jamais envoyé à quiconque pour examen. Sur un hôte que quelqu’un gère lui-même, son propriétaire décide qui y est (retirer d’un serveur, bannir d’un serveur).

## Machines cloud

Plus et Pro viennent avec de la **puissance de calcul cloud** : une réserve de processeur, de mémoire et de disque sur Vexyline Cloud (Plus : 2 cœurs, 6 Go de mémoire, 20 Go de disque ; Pro : 4 cœurs, 24 Go, 80 Go). Vos machines cloud et vos projets sur le web la partagent, et rien ne compte combien vous en avez — créez-en autant qu’il en tient, et donnez à chacun la taille dont il a besoin. Le processeur et la mémoire ne comptent que pendant qu’une machine ou un projet **tourne** ; ce qui est arrêté ne coûte rien. Le disque compte tant qu’une machine existe, car ses fichiers restent.

**Paramètres → Machines et projets** (sous **Intelligence**) est l’endroit unique pour ce qui tourne : **Machines** — vos ordinateurs avec l’exécuteur de commandes et chaque machine sur Vexyline Cloud avec sa taille — puis **Projets** — chaque projet avec conteneurs que vous hébergez, avec l’emplacement de son espace de travail (votre Bibliothèque, ou quel serveur) — et vos **Sites web** — touchez-en un pour **Ouvrir l’original** (son élément, jamais une copie), **Ouvrir la page** et **Retirer du web**. Touchez un projet pour ouvrir sa fenêtre. Dans les Paramètres d’un serveur, la même page ne montre que les machines de ce serveur et les projets hébergés depuis sa Bibliothèque. Les machines sont des ordinateurs où les assistants travaillent et exécutent des commandes ; les projets sont des apps avec conteneurs en ligne à partir d’un espace de travail. Ils tournent côte à côte et partagent votre offre.

Touchez une machine cloud pour sa page : son état, **Démarrer** / **Mettre en veille**, **Taille**, **Utiliser sur ce téléphone** et **Supprimer**. **Ajouter une machine** a deux pastilles : **Vexyline Cloud** (en premier) montre la réserve — ce qui est utilisé et ce qui reste — et le nom, le processeur (en quarts de cœur), la mémoire et le disque d’une nouvelle machine, puis **La créer** ; elle démarre à sa première utilisation. **Votre propre ordinateur** configure un PC qui fait tourner l’exécuteur de commandes. Si une machine ne démarre pas, sa ligne dit pourquoi (des limites qui n’ont pas pu être fixées, le moteur qui ne répond pas). Le service crée l’image de la machine de lui-même la première fois — la page l’indique pendant sa création. Si en démarrer une dépassait la réserve, Vexyline dit quelle partie manque — arrêtez une autre machine ou un projet, ou réduisez celle-ci.

Une machine est un ordinateur entier à vous : vos assistants qui répondent sur le service y exécutent des commandes, compilent, gardent des fichiers et veillent sur ce qui y tourne, quand Commandes est activé pour eux. Chaque machine est isolée : ses propres fichiers, ses propres limites de processeur, de mémoire et de processus, et aucun moyen d’atteindre les machines des autres ou les données du service. Une machine que personne n’utilise depuis un moment se met en veille ; ses fichiers restent et elle se réveille à la prochaine utilisation. **Mettre en veille** et **Démarrer** le font à la main.

**Utiliser sur ce téléphone** l’ajoute aux machines de ce téléphone (Paramètres → Machines et projets), pour que les assistants du téléphone puissent l’utiliser comme une machine à la maison — via le service, avec le jeton propre de la machine gardé dans le trousseau du téléphone. **Supprimer** retire la machine et tous ses fichiers. Si votre offre se termine, vos machines s’arrêtent et attendent ; elles redémarrent quand l’offre revient.

Un hôte que vous gérez vous-même n’a pas de machines cloud — ajoutez-y votre propre machine avec l’exécuteur de commandes.

## Apps et hébergement

Les assistants peuvent répondre dans d’autres apps et sites web (clés, une bulle de discussion, les outils propres à l’app), et les projets de la Bibliothèque d’un serveur peuvent tourner sur l’hôte à leur propre adresse — voir **Des assistants dans d’autres apps, et l’hébergement de vos projets**.

## La bande hors ligne

Tant qu’aucun hôte n’est lié, Salons affiche *Sur ce téléphone uniquement · Connecter un hôte ou un compte*. Sa fenêtre explique les choix : **Lier un hôte**, **J’ai une invitation**, un **compte cloud Vexyline**, ou **Rester sur cet appareil** (tout continue de fonctionner ; rien ne quitte le téléphone). Dès qu’un hôte est lié, la bande disparaît.

## Ne synchroniser que certains éléments

La fenêtre **Ce qu’il garde** d’un hôte propose **Seulement les éléments que je choisis** : touchez **Choisir dans la Bibliothèque** — la Bibliothèque s’ouvre en mode sélection sans rien de choisi (la recherche et les filtres fonctionnent), touchez les éléments, puis **Terminé**. Seuls ceux-là sont synchronisés.

## La suite

Des autorisations salon par salon dans l’app, un écran d’utilisation pour les assistants d’un serveur, et des budgets par serveur.

## Confidentialité

Les jetons de connexion restent dans le trousseau de votre téléphone. L’hôte n’en garde qu’une empreinte, et les mots de passe sous forme d’empreintes Argon2id. Les clés de fournisseurs sur un hôte sont scellées comme décrit plus haut. Votre propre hôte garde vos données sur votre machine ; rien ne va à Vexyline.
