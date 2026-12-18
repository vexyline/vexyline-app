# Infos du message : comment une réponse a été produite

Chaque réponse d’assistant garde une trace de la façon dont elle a été produite. Appuyez longuement sur la réponse et touchez **Infos du message**.

## Ce qu’elles montrent

- **Répondu par** — la connexion qui a répondu : **Sur cet appareil**, ou le nom d’un fournisseur que vous avez ajouté.
- **Modèle** — l’identifiant exact du modèle.
- **Durée** — combien de temps la réponse a pris.
- **Jetons** — combien de texte est entré et sorti. Marqué **estimé** quand le moteur ne donne pas de chiffres exacts (modèles sur l’appareil).
- **Ce qu’il retient** — le réglage de mémoire utilisé pour ce tour.
- **Instructions** — les instructions complètes données à l’assistant, exactement telles qu’envoyées.
- **Budget de contexte** — comment l’espace de lecture du modèle a été utilisé : instructions, salon, passages consultés, résumés.
- **Salon vu** — quels messages précédents ont été inclus, et lesquels ont été **résumés**.
- **Ce qu’il a consulté** — les passages du manuel, de la Bibliothèque ou de documents joints qui ont été donnés à l’assistant.
- **Notes à votre sujet utilisées** — les notes qui ont été incluses.

## Aller au message

Quand vous ouvrez **Infos du message** hors du salon, par exemple depuis le ⓘ d’une note, **Aller au message** vous amène au salon et met cette réponse en évidence.

## Traduction

Quand un message a été traduit, les Infos du message indiquent ce qui l’a traduit pour chaque langue : votre fournisseur, ML Kit sur ce téléphone, le modèle sur l’appareil ou le guide de conversation intégré — et si la traduction a été réutilisée d’une traduction précédente.

## Chronologie : où le temps est passé

**Chronologie** (touchez pour ouvrir) montre une barre de l’emploi du temps d’une réponse — ce téléphone, la réflexion du fournisseur, l’écriture et les outils entre les deux :

- **Préparation (ce téléphone)** — rassembler l’historique, les notes, les faits et tout ce qui est consulté ; y compris combien de temps il a attendu le travail de fond (comme la cartographie ou l’indexation) et de quel travail il s’agissait.
- **Pour chaque appel au modèle** : le temps jusqu’à sa réponse, le temps jusqu’à l’apparition des premiers mots, et la durée du flux de la réponse, avec le nombre de morceaux reçus.

En dessous, un court verdict indique ce qui ressort, par exemple que le fournisseur a mis longtemps à démarrer, ou qu’une réponse est arrivée d’un bloc parce que le flux a été mis en mémoire tampon en chemin. Sur le téléphone, vos réponses passent avant le travail de fond.

## Comment on en est arrivé là

**Comment on en est arrivé là** liste chaque étape dans l’ordre, y compris celles d’avant le début de la réponse : recherches sur le téléphone, résumé de messages plus anciens, examen d’une photo, chaque recherche ou article lu, et rédaction de la réponse.

La première ligne fait le total du tour : combien d’étapes, combien d’appels distincts au modèle, les jetons entrés et sortis sur l’ensemble, et la durée totale. Pour les outils de carte, chaque étape montre aussi le parcours : les nœuds visités et les relations suivies. Chaque étape indique ensuite quel modèle l’a exécutée, ce qui lui a été envoyé (pour une photo : seulement l’image et votre demande, pas le salon), ce qui est revenu, combien de temps cela a pris, et si le résultat venait du cache.

## Avertissements sur les réponses

Un triangle d’avertissement à côté du nom de l’assistant signifie que la réponse a fonctionné mais avec une réserve, écrite sous la réponse : un autre modèle a répondu parce que le premier a échoué, une recherche a échoué, ou le modèle n’a pas pu chercher alors que vous le lui demandiez. Une marque rouge signifie que la réponse a échoué. **Infos du message** donne les détails.

## Plus d’un modèle

Quand plusieurs modèles ont travaillé sur une réponse, **Modèles de cette réponse** les liste dans l’ordre. Par exemple : le modèle qui a regardé une photo, un modèle léger qui a commencé puis passé la main à un plus puissant, un modèle qui a échoué et celui qui a écrit la réponse. **Choisi pour** indique quand un modèle a été choisi parce que la tâche était légère ou lourde.

## Quand un fournisseur a échoué

Si le fournisseur choisi a échoué et qu’une autre connexion a répondu, **Infos du message** dit quel fournisseur a échoué et pourquoi. Si rien n’a pu répondre, la réponse le dit, et **Infos du message** affiche l’erreur.

## Longs salons

Pour garder chaque requête légère, l’assistant voit les longs messages anciens raccourcis à leur début, avec une note indiquant comment lire la suite. Quand il en a besoin en entier, il le relit (vous verrez peut-être « Relecture d’un message précédent »). Les longues pages web et articles sont aussi lus par parties, et les résultats de recherche déjà utilisés sont raccourcis. Si un fournisseur dit qu’une requête est trop volumineuse, l’app raccourcit la recherche et réessaie une fois.

## Sources supprimées

Les Infos du message pointent vers des messages, des passages et des notes ; elles n’en gardent pas de copie. Si vous en supprimez un, la trace l’affiche comme supprimé au lieu d’en garder une copie privée.

## Réponses arrêtées

Une réponse que vous arrêtez garde sa trace : chaque étape effectuée, les jetons, la chronologie
et — si une étape était en cours — laquelle a été coupée. La tâche de l’assistant
se souvient de cette étape : après **Continuer**, il vérifie ce qu’elle a fait avant de
la répéter.
