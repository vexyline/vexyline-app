# Les photos et ce que voient les assistants

Vous pouvez envoyer une photo à un assistant et lui poser une question dessus : « qu’est-ce que c’est ? », « lis le texte de cette étiquette », « trouve ça sur Amazon ».

## Envoyer une photo

1. Dans un salon avec un assistant, touchez **+** à côté de la zone de message, puis **Photo** ou **Appareil photo**.
2. Choisissez des photos ou vidéos, une ou plusieurs (jusqu’à 10 à la fois). Elles apparaissent au-dessus de la zone de message. Touchez **×** pour en retirer une.
3. Tapez ce que vous voulez savoir et envoyez. Vous pouvez aussi envoyer des photos sans texte : l’assistant dit ce qu’il voit. Un modèle qui voit reçoit une image fixe d’une vidéo.

## Ouvrir et zoomer sur une photo

Touchez une photo ou une vidéo dans un message pour ouvrir la visionneuse de médias de la conversation. Balayez vers la gauche ou la droite pour parcourir toutes les photos et vidéos de la conversation, celles que vous avez envoyées comme celles apportées par les assistants. Les vidéos se lisent avec leurs propres commandes. Le menu ⋯ enregistre dans votre galerie, partage le fichier lui-même ou l’ouvre dans la Bibliothèque. Pincez pour zoomer, faites glisser pour regarder autour, touchez deux fois pour zoomer sur un endroit ou revenir. Appuyez longuement sur la photo pour le menu du message. Pour la fermer, balayez vers le haut depuis le bord inférieur : la photo suit votre doigt, et si vous la lâchez trop tôt elle revient en place.

## Dessiner et masquer

Dans la visionneuse, touchez le crayon pour dessiner sur la photo.

- Un doigt dessine. Pincez à deux doigts pour zoomer sur un détail et vous déplacer ; le bouton d’ajustement revient à la photo entière.
- La barre du bas contient **Masque**, les couleurs sur une ligne et le pinceau. Le dernier cercle est votre propre couleur : touchez-le, puis faites glisser le long des barres de couleur et de luminosité. Touchez le pinceau pour régler sa taille avec un curseur.
- Les cercles de couleur sont les dernières couleurs choisies. Le cercle arc-en-ciel est le sélecteur de couleur : faites glisser sur le carré pour la nuance et la luminosité, et le long de la barre pour la teinte.
- **Masque** peint la zone sur laquelle un assistant doit travailler (affichée en rose). Annuler, effacer, abandonner (✕) et enregistrer (✓) sont en haut.

## Les assistants et vos masques

Les assistants voient ce que vous avez dessiné : où se trouve le masque, quelle part de la photo il couvre et les couleurs de vos dessins. Ils peuvent aussi regarder la photo avec vos marques. Un travail typique :

1. « Envoie-moi 10 photos du dossier Voyage » — elles apparaissent dans la réponse. « Envoie-en 10 de plus » reprend là où il s’était arrêté.
2. Ouvrez chaque photo et peignez un masque sur ce qui doit changer.
3. « Floute la zone masquée — teste d’abord sur une. » L’assistant floute une photo et la montre ; vous vérifiez l’intensité.
4. « Bien, maintenant toutes. » Il fait le reste, jusqu’à 200 à la fois. La progression s’affiche dans Tâches.

Flou, pixellisation, noircissement et remplissage de couleur se font sur le téléphone, à l’intérieur du masque ou à l’extérieur. Les résultats sont de nouvelles photos à côté des originaux, qui restent inchangés. Pour d’autres travaux, comme retirer un objet, un assistant avec **Commandes** peut copier les photos et leurs masques sur votre ordinateur et y lancer un script.

## Comment l’assistant la voit

La plupart des modèles qui répondent ne voient pas les images, et envoyer une image avec chaque message serait lent et coûteux. Un modèle qui voit regarde donc d’abord la photo, avec seulement votre demande, pas tout le salon. Il écrit une courte description : ce que c’est, les détails et le texte visibles, et ce qui compte pour votre demande, comme une requête de recherche précise.

L’assistant répond ensuite à partir de cette description. Ce qui a été vu est gardé avec la photo : ouvrez les infos de la photo dans la Bibliothèque pour le lire. Une photo qu’aucun modèle n’a encore regardée (envoyée seule, ou quand aucun modèle qui voit n’était configuré) est regardée avec votre message suivant. S’il lui faut un autre détail, il pose une question précise au modèle qui voit (« Nouvel examen : … »). La description reste dans le salon, les questions suivantes savent donc toujours ce qu’il y avait sur la photo.

L’assistant sait aussi où se trouvait chaque photo dans la conversation : celles que vous avez envoyées, celles que vous avez transférées et les images qu’il a créées, dans l’ordre. « Fais une image de la dernière image » utilise la photo envoyée la plus récente, transférée comprise, pas une image plus ancienne qu’il a créée lui-même. Chaque photo envoyée ou transférée depuis sa dernière réponse est regardée, même une qu’un modèle a déjà décrite dans un autre salon.

## Quel modèle voit

- **Voir les images** dans Paramètres → Fournisseurs → **Routage**, si vous l’avez défini ;
- sinon l’un des modèles de l’assistant qui voit (comme Claude, GPT-4o, Gemini, Llama 4 ou Qwen-VL) ;
- sinon n’importe quel fournisseur ajouté qui en est capable.

Si aucun ne le peut, la réponse arrive avec un avertissement indiquant que la photo n’a pas pu être lue. Les modèles sur l’appareil ne voient pas les photos.

## Voir ce qui s’est passé

Appuyez longuement sur la réponse → **Infos du message** → **Comment on en est arrivé là** montre l’étape d’examen (quel modèle, ce qui lui a été envoyé, ce qu’il a vu), les recherches éventuelles et la réponse.

## Examiner les images générées

Chaque image créée par un assistant ou un workflow commence comme **Candidate**. Ouvrez
ses infos pour voir le prompt, le modèle et les photos de référence à partir desquelles elle a été faite,
et pour définir son examen : **Référence pour les prochains essais**, **Examinée par moi**,
**Identité approuvée**, **Approuvée pour le jeu de données** ou **Rejetée**. Les approbations sont
à vous seul — un assistant peut marquer une image comme référence ou rejetée, mais un
« ça a l’air bien, continue » n’approuve jamais rien. Quand un assistant construit un
manifeste de jeu de données, seules les images que vous avez approuvées pour le jeu de données y entrent.

Quand vous demandez une image à partir de plusieurs photos, vous pouvez dire à quoi sert chacune
— « celle-ci pour la personne, celle-là pour la pièce » — et l’assistant
transmet ces rôles au modèle d’image. Ils expriment une intention ; le modèle peut quand même
dériver, regardez donc avant d’approuver.

## Les images entre la Bibliothèque, les conversations et les projets

Sélectionnez des photos dans la Bibliothèque (appui long, puis touchez-en d’autres) et ouvrez ⋯ :
- **Copier vers un projet…** place les fichiers originaux dans le dossier
  `images` du projet, chaque légende à côté de son image dans un fichier `.txt` du
  même nom. Le projet se souvient de quelle photo de la Bibliothèque vient chaque fichier.
- **Exporter en ZIP (avec légendes)…** écrit un ZIP — les images, leurs
  légendes et un `manifest.json` avec les identifiants, l’examen et la façon dont chacune a été faite — dans
  un projet, ou l’enregistre sur cet appareil.
- **Envoyer dans une conversation…** les transfère toutes d’un coup.

Dans un projet, ouvrez un fichier image et touchez **Vers la Bibliothèque** : une image venue
de la Bibliothèque est reliée à la même entrée (pas de copie) ; une nouvelle devient
une photo de la Bibliothèque, avec sa légende `.txt`. Les assistants peuvent aussi faire tout cela
quand vous le demandez, et l’examen d’une image ne change jamais en chemin.

Les infos de chaque photo ont un champ **Légende** : ce qui est propre à cette image.


## Chercher dans les dossiers

Pendant que vous cherchez dans la Bibliothèque, la bande de dossiers reste : sans mots, elle est
comme d’habitude (sans le +) ; pendant la saisie, elle montre chaque dossier dont le nom
correspond, à toute profondeur. Touchez-en un pour chercher à l’intérieur.
