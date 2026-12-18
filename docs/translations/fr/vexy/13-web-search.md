# Recherche web et enquêtes

Les assistants peuvent chercher sur le web, lire des pages et répondre en citant leurs sources.

## Quand un assistant cherche

L’assistant décide lui-même. Il cherche quand une question demande des faits récents ou précis dont il n’est pas sûr : actualités, prix, dates, personnes, produits, lieux. Il ne cherche pas pour une conversation légère ni pour ce qu’il connaît bien.

Pour une question plus vaste, il enquête par étapes : il cherche, lit les pages les plus utiles, puis cherche de nouveau avec de meilleurs mots jusqu’à en savoir assez. Pendant qu’il travaille, la réponse montre ce qu’il fait, par exemple « Recherche en cours : … » ou « Lecture de example.com ».

## Sources

Les réponses citent leurs sources avec des numéros comme [1] ou [2], et se terminent par une liste de sources. Pour voir toutes les pages utilisées par l’assistant, appuyez longuement sur la réponse et touchez **Infos du message** → **Sources web**. Touchez une source pour l’ouvrir.

## Wikipédia ou tout le web

**Wikipédia** est toujours disponible, sans configuration ni clé. L’assistant l’utilise pour les sujets encyclopédiques comme les lieux, l’histoire, la science et les personnes, et chaque fois que vous lui demandez de chercher sur Wikipédia. Il peut lire un article entier, ainsi que d’autres éditions linguistiques (« cherche sur Wikipédia en espagnol … »).

La **recherche web** couvre tout internet : actualités, prix, produits et tout ce qui est récent. Elle nécessite un moteur de recherche : Paramètres → **Fournisseurs** → **Ajouter un fournisseur** → **Brave Search**, **Tavily** ou **SearXNG**. Réglez ensuite **Routage** → **Recherche web** sur celui-ci. Connecté à **Vexyline Cloud** ? La recherche web est alors déjà là : l’app ajoute d’elle-même **la recherche Vexyline Cloud** (Paramètres → Fournisseurs) et l’utilise sauf si vous avez choisi un autre moteur. Aucune clé n’est nécessaire, et les recherches comptent dans votre forfait (le double de ses requêtes quotidiennes). Sans compte aussi : avec « Essayer sans compte » et une connexion, l’app l’ajoute d’elle-même. Sans moteur, l’assistant dit que la recherche web n’est pas configurée au lieu de faire semblant. Si le moteur échoue, la réponse affiche un avertissement.

## Désactiver les recherches pour un assistant

Ouvrez les paramètres de l’assistant et désactivez la puce **Web** sous **Répond avec**.

## Ce que la recherche exige

Le modèle de l’assistant doit prendre en charge les outils : c’est le cas d’Anthropic, OpenAI, Gemini et Groq. Les modèles sur l’appareil ne cherchent pas. Quand vous demandez à un assistant de chercher et que son modèle ne le peut pas, la réponse affiche un avertissement le signalant. Certains modèles auto-hébergés ne prennent pas non plus en charge les outils ; l’assistant répond alors sans chercher.

## SearXNG

Quand vous ajoutez **SearXNG**, l’éditeur propose quelques instances publiques à essayer. Touchez **Lancer une recherche de test** pour voir si l’une fonctionne. La plupart des instances publiques désactivent la sortie JSON, l’app lit donc leur page de résultats ordinaire ; certaines bloquent complètement les apps (elles répondent 403), et le test le signale alors. Votre propre instance est l’option fiable ; la liste publique est sur searx.space.

## DuckDuckGo et Bing sans clé

**DuckDuckGo** et **Bing** peuvent être ajoutés comme moteurs de recherche sans clé : l’app lit leurs pages de résultats simples. DuckDuckGo donne généralement les résultats les plus pertinents de cette façon. Une requête courte (un ou deux mots, comme un nom) est cherchée exactement telle qu’écrite, pour qu’un moteur ne la « corrige » pas en autre chose, et les résultats qui mentionnent ce que vous avez demandé passent en premier. Les deux peuvent ralentir après de nombreuses recherches d’affilée ; ajoutez un autre moteur en secours. La page de résultats de Google nécessite JavaScript, elle n’est donc pas proposée.

## Pages qui nécessitent JavaScript

L’app lit les pages sans exécuter JavaScript, si bien qu’une page qui se construit dans le navigateur ne renvoie presque rien. Pour certains sites, il existe une version simple qui fonctionne : **Reddit** (n’importe quel message ou liste), **Wikipédia** et les fichiers **GitHub** sont lus via leurs propres données. Pour le reste, l’assistant est informé que la page nécessite JavaScript et cherche le contenu autrement au lieu de prétendre l’avoir lu.

## Lire des pages dans l'app web et l'app de bureau

Un navigateur ne peut lire un autre site que si ce site l'autorise, et presque aucun ne le fait. Dans l'app web et l'app de bureau, les pages sont donc lues via **Vexyline Cloud** (connecté, ou avec « Essayer sans compte ») : le Cloud récupère la page depuis une adresse publique et la transmet. Sans le Cloud, la lecture d'une page y échoue avec un message qui en donne la raison ; l'app du téléphone lit les pages directement.

## Des recherches qui ne se perdent pas

Tout ce qu’un assistant lit ou trouve pendant ses recherches est enregistré aussitôt dans le salon — pages, articles, recherches et découvertes qu’il note. Si une réponse est arrêtée, la suivante (avec n’importe quel assistant) repart de ce matériel : elle voit la liste et n’ouvre le texte complet d’un élément que si elle en a besoin, sans le récupérer de nouveau. Infos du salon → **Rassemblé ici** le montre. Les découvertes durent 30 jours, les pages une semaine, les recherches un jour ; ce qui est réutilisé dure plus longtemps.

## Recherches dans les salons de serveur

Dans les salons d’un serveur, où les assistants répondent sur l’hôte, les recherches sont conservées de la même façon : ce qu’une réponse a cherché, les pages lues, les découvertes notées et les entrées de la Bibliothèque ouvertes (celles-ci par référence seulement — leur texte reste dans la Bibliothèque) sont mémorisés pour la réponse suivante, quel que soit l’assistant qui répond. **Infos du salon → Rassemblé ici** les liste avec ce que ce téléphone a rassemblé ; **Effacer** retire les deux. Sur un hôte, les assistants ne lisent que des pages web publiques — jamais des adresses à l’intérieur du réseau de l’hôte.

## Étapes de recherche dans Tâches

Chaque recherche et chaque page lue est conservée comme étape de la tâche de la réponse. Ouvrez **Bibliothèque** → **Toutes les tâches** et touchez la réponse pour voir ce qu’elle a cherché et lu.
