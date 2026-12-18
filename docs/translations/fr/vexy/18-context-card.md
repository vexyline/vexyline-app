# Ce dont l’assistant se souvient (fiche de contexte)

Avant qu’un assistant n’aille chercher plus de contexte — fusionner ce qu’il sait, apporter le contexte d’autres salons ou parcourir votre Bibliothèque — il vous montre d’abord une **fiche de contexte**.

## Ce que montre la fiche

- **Sujet** — ce dont il pense qu’il s’agit.
- **Ce dont je me souviens** — les faits les plus solides qu’il détient, avec son degré de certitude.
- **Entrées de la Bibliothèque qu’il utiliserait** — par leur nom. S’il y en a beaucoup, il dit combien.
- **Incertain** — les faits dont il n’est pas sûr, avec leur ancienneté.
- **Contradictoire** — un fait affirmé de deux façons différentes.

La fiche n’est visible que par vous, et elle est volontairement petite pour ne pas envahir le salon qu’elle doit aider. Elle est construite sur votre téléphone : aucune requête à un fournisseur.

Vous pouvez aussi simplement demander : « de quoi te souviens-tu à mon sujet ? »

## Faits

Les faits sont de courtes notes clé-valeur avec un degré de confiance : les langues que vous parlez, ce sur quoi vous travaillez, comment vous aimez les réponses. Ils sont distincts des notes qu’un assistant écrit lui-même et peuvent être partagés entre vos assistants, pour que vous n’ayez pas à vous répéter auprès de chacun.

Un fait répété par un autre assistant devient confirmé. Une affirmation plus sûre remplace une plus faible. Une contradiction est marquée comme contradictoire. Les faits qui ont une durée de validité expirent d’eux-mêmes.

## Enregistrer des faits depuis une entrée de la Bibliothèque

Une entrée qui EST du contexte structuré — des lignes comme `languages.spoken=en,ru,zh|conf:1.0`, ou un document marqué comme schéma, contexte, configuration ou faits — peut être transformée en faits. Cela se fait à l’import, et vous pouvez aussi demander : « enregistre ces faits dans le contexte. » La prose ordinaire n’est jamais transformée en faits.
