# Voix et langues

Quand un message est lu à voix haute, l’app détermine elle-même sa langue, phrase par phrase, et lit chaque partie avec une voix de cette langue.

## Pauses et mise en forme

Les retours à la ligne et les paragraphes sont lus comme des pauses : une courte entre les phrases, une plus longue en fin de ligne, plus longue encore entre les paragraphes. Un script écrit avec une ligne par intervenant est donc lu avec une pause entre les intervenants.

Les symboles de mise en forme, les liens et le code sont omis à la lecture. Pour que le texte soit lu exactement tel qu’écrit, activez **Lire le texte exactement tel qu’écrit** dans Paramètres → Modèles sur cet appareil → Voix.

## Une voix sur l’appareil, une langue

Une voix sur l’appareil parle une seule langue : une voix anglaise lit l’anglais, une voix espagnole lit l’espagnol. Choisissez-la dans Paramètres → **Modèles sur cet appareil** → **Voix** (filtrez par langue avec les puces). Une voix utilise le modèle vocal de cette langue, environ 329 Mo, partagé par toutes les voix de la langue.

## Texte en plusieurs langues

Si un message mélange les langues, par exemple une histoire en espagnol avec une citation en anglais, chaque partie va à une voix qui la parle :

- la voix sur l’appareil, pour sa propre langue ;
- un **fournisseur vocal**, pour les autres, si vous en avez configuré un (ci-dessous) ;
- sinon cette partie est sautée, et la barre audio indique quelle langue n’avait pas de voix. L’app ne lit jamais un texte avec une voix d’une autre langue.

Si rien ne peut lire le message, la barre le dit et indique quoi faire.

## Fournisseurs vocaux

Un fournisseur vocal lit de nombreuses langues depuis une seule connexion. Tout service doté d’un point d’accès vocal compatible OpenAI fonctionne : OpenAI, ou un serveur vocal sur votre propre réseau comme Kokoro-FastAPI.

1. Paramètres → **Fournisseurs** → ouvrez un fournisseur, ou **Ajouter un fournisseur** (pour un serveur sur votre réseau : **Personnalisé / auto-hébergé** avec son adresse).
2. Remplissez **Modèle vocal**, par exemple `gpt-4o-mini-tts` pour OpenAI ou `kokoro` pour un serveur Kokoro.
3. Remplissez **Voix** : une voix pour toutes les langues (`alloy`), ou une par langue : `en=af_heart, es=ef_dora, *=af_heart`. `*` sert pour toute autre langue.
4. Enregistrez, puis réglez **Routage** → **Synthèse vocale** sur ce fournisseur.

Avec une liste par langue, seules les langues listées (ou `*`) sont lues par le fournisseur.
