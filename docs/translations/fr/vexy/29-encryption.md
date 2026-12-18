# Salons chiffrés

Un salon **chiffré de bout en bout** ne peut être lu que sur les appareils des personnes qui en font partie. Ses messages, photos, fichiers et messages vocaux sont verrouillés sur votre appareil avant d’en sortir. L’hôte les garde comme du bruit, sur Vexyline Cloud comme sur un serveur que vous gérez vous-même. Personne parmi ceux qui gèrent l’hôte ne peut les lire, Vexyline compris.

```figure:flow
phone | Votre téléphone | Le contrat est signé — à neuf heures.
host | L’hôte | 9fQxL2vT+aB0kz7WcR1nHq3sYp8uE5mJ4dGt6oVyXi
phone | Son téléphone | Le contrat est signé — à neuf heures.
```

## Vos clés sont vos jeux de clés

Vos salons chiffrés s’ouvrent avec les mêmes **12 mots** que vos portefeuilles : vos **jeux de clés**, dans Réglages → Confidentialité et sécurité → **Chiffrement**. Il n’y a rien d’autre à configurer :

```figure:steps
key | Un jeu de clés crée vos clés | Sur votre appareil, à partir de ses 12 mots : une clé X25519 et une clé ML-KEM-768 (post-quantique). L’hôte ne reçoit que les moitiés publiques.
lock | Votre premier salon chiffré utilise Main | Si vous n’avez encore aucun jeu de clés, Main est créé à ce moment-là — ses 12 mots sont dans Jeux de clés, à noter.
words | Chaque jeu de clés ouvre ses salons | Sur chaque hôte, tout seul — rien à retaper.
```

Créer les clés prend une seconde la première fois, exprès : cette lenteur rend vaine toute tentative de deviner les mots.

## Créer un salon chiffré

Nouveau salon → choisissez un hôte (ou ouvrez un serveur) → activez **Chiffré de bout en bout**. Vous décidez au moment de créer le salon ; cela ne peut pas être changé ensuite.

- **Un salon à vous** : son nom est chiffré aussi. Partagez-le avec Menu du salon → **Code du salon**.
- **Un salon dans un serveur** : ses membres sont tous ceux qui peuvent voir le salon. Son nom reste visible dans le serveur, comme les noms des autres salons ; les messages et fichiers sont chiffrés.

Un salon chiffré affiche un petit **cadenas** à côté de son nom dans la liste.

Avec plusieurs jeux de clés, choisissez celui qu’il utilise sous **Clés de** (Main sauf si vous en choisissez un autre).

## Un autre appareil

Sur un nouveau téléphone ou dans l’app web, connectez-vous, puis ajoutez vos 12 mots dans **Jeux de clés** → **Importer 12 mots**. Vos salons chiffrés de chaque hôte s’ouvrent tout seuls. La partie de chaque hôte sur la page Chiffrement indique quel jeu de clés ouvre ses salons ; s’ils utilisent des mots qui ne sont aucun jeu de clés de l’appareil, elle le dit et propose **Importer 12 mots**.

## Mots perdus ?

Si aucun appareil n’a les mots qu’utilisent les salons d’un hôte, choisissez-y **Repartir avec de nouvelles clés** : votre jeu de clés principal devient leurs clés.

```figure:cards
users | Les salons avec d’autres personnes reviennent | Dès que l’une d’elles ouvre le salon, son appareil donne à vos nouvelles clés chaque clé du salon depuis votre arrivée.
lock | Un salon où vous étiez seul reste verrouillé | Personne d’autre n’a sa clé : il ne peut plus être ouvert.
phone | Vos autres appareils ont besoin du jeu de clés | Importez-y une fois les 12 mots de Main.
```

## Quand quelqu’un part

Quand une personne qui pouvait lire le salon le quitte, ou est retirée du serveur, le message suivant attend qu’un appareil membre ait créé une **nouvelle clé de salon** pour ceux qui restent. Cela se fait tout seul. La personne partie garde ce qu’elle pouvait lire avant, et n’obtient jamais la nouvelle clé.

## Ce qui change dans un salon chiffré

Rien de ce qui est écrit ou dit dans le salon ne part chez un fournisseur :

- la traduction et la transcription ne tournent que sur l’appareil ;
- les appels n’ont pas de sous-titres ;
- les assistants ne répondent qu’avec un modèle sur l’appareil ; les autres le signalent ;
- un assistant que vous interrogez en privé ne voit que votre question, pas la conversation ;
- les notifications disent seulement « Nouveau message chiffré ».

## Documents et entrées de la Bibliothèque

Une entrée envoyée dans un salon chiffré (un document, une note, une image ou un fichier de votre Bibliothèque) part en entier, scellée comme une photo. Sa clé voyage à l’intérieur du message chiffré. Les autres voient son titre et ses premières lignes ; un appui l’ouvre dans leur Bibliothèque. Les projets et les apps ne partent que sous forme de texte.

Les entrées issues d’un salon chiffré restent sur l’appareil : écrites là par un assistant, collées là ou ouvertes depuis un message. La synchronisation de la Bibliothèque ne les envoie jamais à un hôte, et le salon ne propose pas la Bibliothèque d’un serveur. Un lien de partage est le seul moyen de déposer une copie lisible sur un hôte, et le panneau du lien le signale.

## Ce que l’hôte voit encore

L’hôte ne peut lire ni les messages, ni les fichiers, ni le nom d’un salon à vous. Il voit en revanche qui est dans le salon, quand les messages sont envoyés et la taille des messages et des fichiers. Les appels sont chiffrés entre les appareils par WebRTC ; leurs clés sont convenues via l’hôte et ne sont pas encore vérifiées avec les codes de sécurité. Sur vos appareils, les messages et fichiers ouverts sont gardés comme les autres : verrouillez l’app (Verrouillage de l’app) si d’autres utilisent votre téléphone.

## Code de sécurité

**Votre code de sécurité** (Paramètres → Chiffrement) est un code court tiré de vos clés publiques. Dans un salon chiffré, **⋯ → Codes de sécurité** liste le code de chaque membre tel que VOTRE appareil détient ses clés — les clés pour lesquelles il scelle la clé du salon. Demandez à la personne de vous lire son propre code, en personne ou lors d’un appel : les mêmes chiffres signifient que ce sont bien ses clés et que personne, l’hôte compris, ne les a remplacées en chemin. Des chiffres différents : ses clés ont été remplacées (ou elle en a créé de nouvelles) — ne partagez rien de secret là tant que vous ne savez pas pourquoi.

## Jeux de clés

Paramètres → Sécurité et confidentialité → Chiffrement commence par **Vos jeux de clés — salons et portefeuilles** : des ensembles de 12 mots gardés sur ce téléphone. Chacun indique ce qu’il ouvre : **Salons et portefeuilles**, salons uniquement, portefeuilles uniquement, ou **Non utilisé**. **Nouveau jeu de clés** crée 12 nouveaux mots (affichés une fois ; vous pouvez les revoir après votre PIN ou votre empreinte), et **Importer 12 mots** ajoute des mots venant d’un autre portefeuille. Touchez un jeu pour afficher ses mots, **Utiliser pour les salons et portefeuilles**, **Renommer** ou **Retirer de ce téléphone**. **Utiliser pour les salons et portefeuilles** fait passer le portefeuille sur ce jeu et déplace vos salons chiffrés de chaque hôte vers des clés tirées de ses mots — chaque clé de salon que cet appareil peut lire est déplacée d’abord ; les anciens mots n’ouvrent plus vos salons, et vos autres appareils ont besoin une fois des nouveaux mots. Chaque jeu de clés ouvre ses propres salons tout seul ; dans Nouveau salon, **Clés de** choisit le jeu qu’utilise un nouveau salon chiffré. En dessous, les **Salons chiffrés** de chaque hôte disent quels jeux de clés les ouvrent sur cet appareil (si aucun : **Importer 12 mots**).

## La partie technique

```figure:cards
key | X25519 + ML-KEM-768 | Une clé de salon parvient à chaque membre enveloppée par les deux. Elle reste sûre tant que l’une tient, y compris face aux futurs ordinateurs quantiques.
shield | XChaCha20-Poly1305 | Chaque message et fichier est scellé avec. Un octet modifié est refusé.
words | scrypt | Il transforme vos 12 mots en la clé qui verrouille vos clés (N = 2^15, r = 8, p = 1).
```

Les clés utilisent les bibliothèques auditées noble. La phrase utilise la liste de mots anglaise BIP-39 : 128 bits aléatoires plus une somme de contrôle. Dans l’app web, les clés sont gardées dans le stockage de ce navigateur, pas dans le trousseau d’un téléphone.
