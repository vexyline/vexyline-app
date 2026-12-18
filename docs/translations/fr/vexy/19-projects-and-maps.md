# Projets et cartes

Les assistants peuvent s’orienter dans de grandes choses — un projet de code, votre Bibliothèque, un long salon — grâce à des **cartes** : ce qu’il y a, comment les morceaux se relient et un court résumé de chacun, pour ne lire que ce qui compte.

## Importer un projet

1. Dans un salon, touchez **+** → **Fichier** et choisissez un **.zip** du projet.
2. L’app le décompresse dans son propre espace de travail (l’archive d’origine est conservée), ignore les dépendances, les sorties de compilation et les fichiers binaires, et le cartographie : dossiers, fichiers, fonctions et classes, sections de documents, scripts du projet, quel fichier importe lequel et les paquets qu’il utilise.
3. Une entrée **espace de travail** apparaît dans la Bibliothèque avec un résumé et ce qui n’a pas pu être cartographié.
4. Posez des questions sur le code de votre projet dans le salon (« où est gérée la connexion ? », « que fait ce zip ? ») : l’assistant répond à partir de la carte du projet et des fichiers qu’il lit.

Ensuite, demandez simplement : « comment la boutique est-elle organisée ? », « où est gérée la connexion ? », « renomme cette fonction partout où elle est utilisée ».

## Comment l’assistant s’en sert

Il part de la vue d’ensemble, trouve la partie pertinente, l’ouvre pour voir ce qu’elle contient et à quoi elle se relie, puis ne lit que les lignes dont il a besoin. Vous pouvez suivre cela dans les étapes sous sa réponse et dans **Infos du message → Comment on en est arrivé là**.

Pour un gros travail (une app de nombreux fichiers, une longue refonte), l’assistant le découpe en **tâches**. Chaque étape nomme les fichiers et notes dont elle a besoin, et à chaque tour l’assistant ne charge que le contexte de cette étape — les fichiers dans leur révision actuelle, ce qu’ont fait les étapes précédentes — au lieu de tout le projet. Les gros diffs de l’historique sont calculés par le cœur natif rapide de l’app.

## Comment les choses se relient

Tout ce qui est dans une carte — une fonction, une section d’une entrée de la Bibliothèque, une question dans un salon — est relié aux **noms** qu’il définit, appelle ou mentionne. C’est ainsi qu’un assistant peut répondre :

- « qui appelle cette fonction ? » et « où est-elle définie ? » ;
- « quelles notes en parlent ? » — une section de la Bibliothèque qui mentionne `makeStore` rejoint la fonction qui la définit ;
- « quel rapport entre ma question et ce fichier ? » — il suit la chaîne depuis la question, par le nom, jusqu’au code.

Les appels de code sont associés par nom, donc un appel à un nom défini à plusieurs endroits est relié à tous. Les assistants le savent et vérifient la source.

## Écrire des relations dans vos propres notes

N’importe quelle entrée de la Bibliothèque ou message peut énoncer des relations que l’assistant suivra :

- `[[Humboldt Current]]` marque un concept ; chaque endroit où il apparaît est relié.
- Une ligne comme `Humboldt Current --cools--> Chilean coast` énonce une relation. Chaque ligne de ce type devient un lien que l’assistant peut parcourir : « qu’affecte le courant de Humboldt à deux étapes de distance ? », « quel est le lien entre El Niño et Valparaíso ? ».
- Les noms entre accents graves (`fetchTideTable`) rejoignent les cartes de code.

## Comment un assistant travaille sur du code

- **Il ne lit jamais deux fois les mêmes lignes.** Tout ce qu’il a lu dans une tâche reste en vue — son **ensemble de travail** — tenu à jour pendant ses modifications (il voit chaque fichier tel qu’il est maintenant). Quand vous dites *continue* plus tard, la tâche démarre avec les mêmes fichiers sous la main.
- **Instructions du projet.** Un `VEXYLINE.md` (ou `AGENTS.md` / `CLAUDE.md`) dans le projet est lu au début de chaque tâche : conventions, commandes pour compiler et tester, ce qu’il ne faut pas toucher. Demandez à un assistant de *noter* quelque chose (« note que les tests se lancent avec cargo test -p core ») et il y ajoute une ligne.
- **Les questions larges vont à un assistant auxiliaire.** « Comment la connexion est-elle câblée ? » — l’assistant envoie un *explorateur* qui cherche dans son propre contexte et revient avec la réponse et les endroits exacts, pour que la tâche principale reste concentrée.
- Les tours de programmation ont beaucoup de petites étapes (chercher → lire → modifier → vérifier) et continuent tant qu’ils modifient et vérifient encore.

## Trouver du code

Un assistant s’oriente d’abord par le moins coûteux : **grep** (une expression régulière sur l’espace de travail, avec les lignes autour de chaque résultat) → lecture des seules lignes nécessaires → modification par numéros de ligne. La carte sert aux gros projets et au suivi des dépendances : qui appelle une fonction, ce qui casse si elle change, comment deux parties se relient.

Dans les étapes d’une réponse, touchez une étape pour la déplier : une étape d’**écriture** se termine par **Afficher les modifications** (le diff du fichier, comme dans l’historique d’un espace de travail) et une étape de **lecture** par **Afficher les lignes a–b** (uniquement les lignes lues).

## Modifications

L’assistant modifie les fichiers par numéros de ligne à partir de ce qu’il a lu : il ne réécrit jamais un fichier entier pour changer quelques lignes. Après une modification, seule la partie de la carte de ce fichier est mise à jour — le reste du projet n’est pas touché, les gros projets restent donc rapides et la carte cohérente. Si un fichier a changé depuis sa lecture, la modification est refusée et il le relit, si bien qu’un changement n’atterrit jamais au mauvais endroit. Chaque modification peut être annulée exactement — demandez-lui d’annuler, et il revient sur le dernier changement de ce fichier.

Chaque lecture et écriture nomme l’**espace de travail** concerné, la **révision** du fichier
(un code court pour son contenu) et, pour une écriture, l’**ensemble de modifications** dans lequel elle est entrée
et combien de lignes elle a ajoutées et retirées. Une modification basée sur une révision plus ancienne est
refusée sans rien changer, et une requête relancée n’est pas appliquée deux fois.

## Historique de l’espace de travail

L’historique d’un espace de travail liste ses ensembles de modifications, du plus récent au plus ancien ; chaque fichier est marqué
**+** ajouté, **~** modifié ou **−** supprimé, avec ses nombres de lignes. Un assistant peut
ouvrir le diff d’un fichier dans un ensemble de modifications, et avant d’annuler un ensemble, il
peut prévisualiser ce qui serait restauré, ce qui est laissé tel quel parce que modifié depuis,
et quels fichiers des modifications ultérieures ont touchés.

## La carte est-elle à jour ?

La carte indique quand elle est **en retard** sur son espace de travail : combien de modifications ont été faites
depuis sa construction. Les numéros de ligne et les noms de la carte peuvent alors être décalés, et
l’assistant lit le fichier avant de le modifier (Diagnostics → **Mettre à jour les cartes**
reconstruit les cartes).

Deux espaces de travail peuvent porter le même nom (une copie pour comparer, c’est bien) : la liste montre
l’âge de chacun, et un assistant qui en crée un avec un nom déjà utilisé est d’abord informé
de l’existant.

## Ce que les cartes ne savent pas

Les cartes sont construites en lisant les fichiers à la recherche de motifs, pas en les exécutant ni en les compilant entièrement. Les appels entre fonctions sont associés par nom, et les appels faits via un objet (`store.dispatch(…)`) ne sont pas suivis. L’entrée de l’espace de travail liste ce qui a été ignoré et ce qui n’est pas cartographié ; l’assistant le sait aussi, il vérifie donc la source au lieu de deviner.

## La Bibliothèque et les salons

Votre Bibliothèque est aussi une carte : entrées regroupées par type et découpées en sections, reliées au salon d’où elles viennent, à l’assistant qui les a créées et aux noms qu’elles mentionnent — si bien que les entrées sur un même sujet, et le code dont elles parlent, sont reliés. Quand une entrée change, seule cette entrée est recartographiée. La carte d’un salon, ce sont ses demandes, les réponses qui y ont répondu, les documents produits et ce qu’ils mentionnent. Les nouveaux messages s’ajoutent au fil du salon. Les apartés privés avec un assistant n’entrent jamais dans une carte.

## Examiner un espace de travail

Ouvrez un espace de travail dans la Bibliothèque : **Fichiers** montre ses dossiers sous forme d’arbre. Touchez un
fichier pour voir sa **structure** — fonctions, classes et méthodes avec leurs plages de
lignes, issues de la carte du projet — et son contenu numéroté.

**Masqués** (l’œil à côté de **Fichiers**) liste aussi les dossiers masqués — `.vexyline`, avec les
fiches de projet de l’assistant dans `.vexyline/cards/`, et `.git`. Touchez-le de nouveau pour les masquer.

Les assistants travaillent sur le code de la même façon : `code_context` leur donne le code
d’une fonction, ce qu’elle utilise (suivi entre fichiers) et qui l’appelle, si bien qu’une modification est
faite à partir du code qu’elle touche plutôt que de fichiers entiers. Après une modification, on leur
indique quels appelants pourraient devoir changer.

## Comment les assistants travaillent sur un projet

Un assistant qui modifie un projet suit une boucle : il **examine** (la carte,
le code autour de ce qu’il va changer, la forme des données), **planifie** des étapes
qui nomment chacune les fichiers et notes nécessaires et la façon dont elles seront vérifiées,
change un peu, **vérifie**, et vous dit ce qui est **vérifié** et ce qui n’est
**pas testé**. Chaque modification qu’il fait est enregistrée (et annulable), et
la carte suit chaque modification aussitôt.

Il tient ses propres courtes **fiches de projet** — l’architecture, les
conventions, où vivent les données, comment tester — sous forme de fichiers dans le projet
(`.vexyline/cards/`), pour qu’une conversation ultérieure parte d’elles au lieu de
tout relire. Vous pouvez les ouvrir et les modifier comme n’importe quel fichier.

Les données qui grandissent (mots, niveaux, questions) sont gardées dans leur propre fichier sous forme de
liste d’éléments de même forme ; l’assistant voit cette forme et ajoute les nouveaux
éléments à leur place au lieu de réécrire le fichier.
