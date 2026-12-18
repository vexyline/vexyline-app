# Assistants

Un assistant est un contact avec sa propre personnalité, sa mémoire et ses connaissances. Vous pouvez en avoir autant que vous voulez.

## Créer un assistant

1. Ouvrez l’onglet **Salons**.
2. Touchez **+** dans la rangée de photos et choisissez **Nouvel assistant**.
3. Choisissez d’abord **Répond avec** : le fournisseur qui conçoit l’assistant et répondra ensuite pour lui.
4. Décrivez ce que l’assistant doit faire et touchez **Créer**.
5. Lisez la conception. Chaque champ est modifiable : nom, description en une ligne, photo, type, **Personnalité**, **Aide pour**, **Façon de répondre** (ton, longueur, langue), **Règles de ce rôle**, **Se souvient de vous**, **Ce qu’il retient**, **Premier message** et **Amorces suggérées**.
6. Touchez **Enregistrer**.

La conception se fait en arrière-plan. Vous pouvez quitter l’écran : elle apparaît dans la barre des tâches de la **Bibliothèque**, et la toucher une fois terminée rouvre la conception.

## À vérifier

Après la conception, une carte **À vérifier** liste ce qui manque ou mérite d’être contrôlé, comme l’absence de personnalité, rien pour quoi il aide, ou un tuteur qui ne garde aucune note. Un marqueur apparaît sur chaque section concernée. La liste se met à jour à mesure que vous remplissez les champs.

Si aucun modèle n’a pu concevoir l’assistant, il est configuré à partir de mots-clés de votre description, et l’écran dit pourquoi, par exemple « La clé API a été refusée ». Vérifiez chaque champ avant d’enregistrer.

S’il n’y a aucun modèle sur ce téléphone et qu’un fournisseur a conçu l’assistant, **Répond avec** est réglé sur ce fournisseur pour que votre premier message fonctionne.

## Voir ou modifier un assistant

Touchez la photo de l’assistant dans la rangée en haut de **Salons**. Touchez ensuite son nom en haut de l’écran pour ouvrir son profil : les boutons ronds sont **Notes** et **Message**, et **⋯** affiche ses actions dans la même fenêtre (**‹** revient en arrière) : nouveau salon, notes, **Paramètres**, dupliquer, supprimer. **Paramètres** ouvre son éditeur, avec des onglets qui défilent horizontalement : **Profil**, **Comportement**, **Mémoire**, **Modèle**, **Autorisations**. Pour changer quelque chose en langage courant, utilisez **Changer quelque chose**, décrivez le changement et touchez **Appliquer le changement**.

Les assistants intégrés comme Vexy ne peuvent pas être modifiés. Leur fiche d’infos propose **Changer de fournisseur et de notes** (choisir qui répond pour eux et gérer leurs notes) et **Dupliquer et personnaliser** (créer votre propre copie modifiable).

## Ce qu’il retient

**Ce qu’il retient** décide quelle part du salon un assistant voit à chaque tour :

- **Aucune mémoire** — chaque message repart de zéro.
- **Ce salon** — se souvient du fil ; les parties anciennes sont résumées plutôt qu’abandonnées.
- **Entre salons** — cherche aussi dans ses entrées de la Bibliothèque et les documents joints au salon.

## Notes à votre sujet

Les assistants peuvent garder de courtes notes à votre sujet, comme votre niveau ou vos objectifs. Voir la page sur les notes.

## Choisir les modèles d’un assistant : Répond avec

Pour utiliser un autre modèle pour un assistant, réglez-le dans **Répond avec** de cet assistant. C’est une liste de modèles, essayés dans l’ordre. Le premier répond ; s’il échoue, le deuxième répond, et ainsi de suite. Ajoutez-en autant que vous voulez. C’est dans les paramètres de l’assistant, et sur l’écran de création avant de toucher **Créer**.

- Touchez **Choisir un modèle** (ou **Ajouter un modèle de secours**) et choisissez **Sur cet appareil** ou un fournisseur que vous avez ajouté.
- Touchez la carte d’un modèle pour changer le modèle utilisé : pour un fournisseur, **Choisir un autre modèle** liste les modèles accessibles avec votre clé, ou tapez un identifiant ; sur l’appareil, choisissez **Modèle utilisé** ou un modèle téléchargé précis.
- La flèche fait monter un modèle dans la liste ; **×** le retire.
- Une liste vide signifie **Comme l’app** : le réglage **Réponses des assistants** dans Paramètres → Fournisseurs.

### Choisir le modèle selon la tâche

Avec deux modèles ou plus dans la liste, **Choisir le modèle selon la tâche** (activé par défaut) économise des jetons. Les tâches légères commencent sur le modèle le plus léger : lancer un workflow enregistré, une commande simple, « oui », « continue » ou « envoie-en 10 de plus ». Rédiger un document, modifier du code et les longues analyses commencent sur le plus puissant. Les autres messages gardent votre ordre. Si un modèle léger trouve la tâche plus difficile que prévu, il passe le message à un plus puissant avant d’avoir changé quoi que ce soit.

Chaque modèle affiche sa taille, **Léger**, **Normal** ou **Puissant**, déduite de son nom. Touchez la taille pour la définir vous-même. **Infos du message** montre quand un modèle a été choisi pour la tâche et quand l’un a passé la main.

Quand un modèle échoue et qu’un autre répond, la réponse affiche un avertissement avec la raison.

### Son propre routage

Sous les modèles, **Routage** fixe qui fait chacune de ses autres tâches : **Recherche web**, **Voir les images**, **Génération d’images**, **Traduction** (dans ses salons), **Synthèse vocale** (la voix qui lit ses réponses) et **Notes et résumés** (son travail de fond). Chaque ligne indique **Par défaut** — l’ordre de l’app dans Paramètres → Routage — ou montre le sien. Touchez une tâche : **Utiliser le défaut**, ou **Son propre ordre** — ajoutez des fournisseurs dans l’ordre ; le n° 1 s’en charge et, s’il échoue ou ne répond pas, le n° 2 est essayé, puis le n° 3. Les flèches réordonnent, × retire. **Vérifier l’ordre** essaie vraiment chaque étape et montre si elle répond et en combien de temps ; une étape dont la dernière vérification a échoué est marquée ⚠ dans la liste.

## Ce qu’un assistant peut utiliser : Autorisations

L’onglet **Autorisations** de l’éditeur dit ce qu’il peut faire et voir. Ouvert depuis un serveur (son ⋯ → Paramètres), les dossiers sont ceux de la Bibliothèque **de ce serveur**, avec **Par défaut dans les nouveaux salons** et **Le retirer du serveur** ; ouvert depuis votre propre liste, ce sont vos dossiers :

- **Web** — peut chercher sur Wikipédia et, si un moteur de recherche est configuré, sur le web. Voir la page sur la recherche web.
- **Documents** — peut écrire de longs résultats, comme des rapports ou des scripts, dans la Bibliothèque.
- **Commandes** — peut lancer des commandes sur vos machines (et à quelle fréquence il demande d’abord).
- **Serveurs MCP qu’il peut utiliser** — des outils d’autres services.
- **Dossiers de la Bibliothèque qu’il peut lire** — en plus de ce qu’il a créé et de ce qui vient de ses conversations, tout ce qui se trouve dans les dossiers choisis (et leurs sous-dossiers).

Web et Documents nécessitent un modèle qui prend en charge les outils, comme Anthropic, OpenAI, Gemini ou Groq.

## Fichiers d’un assistant

Demandez un fichier — « envoie-moi les scripts en zip », « fais-en un document Word », « exporte le tableau en CSV » — et l’assistant le crée et le lie à sa réponse. Le fichier s’ouvre dans la visionneuse de fichiers (un zip montre son contenu, un fichier Word son texte) avec **Télécharger** et **Partager**.

Les fichiers sont gardés dans l’espace de travail propre à l’assistant, **<nom> — fichiers**, qui apparaît dans la Bibliothèque la première fois qu’il en crée un. Un fichier lié n’est pas une entrée de la Bibliothèque en soi, la Bibliothèque ne se remplit donc pas de chaque fichier.

## Profils

Dans **Salons**, touchez la photo d’un assistant dans la rangée du haut, puis son nom en haut de l’écran. Le profil montre combien de salons et de messages vous avez avec lui, combien de notes il garde à votre sujet, ce qu’il a créé dans la Bibliothèque, avec quels modèles il répond et ce qu’il peut utiliser. **Message** démarre un nouveau salon et **Notes** ouvre ses notes à votre sujet. Le bouton **⋯** de la bannière contient les autres actions : modifier, dupliquer, supprimer.

Si le fournisseur choisi est injoignable, le modèle sur l’appareil répond à sa place quand il est chargé.


## Vos assistants sur tous vos appareils

Les assistants que vous créez voyagent avec votre Bibliothèque : quand **Synchroniser ma Bibliothèque** est activé pour un hôte (Paramètres → Connexions → un hôte — **Tout**, ou **Vos assistants** choisi), chacun y va avec ses instructions, les modèles qu’il utilise et sa photo, et apparaît sur vos autres appareils — y compris sur un nouvel appareil dès que vous vous connectez. Une clé de fournisseur ne voyage jamais : chaque appareil utilise ses propres clés, et un modèle que l’autre appareil n’a pas se replie sur le routage de cet appareil. Un assistant qui ne répond jamais sur un serveur voyage de la même façon. Les assistants ajoutés depuis un serveur ou une recherche restent ceux de ce serveur.

## Photo et profil

Dans les paramètres d’un assistant, touchez sa photo pour changer l’icône et la couleur (le dernier cercle choisit n’importe quelle couleur), ajouter une **image d’en-tête** à son profil, ou **Choisir une photo** pour utiliser une photo (elle est copiée dans l’app, la supprimer de votre galerie ne la retire donc pas). La photo d’un salon n’est qu’une icône et une couleur.

Le profil d’un assistant a deux onglets : **Profil** (qui il est, comment il répond, ce qu’il sait de vous) et **Performances** (combien de réponses, combien de temps il prend d’habitude, combien de temps le fournisseur met à commencer à répondre, jetons, modèles et outils qu’il utilise le plus). **Message** et **Notes** sont à côté de sa photo.


## Compétences (savoir-faire)

**Paramètres → Compétences** liste le savoir-faire que les assistants lisent avant un type de travail : les guides **intégrés** (lecture seule — **Faire la mienne** en copie un pour le modifier ; la vôtre l’emporte à titre égal) et **vos compétences** (des entrées de la Bibliothèque que vous modifiez comme n’importe quel document). Une compétence peut être une **branche** d’une autre (une ligne `Parent: Building apps`) : elle apparaît sous son parent et n’est lue que lorsque le travail en a besoin — *Son des apps* et *Réseau des apps* sont des branches de *Créer des apps*. Les paramètres d’un serveur ont leurs propres **Compétences**, utilisées uniquement dans les salons de ce serveur.

## Compétences (capacités)

Certaines capacités n’ont de sens que pour certains assistants, ce sont donc des **compétences** : seul un assistant qui a une compétence la connaît. Quand vous créez un assistant, les compétences qui correspondent à sa description sont activées pour vous ; modifiez-les quand vous voulez sous **Compétences** dans ses paramètres.

- **Prononciation** — les mots étrangers de ses réponses sont surlignés avec ♪. Touchez-en un : un petit panneau montre comment il se prononce et le joue. Le panneau reste ouvert (faites-le glisser n’importe où, fermez-le avec ×) ; touchez d’autres mots et il se met à jour. Si votre téléphone n’a pas de voix pour une langue (le chinois, par exemple), le panneau utilise votre fournisseur vocal si vous en avez un, ou propose **Installer une voix pour cette langue**, qui ouvre les réglages vocaux du téléphone. Une voix que le téléphone télécharge à la première utilisation peut prendre un moment. Suggéré pour les professeurs de langue et les tuteurs.
- **Vision** — un assistant peut toujours regarder une photo avec un outil : une que vous avez envoyée (plus tôt dans la conversation aussi) ou une de la Bibliothèque — jamais « je ne peux pas la voir ». Ce qu’il a vu est gardé sur la photo.
- **Créer des images** — avec un modèle d’images routé (Paramètres → Routage → **Génération d’images**), il peut créer une image ; elle est enregistrée dans la Bibliothèque et mise sur sa réponse. Il peut partir d’**images de référence** — une photo que vous venez d’envoyer, ou plusieurs de la Bibliothèque (jusqu’à 8 avec les modèles d’images GPT) : « donne à cette photo un air de nuit », « mets la personne de la première photo dans la deuxième ».
- **Rappels** — il peut programmer une notification sur votre téléphone à une heure convenue. Suggéré pour les coachs, les planificateurs et les routines. (Nécessite la version de l’app qui inclut les notifications.) Pour quelque chose qu’il doit vérifier de lui-même encore et encore, utilisez un **objectif** (Menu du salon → Objectifs).

## Publier dans d’autres salons

Un assistant présent dans plusieurs salons peut publier dans un autre quand vous le demandez —
« envoie ce résumé dans le salon Équipe », avec photos, documents ou liens. Par
défaut, il vous montre ici un **brouillon** (où il va, le texte, les
pièces jointes) et ne publie que lorsque vous touchez Approuver. Dans les paramètres de l’assistant,
**Publier dans d’autres salons où il est** peut être **Jamais**, **Brouillon à approuver** (par défaut)
ou **Envoyer quand je dis maintenant** — alors « envoie-le maintenant » saute
le brouillon. Le message publié indique de quel salon il vient, et les infos de chaque salon
listent chaque publication faite par des assistants vers ou depuis ce salon, avec qui a décidé.

## Machines et moteurs de recherche qu’il peut utiliser

Dans les **Autorisations** d’un assistant : avec **Commandes** activé, **Machines qu’il peut utiliser**
limite les machines sur lesquelles il peut lancer des commandes (aucune choisie : toutes). Avec
**Web** activé et plus d’un moteur de recherche configuré, **Moteurs de recherche qu’il peut utiliser**
les choisit dans l’ordre — le n°1 est préféré, le suivant répond quand il échoue ou ne
répond pas. Vous pouvez aussi en nommer un dans votre message (« cherche avec NL01 »).

## Écrire pendant qu’il travaille

Envoyez un message pendant qu’un assistant travaille encore : il le lit à sa prochaine
étape, et la suite de sa réponse continue dans une **nouvelle bulle sous votre message**
— ce qu’il a fait avant reste au-dessus.
