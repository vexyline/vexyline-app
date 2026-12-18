# Modèles sur cet appareil

Les modèles sur l’appareil tournent sur votre téléphone, fonctionnent hors ligne et ne coûtent rien par message. Ils sont plus petits que les modèles cloud, les réponses sont donc plus simples.

## Trouver et changer de modèle

1. Ouvrez **Paramètres** → **Modèles sur cet appareil**.
2. Choisissez un type : **Modèles d’assistant** (réponses, reformulation, intention, traduction sur l’appareil), **Reconnaissance vocale** ou **Voix**. Chaque ligne montre le modèle utilisé et combien il y en a sur le téléphone.
3. Sur la page du type, tapez dans **Rechercher des modèles** pour en trouver un. Pour les voix, les puces de langue filtrent par langue.
4. Touchez un modèle pour le télécharger. Touchez **Changer** sur un modèle téléchargé pour l’utiliser.

Changer ne recharge que ce type de modèle : changer de voix ne recharge pas le modèle d’assistant, et vous restez sur la page. L’app ne demande d’abord que si une réponse est en cours d’écriture avec le modèle d’assistant actuel, car changer l’arrête.

Le modèle **utilisé** ne peut pas être supprimé ; passez d’abord à un autre, puis **Supprimer**. Un modèle que le téléphone a chargé reste marqué comme téléchargé, même après en avoir changé.

Les téléchargements peuvent faire plusieurs centaines de mégaoctets. Utilisez le Wi-Fi.

## Nécessite une version de développement

Les modèles sur l’appareil nécessitent la version complète de l’app. Dans Expo Go (un aperçu de développement), ils affichent **Nécessite une version de développement** ; utilisez-y plutôt un fournisseur cloud.

## Quand l’appareil répond

Les assistants répondent sur l’appareil quand **Répond avec** inclut **Sur cet appareil**, quand rien d’autre n’est choisi et qu’aucun fournisseur n’est défini pour **Réponses des assistants**, ou quand le fournisseur cloud choisi échoue et qu’un modèle sur l’appareil est le suivant.

La version web n’a pas de modèles sur l’appareil : un navigateur ne peut pas les faire tourner.


## Recherche sémantique sur ce téléphone

Paramètres → **Modèles** → **Recherche sémantique** permet aux assistants de trouver des passages dans votre Bibliothèque et vos documents selon leur *sens*, pas seulement par mots correspondants. Choisissez un modèle (MiniLM est petit et rapide ; MPNet est plus précis et plus gros) ; il se télécharge une fois, tourne sur votre téléphone, et vos documents sont indexés en arrière-plan dès qu’il est prêt. D’ici là, la recherche fonctionne par mots comme avant. Ces modèles sont les meilleurs pour l’anglais.

## N’importe quel modèle GGUF (llama.cpp)

Paramètres → **Modèles sur cet appareil** → **Modèles GGUF** (dans l’app pour ordinateur, **Modèles sur cet appareil** les ouvre
directement) fait tourner n’importe quel modèle GGUF avec llama.cpp — Qwen, Gemma, Llama, Phi, Mistral, les petits
modèles DeepSeek-R1 et des milliers d’autres de Hugging Face :

**Commencer ici** est le plus rapide : une touche choisit la taille de Qwen3 que cet appareil fait bien tourner (de 0.6B à 8B, selon sa mémoire — un modèle ouvert, Apache-2.0, qui utilise des outils et parle de nombreuses langues), télécharge le fichier qui tient et le met en service. Ou choisissez-en un autre :

1. Cherchez sur **Hugging Face** (les plus téléchargés en premier) et ouvrez un dépôt : chaque fichier indique sa
   quantification (Q4_K_M, Q8_0…), sa taille et s’il **tient** dans la mémoire de cet appareil ; **Le meilleur ici**
   marque celui à prendre. La licence du dépôt est affichée — certains modèles sont réservés à un usage non commercial.
2. Touchez un fichier pour le télécharger. Les gros fichiers prennent du temps ; un téléchargement interrompu reprend. Dans l’app pour
   ordinateur, chaque fichier est vérifié par rapport au SHA-256 que Hugging Face indique pour lui.
3. Touchez le modèle sous **Sur cet appareil** : il est **Utilisé** — la connexion « Sur cet appareil » répond
   avec lui, partout où le modèle propre à l’appareil sert (secours, salons chiffrés, assistants réglés sur un
   modèle de l’appareil). Il se charge au premier message et reste chargé ; touchez-le de nouveau pour ne plus l’utiliser.

**Ajouter un fichier .gguf** utilise un fichier que vous avez déjà (l’app pour ordinateur l’utilise là où il est ; un téléphone le copie).
Les modèles qui exigent un compte Hugging Face et l’acceptation de conditions le signalent : téléchargez-les sur Hugging Face et
ajoutez le fichier.

Sur un téléphone, llama.cpp utilise le GPU quand il le peut (iPhone ; GPU Adreno sur Android), sinon le CPU. Un téléphone
avec 8 Go de mémoire fait bien tourner des modèles jusqu’à environ 3–4 Go ; la ligne de taille indique ce qui convient au vôtre.

**Le GPU par défaut.** Dans l’app pour ordinateur, llama.cpp place sur la carte graphique autant du modèle que
sa mémoire peut en contenir — Vulkan sous Windows et Linux (NVIDIA, AMD, Intel), Metal sur Mac — et le reste sur le
CPU. La page GGUF affiche **Tourne sur** : le GPU qu’il voit et, une fois un modèle chargé, **Sur le GPU** avec
la carte et le nombre de couches qu’elle porte. Si le GPU ne peut pas démarrer (un pilote ancien ou défectueux), le CPU
répond à sa place et la page dit pourquoi. **Carte graphique (GPU)** → **Désactivé — CPU uniquement** ne l’utilise jamais.
Sous Linux, le GPU a besoin de son pilote Vulkan (celui de Mesa ou de NVIDIA).


**llama.cpp lui-même** est fourni avec l'app de bureau. S'il manque — dans une version que vous avez compilée, par exemple —, l'app récupère la version officielle de llama.cpp pour cet ordinateur (Vulkan sous Windows et Linux, Metal sur Apple silicon) depuis ses versions sur GitHub au premier démarrage d'un modèle, ou avec **Récupérer llama.cpp pour cet ordinateur** sur la page GGUF, qui affiche le téléchargement. Mac Intel : `brew install llama.cpp`, et l'app l'utilise.

**Modèles de chat uniquement.** La recherche GGUF de Hugging Face liste aussi des modèles vocaux (Whisper, Qwen3-ASR…), d’images et d’embeddings ; le serveur de llama.cpp ne peut pas répondre avec. L’app les signale (**Modèle vocal — pas pour discuter**) et demande avant d’en télécharger un ; l’app de bureau lit aussi le type dans le fichier lui-même, donc un modèle déjà téléchargé n’est jamais lancé comme modèle de chat — le modèle utilisé avant répond de nouveau. Pour la voix, l’app a sa propre reconnaissance vocale.