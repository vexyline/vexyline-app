# Confidentialité

Vexyline est conçu pour que le téléphone fasse le travail et que le cloud ne serve que quand vous le choisissez.

## Ce qui reste sur l’appareil

Les salons, les notes à votre sujet, la Bibliothèque, l’index de recherche et les modèles sur l’appareil sont stockés sur votre téléphone.

## Ce qui quitte l’appareil

Du texte n’est envoyé à un fournisseur cloud que si vous avez ajouté ce fournisseur et l’avez affecté à une tâche, soit pour toute l’app dans **Routage**, soit pour un assistant dans **Répond avec**. La requête contient ce dont l’assistant a besoin pour ce tour : ses instructions, la partie pertinente du salon, les passages consultés et les notes. **Infos du message** montre exactement ce qui a été envoyé.

## Salons chiffrés (de bout en bout)

Un salon peut être **chiffré de bout en bout** — lisible seulement sur les appareils de ses membres, sur Vexyline Cloud comme sur un serveur que vous gérez vous-même. Les clés restent sur vos appareils ; 12 mots les ramènent sur un nouvel appareil. Tout à ce sujet : [Salons chiffrés](29-encryption.md).

## Clés API

Les clés sont gardées dans le trousseau de l’appareil, jamais dans les données de l’app, et ne sont envoyées qu’au fournisseur auquel elles appartiennent. Retirer un fournisseur supprime sa clé.

## Suppression

Supprimer une note, un message ou une entrée de la Bibliothèque la supprime vraiment. Les traces des réponses passées pointent vers ce qu’elles ont utilisé au lieu d’en garder des copies, elles affichent donc **supprimé** au lieu du contenu.

## Mots de passe et secrets

Paramètres → Sécurité et confidentialité → **Mots de passe et secrets** : le code PIN de l’app, et
les **Secrets** — des jetons pour des services sans fournisseur intégré
(par exemple `CIVITAI_API_KEY`, `RUNPOD_API_KEY`). Ils sont nommés comme des
variables d’environnement, gardés dans le trousseau du téléphone et jamais réaffichés
après l’enregistrement. Les clés des fournisseurs d’IA restent avec leur fournisseur
(Intelligence → Fournisseurs).
