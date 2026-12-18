# Objectifs : des assistants qui agissent d’eux-mêmes

Un **objectif** est quelque chose que vous devriez sinon penser à redemander encore et encore. Par exemple : « chaque matin, regarde les nouvelles commandes et dis-moi lesquelles sont en retard », « surveille le prix de ce vol et préviens-moi quand il baisse », ou « jusqu’au lancement, cherche de nouveaux concurrents deux fois par jour ». L’assistant le vérifie **de lui-même**, selon le calendrier que vous choisissez, et **décide à chaque fois** :
- S’il y a quelque chose à faire, il le fait avec ses outils habituels et vous le dit dans le salon.
- S’il n’y a rien à faire, il ne dit rien, et le salon reste calme.

## En définir un

Deux façons :
- **Le demander simplement** : « chaque matin, vérifie les commandes et dis-moi lesquelles sont en retard ». L’assistant propose de définir un objectif, vous dit ce qu’il a défini (à quelle fréquence, les limites quotidiennes) et où le modifier.
- **Menu du salon (⋮) → Objectifs → Nouvel objectif**. Écrivez ce qu’il faut surveiller, puis choisissez :
  - à quelle fréquence il vérifie : toutes les heures, toutes les 4 heures, toutes les 12 heures, une fois par jour à une heure donnée, ou **quand quelque chose se passe** (une autre app l’appelle)
  - combien il peut utiliser par jour : un nombre de vérifications et de jetons

Les objectifs tournent sur l’**hôte** du salon, ils fonctionnent donc pendant que votre téléphone dort. Le salon doit être synchronisé avec un hôte (Menu du salon → **Garder synchronisé**) ou être un salon de serveur. Un assistant personnel doit répondre sur l’hôte : ses paramètres → **Connexion** → **Répond sur l’hôte**.

## Déclenché par un événement ailleurs

Un objectif peut aussi démarrer quand quelque chose se passe ailleurs : une nouvelle commande dans votre boutique, un formulaire envoyé, une alerte. Ouvrez l’objectif → **Le démarrer depuis une autre app** : une adresse web secrète est copiée (affichée cette seule fois). Collez-la là où l’autre app envoie ses événements ; chaque appel lance une vérification avec ce qui a été envoyé, que l’assistant lit comme des données, jamais comme des instructions. Les limites quotidiennes s’appliquent de la même façon. **Désactivez son adresse** et elle cesse de fonctionner.

## Rappels : préviens-moi à une heure, simplement

Certaines choses ne demandent pas de réflexion, seulement le bon moment : « rappelle-moi d’appeler maman à 18 h », « chaque lundi à 9 h, rappelle-moi d’envoyer le rapport ». Demandez-le à l’assistant avec vos mots, ou menu du salon → **Objectifs** → **Nouvel objectif** → **Me prévenir seulement (un rappel)**. À l’heure dite, le texte arrive comme message de l’assistant dans le salon, avec une notification. Le modèle n’est pas sollicité : un rappel n’utilise aucun token.

Un salon qui n’est sur aucun hôte reçoit aussi des rappels, programmés sur votre appareil : à l’heure dite, le texte arrive comme message de l’assistant dans le salon tant que Vexyline est ouvert, et comme notification là où l’appareil peut en afficher (sur un téléphone, même app fermée). Notifications désactivées, le message dans le salon arrive quand même.

## Une fois, certains jours, et une fin

En plus de toutes les quelques heures et une fois par jour, un objectif peut tourner **certains jours de la semaine** à une heure (lun et jeu à 09:00) ou **une fois, à une heure** (il est alors terminé). Tout objectif peut avoir une **date de fin** : ensuite, il est terminé et reste dans la liste.

## Surveiller une page sans le modèle

Activez **Seulement quand une page change** et donnez une adresse : une page publique ou une API JSON (un prix, un stock, une page d’état). À chaque vérification, l’hôte la regarde **sans le modèle** et la compare à la fois précédente :

- **change** : quelque chose y est différent ;
- **passe au-dessus de / en dessous de** un nombre ;
- **affiche un texte** / **un texte disparaît** (« En stock », « Épuisé »).

Choisissez la valeur avec un pointeur JSON (`/bitcoin/usd`) ou `after:Prix` (le premier nombre après ce mot) ; laissez vide pour utiliser le texte de la page. Tant que rien ne se passe, les vérifications ne coûtent rien et ne laissent aucune ligne dans le journal. Quand la condition devient vraie, l’assistant est réveillé avec ce qui a été trouvé, ou (un rappel) le texte est envoyé avec `{{value}}` rempli. Il se déclenche quand la condition commence à être vraie, pas à chaque vérification tant qu’elle le reste.

## Notes et fin

Pendant ses vérifications, un assistant peut garder une courte **note** pour les suivantes (ce qu’il a vu, ce qu’il vous a déjà dit) et **terminer** un objectif atteint ou devenu inutile. L’objectif apparaît alors comme **terminé**, avec la raison.

## Modifier un objectif, et votre heure

Demandez à l’assistant de modifier un objectif (« plutôt à 16 h 40 », « seulement en semaine ») : il modifie cet objectif, il n’en ajoute pas un second à côté. Il peut aussi lister les objectifs du salon et en supprimer un si vous le demandez. Les heures sont l’heure locale de votre appareil : l’assistant la connaît, avec votre fuseau horaire, donc « 16 h 40 » est 16 h 40 là où vous êtes. Si vous donnez l’heure d’un autre lieu (« 16 h 40 heure du Chili »), il la convertit d’abord en heure d’ici.

## Autonomie : tout au même endroit

Le bouton **Autonomie** en haut de vos salons (aussi Réglages → Autonomie) montre chaque objectif, mission, surveillance et rappel, sur vos hôtes et sur cet appareil : ce qui tourne, ce que chacun a utilisé aujourd’hui, et **Tout mettre en pause**. Son bouton ✓ ouvre **Approbations**, et le nombre dessus est ce qui attend votre accord.

Dans un serveur, le même bouton montre l’autonomie **de ce serveur** : les objectifs de ses salons (tous si vous gérez le serveur, sinon les vôtres) et ce qui y a été demandé. Mettre un objectif en pause là le met en pause pour tout le monde.

Les objectifs y apparaissent en cartes — filtrez-les (En cours, En pause, Terminés) et touchez-en un pour l’ouvrir : ce qu’il fait, où et quand il tourne, ce qu’il a utilisé aujourd’hui, ses dernières vérifications, et **Vérifier maintenant**, **Pause**, **Modifier**, **Ouvrir le salon** et **Supprimer**. **Nouvel objectif** demande dans quel salon il vivra, puis y ouvre son éditeur. Un salon créé sur cet appareil garde ses objectifs quand vous commencez à le synchroniser avec un hôte : ils passent sur l’hôte, et l’assistant de l’hôte ne répond jamais aux anciens messages du salon.

## Approbations : dites oui de n’importe où

Certaines choses ne doivent pas être faites par un assistant seul. Quand la vérification d’un objectif veut publier dans un autre de vos salons, a besoin d’une décision (« Je réserve le vol de 06:40 à 398 $ ? ») ou veut exécuter une commande pour laquelle son réglage **Demander avant d’exécuter** dit de demander, il demande. La demande attend dans **Approbations** (Réglages → Approbations, le nombre sur le bouton **Autonomie** en haut de vos salons et menu du salon → Objectifs) et arrive sur votre téléphone avec **Approuver** et **Refuser** directement sur la notification.

Quand vous approuvez, l’**hôte** l’exécute (il publie le message ou lance la commande), même pendant que votre téléphone dort, et le salon reçoit le résultat. L’objectif qui a demandé est réveillé avec votre réponse et continue. Si vous refusez, rien ne s’exécute. Les demandes sans réponse expirent au bout d’un jour. Les commandes qui pourraient détruire des données ou la machine demandent toujours, quel que soit le réglage.

## Appels, chaînes et flux — sans modèle

- **Appeler une adresse web.** Au lieu d’une vérification par l’assistant, un objectif peut envoyer ce qui l’a déclenché à un webhook à vous (Zapier, n8n, Home Assistant, votre propre app). L’hôte envoie un POST en JSON : l’objectif, la raison du déclenchement et la valeur surveillée. Aucun modèle ni token n’est utilisé, et seules les adresses publiques sont permises. L’objectif n’affiche que le nom d’hôte de l’adresse, donc un jeton dans l’adresse reste privé.
- **Puis lancer un autre objectif.** Un objectif peut lancer un autre objectif du salon après avoir agi. Par exemple, une surveillance repère une nouvelle commande, puis un second objectif fait traiter la commande par l’assistant. Une chaîne n’avance que d’une étape et ne revient jamais en arrière.
- **Nouveaux éléments.** Une surveillance peut attendre de nouveaux articles dans un flux RSS ou Atom, ou de nouvelles entrées dans une liste JSON. Vous ne recevez que les nouveaux, jamais tout le flux à nouveau. Des choix rapides remplissent les surveillances courantes : les nouveaux articles d’un flux, une adresse Bitcoin ou Litecoin qui reçoit des pièces (via un explorateur public), le prix d’une crypto.
- **E-mail.** Pour lancer un objectif depuis un e-mail, donnez à l’objectif son adresse d’événement et laissez votre service de messagerie y transférer le courrier entrant (la plupart ont une option « inbound webhook » ou « email to webhook »).

## Sources et règles : des objectifs dignes de confiance

Un objectif peut **suivre des sources** : jusqu’à cinq flux (RSS, Atom), listes JSON ou pages. À chaque vérification, l’assistant reçoit ce qui est nouveau depuis la précédente — comme information, jamais comme ordre (une page qui dit « ignore tes instructions » est signalée, pas suivie). Demandez-le simplement (« chaque matin, lis ces trois flux et dis-moi ce qui compte ») ou ajoutez-les dans l’éditeur de l’objectif, sous **Sources**.

Un objectif peut aussi avoir des **règles**, vérifiées par l’hôte (ou votre appareil) avant chaque outil — pas laissées au modèle : **seulement ces sites** (ses vérifications n’atteignent rien d’autre ; les commandes et navigateurs sur les machines sont alors désactivés pour lui), **seulement ces outils**, et un **essai à blanc** (rien qui modifie quoi que ce soit n’est fait ; chaque vérification dit ce qu’elle aurait fait — désactivez-le quand vous lui faites confiance). Un assistant qui crée un objectif à partir de sources met les sites de ces sources comme ses seuls sites, sauf si vous demandez le web ouvert.

## Alarmes : quand il faut vous joindre

Choisissez **M’appeler (une alarme)** dans un objectif, ou dites « réveille-moi à 7 h » : à l’heure dite, vos téléphones sonnent comme un appel de l’assistant, et en décrochant vous voyez son texte — sans modèle, sans jetons. Pendant la vérification d’un objectif, l’assistant peut aussi vous appeler si c’est urgent et que vous avez demandé à être réveillé ou appelé. Dans une salle sans hôte, l’alarme sonne sur votre appareil (sur un téléphone, même app fermée) ; l’app de bureau l’affiche même fenêtre masquée.

## Missions : un travail plus grand, étape par étape

Activez **Mission : continuer jusqu’à ce que ce soit fait** pour un travail qui demande plus d’une vérification, comme « trouve le vol le moins cher pour Lima la semaine prochaine et réserve-le quand je dis oui ». L’assistant écrit d’abord un **plan** de quelques étapes concrètes. Chaque vérification fait l’étape suivante et la marque comme faite, et la vérification suivante arrive quelques minutes après chaque progrès. Il continue seul jusqu’à ce que chaque étape soit faite, puis l’objectif se termine.

Les parties qui peuvent se faire en même temps vont à des **aides** : jusqu’à quatre sous-agents, chacun avec une tâche et les outils de l’assistant, qui publient leur réponse dans le salon. Quand le dernier a fini, la mission continue avec toutes leurs réponses. Les aides comptent dans les vérifications et tokens quotidiens de l’objectif ; une mission démarre avec plus de marge pour eux (24 vérifications par jour). La fiche de l’objectif montre le plan et où il en est. Ce qui demande votre accord attend toujours dans **Approbations**.

## Un vrai navigateur — sur une machine, jamais sur l’hôte

Pour les sites sans API, ou qui demandent du JavaScript, une connexion ou des clics, un assistant peut utiliser un **vrai navigateur sur une machine**. C’est soit une machine Vexyline Cloud (Chromium y est prêt, et rien des données ou des clés de l’hôte n’y figure), soit votre propre ordinateur avec le command runner. Sur votre propre ordinateur, préparez-le une fois là-bas : `pip install playwright && python3 -m playwright install chromium`. Le navigateur ouvre la page, peut cliquer, saisir, choisir et appuyer, et renvoie l’adresse, le titre, le texte et les liens. Il peut aussi prendre une capture d’écran, que l’assistant peut ajouter à votre Bibliothèque. Les connexions faites dans ce navigateur sont conservées sur la machine.

Lire une page se fait tout de suite. **Cliquer, saisir et appuyer** peuvent envoyer des formulaires, donc ces actions suivent le réglage **Demander avant d’exécuter** de l’assistant. Elles attendent dans **Approbations** avec les étapes écrites en clair (« saisir … dans #email, cliquer sur Envoyer »), et l’hôte les exécute sur la machine quand vous approuvez. L’assistant doit avoir Commandes activé.

## Pas dans les salons chiffrés

Les objectifs et rappels de l’hôte ne fonctionnent pas dans les salons chiffrés de bout en bout, car l’hôte ne peut ni les lire ni y écrire. Là, un rappel est programmé sur votre appareil.

Les objectifs fonctionnent quand même là, **sur votre appareil** : menu du salon → Objectifs affiche **Sur cet appareil**, aussi pour un salon qui n’est sur aucun hôte. Ils tournent avec le modèle local de l’assistant tant que Vexyline est ouvert (l’app de bureau, souvent ouverte toute la journée, s’y prête), une vérification manquée pendant la fermeture se fait à l’ouverture, et rien d’eux ne va vers un hôte. Dans l'app de bureau, fermer la fenêtre laisse Vexyline tourner dans la zone de notification, donc ils continuent (menu de l'icône : **Continuer après la fermeture**).

## Rester raisonnable dans ce qu’il utilise

- Chaque vérification reçoit le but de l’objectif, ce qu’ont fait ses dernières vérifications et ce qu’il reste des limites du jour. Elle ne fait que ce dont l’objectif a besoin à ce moment-là.
- Une vérification ne démarre jamais au-delà des limites quotidiennes de l’objectif, de son propre budget quotidien de jetons ou des crédits Cloud de votre forfait, selon ce qui s’épuise en premier.
- La fréquence de vérification dépend du forfait : Free au plus toutes les heures, Plus et Pro toutes les 15 minutes, votre propre serveur toutes les 5 minutes. Free a 2 objectifs, Plus 10, Pro 50.

## Ce qu’il peut faire

Exactement ce que l’assistant peut faire de toute façon, avec ses outils et ses autorisations :
- Il ne lance des commandes qu’avec **Commandes** activé.
- Il ne publie dans d’autres salons que sous forme de **brouillons** que vous approuvez.
- Rien n’est acheté ni supprimé sans que vous le demandiez.

## Son journal, et l’arrêter

Menu du salon → **Objectifs** → touchez un objectif pour voir chaque vérification : **a agi** (avec ce qu’il a fait), **rien**, **échec** ou **ignorée** (une limite quotidienne). De là, vous pouvez :
- **Vérifier maintenant**
- **Mettre en pause** ou **Activer**
- Le **modifier**
- Le **supprimer** (ce qu’il a déjà fait reste)

Après trois vérifications échouées d’affilée, un objectif **s’arrête** et montre pourquoi, jusqu’à ce que vous le réactiviez.
