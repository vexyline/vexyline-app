# Stimmen und Sprachen

Wenn eine Nachricht vorgelesen wird, ermittelt die App ihre Sprache selbst, Satz für Satz, und liest jeden Teil mit einer Stimme für diese Sprache.

## Pausen und Formatierung

Zeilenumbrüche und Absätze werden als Pausen gelesen: eine kurze zwischen Sätzen, eine längere am Zeilenende, eine noch längere zwischen Absätzen. Ein Skript mit einer Zeile pro Sprecher wird also mit einer Pause zwischen den Sprechern gelesen.

Formatierungszeichen, Links und Code werden beim Vorlesen ausgelassen. Soll Text genau so gelesen werden, wie er geschrieben ist, schalte **Text genau so vorlesen, wie er geschrieben ist** unter Einstellungen → Modelle auf diesem Gerät → Stimmen ein.

## Eine Stimme auf dem Gerät, eine Sprache

Eine Stimme auf dem Gerät spricht eine Sprache: Eine englische Stimme liest Englisch, eine spanische liest Spanisch. Wähle sie unter Einstellungen → **Modelle auf diesem Gerät** → **Stimmen** (filtere mit den Chips nach Sprache). Eine Stimme nutzt das Sprachmodell dieser Sprache, etwa 329 MB, das sich alle Stimmen der Sprache teilen.

## Text in mehreren Sprachen

Mischt eine Nachricht Sprachen, etwa eine spanische Geschichte mit einem englischen Zitat, geht jeder Teil an eine Stimme, die ihn spricht:

- die Stimme auf dem Gerät für ihre eigene Sprache;
- ein **Sprachanbieter** für die anderen, wenn du einen eingerichtet hast (unten);
- andernfalls wird dieser Teil übersprungen, und die Audioleiste sagt, für welche Sprache es keine Stimme gab. Die App liest Text nie mit einer Stimme einer anderen Sprache.

Kann gar nichts die Nachricht lesen, sagt die Leiste das und was zu tun ist.

## Sprachanbieter

Ein Sprachanbieter liest viele Sprachen über eine einzige Verbindung. Jeder Dienst mit einem OpenAI-kompatiblen Sprachendpunkt funktioniert: OpenAI oder ein Sprachserver in deinem eigenen Netz wie Kokoro-FastAPI.

1. Einstellungen → **Anbieter** → öffne einen Anbieter oder **Anbieter hinzufügen** (für einen Server in deinem Netz: **Benutzerdefiniert / selbst gehostet** mit seiner Adresse).
2. Fülle **Sprachmodell** aus, zum Beispiel `gpt-4o-mini-tts` für OpenAI oder `kokoro` für einen Kokoro-Server.
3. Fülle **Stimmen** aus: eine Stimme für alle Sprachen (`alloy`) oder eine pro Sprache: `en=af_heart, es=ef_dora, *=af_heart`. `*` gilt für jede andere Sprache.
4. Speichere und stelle dann **Routing** → **Text zu Sprache** auf diesen Anbieter.

Mit einer Liste pro Sprache liest der Anbieter nur die aufgeführten Sprachen (oder `*`).
