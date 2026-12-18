# Vos machines et workflows

Un assistant avec **Commandes** activé peut lancer des commandes sur vos ordinateurs grâce à un **runner de commandes** — un petit programme que vous démarrez sur chaque machine. Vous approuvez chaque commande (ou tout un workflow d’un coup) avant que quoi que ce soit ne s’exécute.

## Ajouter un autre PC (par exemple un PC sous Arch Linux)

1. Récupérez `vexyline-runner/runner.py` depuis le dépôt vexyline-tools (https://github.com/vexyline/vexyline-tools) sur le PC.
2. Lancez-le **avec l’utilisateur pour lequel il doit agir** — il ne peut faire que ce que cet utilisateur peut faire. Pour un utilisateur à part, par ex. `assistant` :
   `sudo -iu assistant python3 runner.py --token <a long random token>`
   Pour le démarrer avec la session de cet utilisateur, faites-en un service utilisateur (`~/.config/systemd/user/vexy-runner.service`, puis `systemctl --user enable --now vexy-runner`).
3. Dans l’app : Paramètres → Fournisseurs → **Machines** → **Ajouter une machine**. Donnez-lui un nom court (par ex. `arch`), l’adresse du PC — `192.168.1.20`, `192.168.1.20:8765`, `mypc.local` ou un domaine fonctionnent tous — et le jeton. **Tester** se connecte au runner et indique avec quel utilisateur et quel système il tourne, et si la synchronisation des espaces de travail est disponible.
4. Activez **Commandes** pour l’assistant qui doit l’utiliser. Avec plusieurs machines, l’assistant nomme celle qu’il veut (`arch`) ; vous voyez la machine sur chaque carte d’approbation.

Les commandes avec `sudo` ne fonctionnent que sans demande de mot de passe (`sudo -n`), et seulement pour ce que vous avez autorisé à cet utilisateur dans `sudoers` — gardez cette liste courte.

## Workflows

Un workflow est une routine enregistrée : une entrée de la Bibliothèque écrite en Markdown simple, que vous pouvez lire et modifier.

```
# Mettre à jour le PC Arch
Machine: arch
Stop on failure: yes

## 1. Vérifier l’espace libre
    df -h /
## 2. Mettre à jour les paquets
    sudo -n pacman -Syu --noconfirm
```

(la commande de chaque étape va dans un bloc ```sh à part)

Demandez à un assistant de **lancer** un workflow : vous obtenez une seule carte listant chaque commande ; après votre approbation, les étapes s’exécutent dans l’ordre, en s’arrêtant à la première qui échoue, et l’assistant vous dit ce que chacune a fait. Demandez-lui d’**enregistrer** une routine qu’il vient de mettre au point (« enregistre ces étapes comme workflow ») et il en crée un à partir des commandes qui ont réussi.


## Espaces de travail : le code sur votre téléphone, l’exécution sur votre machine

Importez un projet sous forme de **.zip** dans une conversation : il devient un **espace de travail** dans la Bibliothèque, et son code est cartographié (fichiers, fonctions, comment elles s’appellent). Les modifications de code se font **dans l’espace de travail sur votre téléphone**, qui en garde l’historique.

Ouvrez l’entrée de l’espace de travail pour :
- **Synchroniser avec <machine>** (le bouton portant le nom de la machine) — dans les deux sens : les fichiers créés ou modifiés **sur la machine** depuis la dernière synchronisation reviennent d’abord sur le téléphone (enregistrés dans l’Historique, donc annulables ; les sorties de compilation, dépendances et `.git` restent là-bas), puis les modifications du téléphone partent (seuls les fichiers que le téléphone y a placés peuvent y être supprimés). Un fichier modifié des deux côtés garde la version du téléphone, et celle de la machine est enregistrée à côté sous `<file>.machine`. Les assistants qui travaillent sur la machine synchronisent en retour de la même façon, leur travail apparaît donc dans l’espace de travail du téléphone.
- **README** — un espace de travail avec un `README.md` l’affiche en haut, mis en forme.
- **Fichiers** et **Historique** sont des en-têtes que vous touchez pour les replier : Fichiers est ouvert au départ, Historique fermé (il est lu quand vous l’ouvrez). Un fichier `.md` s’ouvre **Mis en forme**, avec **Texte** pour sa source.
- **Point de contrôle** — marquez ce moment ; vous (ou un assistant, après vous l’avoir demandé) pourrez y revenir.
- **Historique** — chaque lot de modifications de code (par réponse, par étape de workflow, par récupération), avec un bouton pour l’annuler. Annuler n’écrase jamais un fichier source modifié depuis ; annuler une annulation rétablit les modifications.

## Une tâche de code sur votre machine (sans le téléphone)

Une longue tâche de code peut tourner seule sur un ordinateur, avec le même moteur que l’app : sur cette machine, depuis le dossier du code source de Vexyline, lancez

`node server/agent-worker/run.mjs --dir path/to/project --task "what to do" --provider openai --model gpt-4.1 --key-env OPENAI_API_KEY`

(`--allow-shell` lui permet de lancer vos tests et votre build ; `--continue` reprend une tâche à partir de son plan enregistré ; les clés sont lues depuis la variable d’environnement que vous indiquez, jamais tapées en ligne de commande).

## Un workflow par routine

Pour modifier un workflow, un assistant le modifie sur place (ses étapes, une étape, son titre, son déclencheur ou ses entrées) — il n’en crée pas un second du même nom. Une routine que vous avez approuvée doit être réapprouvée après une modification.

## Exécuter sans machine

Les étapes écrites en `js` ou `python` s’exécutent **dans l’app** (un bac à sable), même hors ligne pour JavaScript. Python se télécharge une fois, la première fois. Cela nécessite la version de l’app qui inclut le bac à sable (`react-native-webview`).

## Les étapes de workflow, en détail

Sous chaque titre `## step`, vous pouvez ajouter :
- `> target: arch` ou `> target: sandbox` — où elle s’exécute (par défaut : sh → la machine, js/python → l’app)
- `> on failure: continue` ou `> on failure: retry 2`
- `> timeout: 300` (secondes)
- `> action: sync push` ou `> action: sync pull src/main.py` — au lieu de code
- `{{prev.stdout}}` dans une commande — la sortie de l’étape précédente
- `> capability: image-generation` avec les entrées dans un bloc ```json — l’étape
  fait ce qu’un assistant peut faire, dans l’app (par exemple créer une image
  à partir de références). Sa sortie est l’enregistrement complet : identifiant de requête, modèle,
  références utilisées, identifiant et dossier de la nouvelle image. Une image créée ainsi est
  une **candidate** : vous seul pouvez l’approuver.

Et en haut : `Workspace: my-app` et `Trigger: every 6h` / `daily 09:00` / `after sync`.

## Routines — des workflows qui tournent tout seuls

Ouvrez un workflow avec un déclencheur et activez **S’exécuter tout seul**. Cela approuve **ces étapes exactes** : si le workflow change de quelque façon que ce soit, il cesse de tourner seul jusqu’à ce que vous le réapprouviez. Les assistants peuvent écrire des workflows et demander à les lancer, mais vous seul pouvez en faire tourner un tout seul. Les routines tournent pendant que l’app est ouverte. Pour quelque chose qu’un assistant doit vérifier de lui-même même téléphone éteint, utilisez un **objectif** (Menu du salon → Objectifs).


## Scripts et workflows sans machine

N’importe quel assistant peut écrire des scripts et des workflows qui s’exécutent **dans l’app** — pas besoin d’activer Commandes. Demandez par exemple : *« crée un espace de travail avec un script qui produit une valeur et un autre qui l’utilise, puis un workflow qui lance les deux »*. Il crée les fichiers (python peut `import` l’autre fichier ; JavaScript peut le `require()`), et la deuxième étape reçoit la sortie de la première. Seules les étapes qui tournent sur une **machine** nécessitent d’activer Commandes pour cet assistant.
