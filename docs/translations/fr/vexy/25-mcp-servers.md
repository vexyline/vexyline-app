# Serveurs MCP

Un **serveur MCP** donne aux assistants des outils d’un autre service — GitHub, une
base de données, un agenda, votre propre serveur — via le Model Context Protocol.
Vexyline communique avec les serveurs en **Streamable HTTP** (une adresse qui se termine
généralement par `/mcp`).

## Ajouter un serveur

Paramètres → **Serveurs MCP** → **Ajouter un serveur MCP** :

- **Nom** — comment vous et les assistants l’appelez (« GitHub »).
- **URL** — l’adresse MCP du serveur, par exemple `https://example.com/mcp`.
- **Jeton** — si le serveur en demande un. Il est gardé dans le trousseau de l’appareil et
  jamais montré aux assistants. **Envoyé comme en-tête** : `Authorization` envoie
  `Bearer <token>` ; certains serveurs veulent un autre en-tête, comme `X-API-Key`.
- **Tester** se connecte et liste les outils du serveur ; ils s’affichent sous le formulaire.

## Quels assistants peuvent l’utiliser

- **Tous les assistants** — tous, toujours.
- **Les assistants que je choisis** — ouvrez l’éditeur d’un assistant → onglet **Modèle** →
  **Serveurs MCP qu’il peut utiliser**, et touchez les serveurs qu’il doit avoir.

**Activé** désactive un serveur pour tout le monde sans le supprimer.

## Approbation

**Demander avant un appel** :

- **Chaque appel** — vous approuvez chaque appel, avec ses arguments.
- **Modifications seulement** (par défaut) — les outils que le serveur marque en *lecture seule* s’exécutent
  aussitôt ; tout le reste attend votre **Approuver**.
- **Jamais** — les appels s’exécutent seuls. Uniquement pour les serveurs en qui vous avez toute confiance.

Un appel refusé n’est jamais envoyé, et l’assistant est prié de ne pas réessayer.

## Comment les assistants l’utilisent (et restent économes)

Un assistant ne voit que les noms des serveurs et les **noms** de leurs outils. Quand il a besoin
d’un outil, il lit d’abord les paramètres de cet outil, puis l’appelle. L’app vérifie
les paramètres requis avant tout envoi, répond de mémoire au même appel en lecture seule
pendant une minute, coupe les résultats très longs (avec une note demandant moins),
et après deux échecs identiques demande à l’assistant de s’arrêter et de changer d’approche.
Les outils des serveurs se chargent pour un message qui mentionne **MCP** ou le nom d’un serveur ;
sinon, l’assistant les charge quand il en a besoin.

Les étapes sous la réponse montrent chaque appel (**Utilisation de GitHub : search_issues**).
