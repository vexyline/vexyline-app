# Dépannage

## Un assistant dit « Impossible de générer une réponse »

Appuyez longuement sur la réponse et touchez **Infos du message** pour voir l’erreur. Causes fréquentes :

- **Clé refusée (401 ou 403).** La clé API est erronée, expirée ou n’a pas les droits. Ouvrez Paramètres → Fournisseurs, touchez le fournisseur, collez de nouveau la clé et touchez **Envoyer un message de test**.
- **Modèle introuvable (404).** L’**Identifiant du modèle** est mal orthographié ou indisponible pour votre compte. Touchez **Récupérer les modèles** dans les détails du fournisseur et choisissez-en un dans la liste.
- **Limite atteinte ou crédit épuisé (429).** Le fournisseur a refusé à cause de limites ou de la facturation. Vérifiez votre compte sur le site du fournisseur, ou patientez et réessayez.
- **Serveur injoignable.** Pas d’internet, ou, pour un serveur auto-hébergé, le téléphone n’atteint pas l’**URL de base**. Vérifiez que le téléphone et l’ordinateur sont sur le même réseau et que l’adresse inclut le port.
- **Aucun modèle sur l’appareil.** Rien d’autre n’a répondu et aucun modèle n’est chargé sur le téléphone. Téléchargez-en un dans Paramètres → **Modèles sur cet appareil**, ou ajoutez un fournisseur cloud.

## Le test fonctionne mais les salons utilisent l’appareil

Vérifiez **Répond avec** sur l’assistant. **Comme l’app** suit **Réponses des assistants** dans Paramètres → Fournisseurs → **Routage** ; cette ligne doit pointer vers votre fournisseur.

## Vexy ne sait pas quelque chose sur l’app

Vexy répond à partir de ce manuel. Si une question n’y est pas traitée, Vexy doit le dire plutôt que deviner. **Infos du message** → **Ce qu’il a consulté** montre quelles parties du manuel Vexy a reçues.

## Un document a été joint mais l’assistant ne l’utilise pas

Ouvrez le document dans la **Bibliothèque**. S’il indique que le PDF nécessite un OCR, c’est un scan sans texte lisible, et il n’a pas été indexé. Les PDF protégés par mot de passe et les anciens fichiers Word (.doc) sont refusés ; la tâche dans **Toutes les tâches** dit pourquoi. Les documents ne sont cherchés que dans le salon où ils ont été joints, et pas quand **Ce qu’il retient** est sur **Aucune mémoire**.

## Aucune note n’apparaît

Les notes exigent que l’assistant ait des catégories sous **Se souvient de vous**. Les notes sont écrites par le modèle après chaque réponse. Si rien ne peut les écrire (aucun modèle sur le téléphone et aucun fournisseur), aucune n’apparaît.

## L’app semble lente quelque part

Notez l’écran et ce que vous avez fait juste avant, et si c’est toujours lent après avoir fermé et rouvert l’app. Une lenteur qui n’apparaît qu’après une longue session et disparaît après un redémarrage indique que quelque chose s’accumule. Les développeurs la mesurent avec les outils de la version de développement : le **Perf Monitor** du menu développeur, le profileur de React DevTools et celui d’Android Studio.

## L’app prend trop de place

Paramètres → **Données et stockage** montre sous forme de graphique ce que l’app garde — fichiers de la Bibliothèque, espaces de travail, voix générée, modèles sur l’appareil, cache. **Vider le cache** libère les fichiers temporaires ; les modèles sur l’appareil sont généralement la plus grosse part et peuvent être supprimés dans **Modèles sur l’appareil**. Sur Android, **Enregistrer les téléchargements dans** définit le dossier où va chaque téléchargement (créez un dossier « Vexyline » dans Téléchargements). Dans l’app de bureau, les fichiers et la base de données (salons, messages, l’index de la Bibliothèque) sont gardés sur le disque de l’ordinateur, dans le dossier de données de l’app : l’espace restant est celui du disque. Quand l’app web ou de bureau ne peut pas enregistrer (le disque ou le stockage du navigateur est plein), elle le dit, et enregistre dès qu’il y a de nouveau de la place ; d’ici là, ce que vous faites n’est gardé que tant que l’app reste ouverte.

## Lent juste après une mise à jour

Après une mise à jour, l’app peut devoir recartographier vos espaces de travail et la Bibliothèque. Elle
attend que l’app soit ouverte depuis quelques secondes et que rien ne bouge,
puis s’exécute comme tâche de fond (**Mise à jour des cartes** dans Tâches), en faisant des pauses entre
les espaces de travail pour que les touchers et le défilement restent fluides. Cela ne se produit qu’une fois par mise à jour.

## « L’état enregistré de l’app n’a pas pu être lu »

Si l’app se ferme de façon inattendue pendant un enregistrement, sa liste enregistrée de salons,
d’entrées de la Bibliothèque et de réglages peut revenir endommagée. L’app charge alors la
dernière copie valide qu’elle garde (un avis l’indique), ou — s’il n’y en a pas — démarre
**sans écraser** l’état endommagé, et le dit. Vos messages,
documents et fichiers sont stockés à part et ne sont pas touchés. Paramètres →
Diagnostics → **État enregistré de l’app** montre sa taille et ce qui s’est passé. Un PDF
dont le texte sortait avec de mauvais caractères (des signes chinois pour un texte
espagnol) est maintenant lu correctement : importez-le de nouveau.
