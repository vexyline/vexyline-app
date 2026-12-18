# Lancer des commandes sur votre ordinateur

Les assistants peuvent lancer des commandes sur un de vos ordinateurs — pour vérifier un projet, lancer des tests ou un script — grâce à un petit programme appelé le **runner de commandes**. Vous approuvez chaque commande avant qu’elle ne s’exécute.

## Installer le runner

1. Sur l’ordinateur, créez-lui un utilisateur à part (recommandé), pour que les assistants n’accèdent qu’à ce que cet utilisateur peut atteindre.
2. Récupérez le runner depuis le dépôt **vexyline-tools** — `git clone https://github.com/vexyline/vexyline-tools` (ou téléchargez `vexyline-runner/runner.py` depuis https://github.com/vexyline/vexyline-tools) — et lancez-le avec cet utilisateur :
   `python3 runner.py --token <a long random secret> --cwd <folder> --port 8765`
   Il refuse de démarrer sans jeton. Ajoutez `--readonly` pour n’autoriser que les commandes en lecture seule, ou `--allow <file>` avec des motifs de commandes autorisées. Le terminal affiche chaque commande et sa sortie pendant l’exécution (secrets masqués) ; ajoutez `--quiet` pour n’afficher que les commandes.
3. Dans l’app : Paramètres → **Fournisseurs** → **Ajouter un fournisseur** → **Runner de commandes**. Saisissez `http://<the computer's address on your Wi-Fi>:8765` et le jeton comme clé, puis touchez **Vérifier la connexion** : il affiche l’utilisateur et l’ordinateur.

## Laisser un assistant l’utiliser

Ouvrez les paramètres de l’assistant et activez la puce **Commandes** sous Répond avec. Elle est désactivée par défaut.

## Approuver les commandes

Quand l’assistant veut lancer quelque chose, une carte apparaît dans le salon avec l’ordinateur, le dossier et la commande exacte. Rien ne s’exécute tant que vous ne touchez pas **Approuver et lancer**. **Refuser** signifie qu’elle n’atteint jamais l’ordinateur ; une carte restée sans réponse expire après quelques minutes et est traitée comme refusée. Le résultat — code de sortie et sortie — revient à l’assistant et apparaît dans ses étapes.

## Sécurité

Le runner fonctionne sur votre réseau local en HTTP simple, protégé par le jeton. Il s’exécute avec l’utilisateur qui l’a lancé : ne donnez à cet utilisateur que ce qu’il doit toucher. Chaque commande est journalisée sur l’ordinateur.

## À quelle fréquence il demande

Dans l’éditeur de l’assistant, avec **Commandes** activé, choisissez **Demander avant de lancer une commande** :

- **Chaque commande** (par défaut) — chacune attend l’approbation.
- **Seulement les risquées** — les commandes en lecture seule (`ls`, `git status`, `cat`, tests) s’exécutent
  aussitôt ; tout ce qui supprime, déplace, installe, pousse, écrit des fichiers, change
  des permissions ou envoie des données vous attend.
- **Jamais** — l’assistant lance commandes et scripts de lui-même.

Dans tous les modes, les commandes qui pourraient effacer un disque ou votre dossier personnel, formater un
lecteur, éteindre la machine ou envoyer un téléchargement directement dans un shell **demandent toujours**.
Chaque résultat indique s’il a été approuvé ou exécuté sans demander. Arrêter la
réponse retire immédiatement une approbation en attente.
