# Fournisseurs cloud et clés API

Un fournisseur est un service cloud, ou votre propre serveur, qui peut répondre pour les assistants. Les fournisseurs sont facultatifs. Vous apportez votre propre clé API ; Vexyline ne vend pas d’accès aux modèles.

Services pris en charge : **OpenAI**, **Anthropic**, **Groq**, **Google Gemini**, et **Personnalisé / auto-hébergé** pour tout ce qui parle l’API de chat d’OpenAI, comme Ollama, vLLM ou LM Studio.

## Ajouter un fournisseur

1. Ouvrez **Paramètres** → **Fournisseurs**.
2. Touchez **Ajouter un fournisseur**.
3. Sous **Service**, choisissez le service, par exemple **Anthropic**.
4. Collez votre **clé API**. Vous l’obtenez sur le site du fournisseur (pour Anthropic : la Console ; pour OpenAI : la page des clés API du site de la plateforme).
5. Touchez **Récupérer les modèles** pour charger les modèles accessibles avec votre clé, et touchez-en un pour remplir **Identifiant du modèle**. Vous pouvez aussi taper un identifiant à la main.
6. Touchez **Envoyer un message de test**. Une coche verte signifie que la clé, l’adresse et le modèle fonctionnent.
7. Touchez **Enregistrer**.

Pour **Personnalisé / auto-hébergé**, remplissez aussi **URL de base**, par exemple `http://192.168.1.20:11434/v1` pour Ollama sur votre ordinateur. Le téléphone doit pouvoir atteindre cette adresse.

## Modèles Vexyline Cloud

Connecté à **Vexyline Cloud** ? L’app ajoute d’elle-même un fournisseur appelé **Vexyline Cloud** (et **la recherche Vexyline Cloud** pour la recherche web). Si vous l’avez retiré, rajoutez-le : **Paramètres → Fournisseurs → Ajouter un fournisseur d’IA** — **Vexyline Cloud** est le premier service, sans rien à saisir (ni adresse, ni modèle, ni clé) : touchez **Utiliser Vexyline Cloud**. Pas encore connecté ? Le même endroit propose **Se connecter à Vexyline Cloud**.

Il ne nécessite aucune clé personnelle : l’app obtient une clé de modèles personnelle auprès du Cloud et la garde sur cet appareil. Il ne devient le modèle des réponses que si vous n’en aviez pas choisi. Les modèles proposés dépendent de votre forfait :

- **Free** : **Claude Haiku** 100 fois par jour, puis des modèles gratuits, sans limite quotidienne.
- **Plus** : des modèles rapides et malins, la vision et les images, avec 2 000 **crédits Cloud** par mois.
- **Pro** : les modèles les plus puissants, avec 8 000 crédits par mois.

L’utilisation est comptée selon ce que **coûte** chaque réponse — les mots entrants et sortants, multipliés par le prix du modèle — et non selon le nombre de messages envoyés : une question courte à un modèle rapide consomme une fraction de crédit ; un long document pour le modèle le plus puissant en consomme davantage. Forfaits (Paramètres → votre compte → Forfaits) indique combien de crédits il reste ce mois-ci. Vous pouvez **acheter plus de crédits** : ils n’expirent jamais, sont utilisés une fois ceux du mois épuisés, et donnent aussi accès à des modèles que votre forfait n’inclut pas. Le modèle **auto** choisit le meilleur inclus dans votre forfait. Les requêtes partent du Cloud vers un fournisseur de modèles tiers, qui ne sait jamais qui vous êtes.

**Choisir le modèle** : Fournisseurs → **Vexyline Cloud** → **Modèle** liste les modèles de votre forfait avec leur prix en crédits (**Choisi pour vous** laisse le Cloud choisir à chaque fois) ; **Images** choisit le modèle qui crée des images. Les modèles pour contenu adulte n’apparaissent que lorsque **Afficher le contenu pour adultes** est sur 18+. La traduction et la détection d’intention utilisent le modèle **gratuit** du Cloud quand rien d’autre ne s’en charge, elles ne coûtent donc aucun crédit, et la reconnaissance vocale peut utiliser le Whisper du Cloud (Paramètres → Routage → **Reconnaissance vocale**). Vous avez d’abord utilisé l’app sans compte ? Vous connecter remplace la clé gratuite par celle de votre compte, et les modèles de votre forfait apparaissent.

**Plus d’un modèle Cloud** : dans le panneau Vexyline Cloud, **Ajouter un autre modèle Cloud** crée un autre fournisseur qui répond avec son propre modèle Cloud — par exemple un puissant pour la discussion et un économique pour la traduction, ou un de secours — et le Routage peut attribuer à chaque tâche le sien. Ils utilisent tous votre unique compte Cloud. Les modèles qui créent du contenu adulte refusent, avant tout envoi ou toute facturation, toute demande de contenu sexuel impliquant des mineurs.

**Sans compte** (« Essayer sans compte »), quand vous êtes en ligne, l’app utilise d’elle-même les modèles et la **recherche web** de Vexyline Cloud, si bien que Vexy répond dès votre premier message : **Claude Haiku** 20 fois par jour, puis le **modèle gratuit**, quelques dizaines de questions par jour en tout. Un compte gratuit donne accès à Haiku plus souvent dans la journée. Vos questions vont à Vexyline Cloud et à son service de modèles pour y répondre ; rien d’autre ne quitte l’appareil, et rien n’est gardé à votre nom (l’app n’envoie qu’un identifiant aléatoire de cette installation). Pour l’arrêter : Fournisseurs → **Vexyline Cloud (gratuit)** → **Ne plus l’utiliser sur cet appareil** ; l’app ne le rajoutera pas d’elle-même. Un compte gratuit donne davantage.

## Utiliser un fournisseur pour les réponses des assistants

Ajouter un fournisseur ne change rien tout seul. Choisissez où il est utilisé :

- **Pour tous les assistants :** Paramètres → Fournisseurs → **Routage** → **Réponses des assistants** → choisissez le fournisseur.
- **Pour un assistant :** ouvrez les infos de l’assistant, touchez **Modifier** (ou **Changer de fournisseur et de notes** pour Vexy), et choisissez le fournisseur sous **Répond avec**.

Le choix **Répond avec** propre à un assistant l’emporte sur le réglage global **Réponses des assistants**.

## Moteurs de recherche web

**Ajouter un fournisseur** liste aussi des moteurs de recherche : **Brave Search**, **Tavily** et **SearXNG**. Ajoutez-en un avec sa clé (SearXNG demande plutôt l’adresse de votre instance), puis choisissez-le sous **Routage** → **Recherche web**. Sans moteur, les assistants cherchent sur Wikipédia.

## Autres tâches

**Routage** contient aussi des lignes pour **Traduction**, **Notes et résumés** (un petit travail de fond, comme condenser les anciennes parties d’un salon) et **Embeddings (recherche)**. Chaque tâche est un ordre : ajoutez un deuxième et un troisième fournisseur en secours — le suivant est essayé quand le précédent échoue. Les tâches sans choix tournent sur l’appareil ; chaque assistant peut aussi avoir son propre ordre (ses paramètres → Modèle → Routage).

**Embeddings (recherche)** permet à la recherche de connaissances de comprendre le sens, pas seulement les mots. Il faut un fournisseur avec un **Modèle d’embeddings** défini dans ses détails (par exemple OpenAI avec `text-embedding-3-small`). Anthropic ne propose pas d’embeddings. Sans vectoriseur, la recherche fonctionne toujours par mots-clés.

## Voix

Un fournisseur doté d’un point d’accès vocal peut lire les réponses à voix haute dans de nombreuses langues. Remplissez **Modèle vocal** et **Voix** dans ses détails et réglez **Routage** → **Synthèse vocale** sur lui. Voir la page sur les voix et les langues.

Quand un texte est dans une autre langue que la voix sur l’appareil et que vous avez téléchargé une voix pour cette langue, l’app bascule dessus d’elle-même.

## Reconnaissance vocale

Un fournisseur doté d’un point d’accès de transcription (OpenAI `whisper-1` ou `gpt-4o-mini-transcribe`, Groq, un serveur Whisper sur votre réseau) peut transformer votre voix en texte. Remplissez **Modèle de reconnaissance vocale** dans ses détails et réglez **Routage** → **Parole en texte** sur lui. Le mode vocal l’utilise alors sur chaque appareil (celui de Vexyline Cloud aussi) : pendant que vous parlez, vos mots apparaissent toutes les quelques secondes (une longue prise est coupée à ses pauses), et quand vous vous arrêtez, la transcription du fournisseur devient votre message. Le fournisseur détecte la langue tout seul. Le **Aa** d’un message vocal le transforme en texte ; le globe au pied du texte le traduit (toucher : dans votre langue, ou la traduction suivante ; maintenir : une autre langue), avec les codes de langue affichés ; la traduction est gardée avec l’enregistrement. Là où l’appareil ne peut pas détecter les langues (le web), le fournisseur choisi pour la traduction trouve la langue lui-même. **Traduire…** dans le menu d’un message vocal (affiché une fois qu’il a du texte) fait de même et affiche cette langue dans la bulle. Pour que les nouveaux messages vocaux soient transformés en texte d’eux-mêmes, activez **Paramètres → Salons → Transcrire les messages vocaux** (les salons qui n’ont jamais choisi le suivent), ou dans un salon **Paramètres du salon → Messages vocaux → Transcrire automatiquement** ; seuls les messages du dernier jour sont transcrits ainsi.

## Fenêtre de contexte

**Fenêtre de contexte**, dans les détails du fournisseur, est la quantité de texte que le modèle peut lire d’un coup, en jetons. Laissez vide pour utiliser la taille habituelle du service. Définissez-la pour un modèle auto-hébergé afin que les longs salons soient réduits pour tenir.

## Où sont gardées les clés

Les clés sont stockées dans le trousseau de l’appareil. L’état de l’app ne retient que le fait qu’une clé existe, jamais la clé elle-même. Une clé n’est envoyée qu’au fournisseur pour lequel elle a été saisie. Retirer un fournisseur supprime sa clé de l’appareil.

## Coût

Les requêtes à un fournisseur cloud sont facturées par ce fournisseur sur votre compte. Les **Infos du message** de chaque réponse indiquent combien de jetons elle a utilisés.

## Génération d’images et parole en texte

Un fournisseur ajouté avec un modèle d’images (`gpt-image-2`, `dall-e-3`, un modèle Flux ou
Stable Diffusion…) ou un modèle de transcription (`gpt-4o-transcribe`,
`whisper-1`…) comme modèle — ou avec le champ **Modèle d’images** / **Modèle de reconnaissance vocale**
rempli — peut être choisi dans **Paramètres → Routage**
pour **Génération d’images** ou **Parole en texte**. Tout service qui parle le
format OpenAI fonctionne de la même façon (un serveur local, ou une passerelle devant
quelque chose comme ComfyUI). Un fournisseur configuré uniquement avec un tel modèle n’est pas
proposé pour la discussion.
