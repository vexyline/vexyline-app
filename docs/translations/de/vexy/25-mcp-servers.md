# MCP-Server

Ein **MCP-Server** gibt Assistenten Werkzeuge eines anderen Dienstes — GitHub, eine
Datenbank, einen Kalender, deinen eigenen Server — über das Model Context Protocol.
Vexyline spricht mit Servern über **Streamable HTTP** (eine Adresse, die meist
auf `/mcp` endet).

## Einen Server hinzufügen

Einstellungen → **MCP-Server** → **MCP-Server hinzufügen**:

- **Name** — wie du und die Assistenten ihn nennen („GitHub“).
- **URL** — die MCP-Adresse des Servers, zum Beispiel `https://example.com/mcp`.
- **Token** — falls der Server eines braucht. Es liegt im Schlüsselbund des Geräts und wird
  Assistenten nie gezeigt. **Als Header gesendet**: `Authorization` sendet
  `Bearer <token>`; manche Server wollen einen anderen Header, etwa `X-API-Key`.
- **Testen** verbindet sich und listet die Werkzeuge des Servers; sie erscheinen unter dem Formular.

## Welche Assistenten ihn nutzen können

- **Jeder Assistent** — alle, immer.
- **Assistenten, die ich auswähle** — öffne den Editor eines Assistenten → Tab **Modell** →
  **MCP-Server, die er nutzen darf**, und tippe auf die Server, die er haben soll.

**An** schaltet einen Server für alle aus, ohne ihn zu löschen.

## Genehmigung

**Vor einem Aufruf fragen**:

- **Jeder Aufruf** — du genehmigst jeden Aufruf samt Argumenten.
- **Nur Änderungen** (Standard) — Werkzeuge, die der Server als *schreibgeschützt* markiert, laufen
  sofort; alles andere wartet auf dein **Genehmigen**.
- **Nie** — Aufrufe laufen von selbst. Nur für Server, denen du voll vertraust.

Ein abgelehnter Aufruf wird nie gesendet, und der Assistent erfährt, dass er es nicht erneut versuchen soll.

## Wie Assistenten ihn nutzen (und es günstig halten)

Ein Assistent sieht nur die Servernamen und die **Namen** ihrer Werkzeuge. Braucht er
ein Werkzeug, liest er zuerst die Parameter genau dieses Werkzeugs und ruft es dann auf. Die App prüft
die Pflichtparameter, bevor etwas gesendet wird, beantwortet denselben schreibgeschützten Aufruf
eine Minute lang aus dem Speicher, kürzt sehr lange Ergebnisse (mit einem Hinweis, weniger anzufordern)
und sagt dem Assistenten nach zwei identischen Fehlschlägen, dass er aufhören und umsteuern soll.
Werkzeuge von Servern werden für eine Nachricht geladen, die **MCP** oder den Namen eines Servers erwähnt;
sonst lädt der Assistent sie, wenn er sie braucht.

Die Schritte unter der Antwort zeigen jeden Aufruf (**GitHub wird verwendet: search_issues**).
