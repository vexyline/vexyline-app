# Proxys

Einstellungen → **Proxys** leitet die Internetanfragen der App über Relays, die du betreibst, sodass die Dienste, die du nutzt, die Adresse des Relays statt deiner sehen.

## Was ein Proxy hier ist

Ein Proxy in Vexyline ist ein Relay: ein kleiner Webdienst, der jede Anfrage an ihr Ziel weiterleitet und die Antwort zurückgibt. Ein fertiges Relay läuft kostenlos auf Cloudflare Workers (die Datei docs/privacy-relay-worker.js im Quellcode der App, mit den Einrichtungsschritten oben). Gewöhnliche HTTP- oder SOCKS-Proxys kann die App nicht direkt nutzen.

## Proxys hinzufügen

1. Öffne **Einstellungen** → **Proxys**.
2. Tippe auf **Proxy hinzufügen**. Gib einen Namen ein, die https-Adresse des Relays, wie es das Ziel entgegennimmt (**Ziel im Header** für das Cloudflare-Relay) und sein Token.
3. Tippe auf **⚡**, um es zu testen. Es zeigt die Adresse, die das Internet durch das Relay sieht, neben deiner direkten Adresse.
4. Schalte **Datenverkehr über Proxys leiten** ein.

## Der Pool

Füge für mehr Zuverlässigkeit mehrere Proxys hinzu. Sie werden der Reihe nach versucht (verschiebe einen mit dem Pfeil nach oben). Ist ein Proxy ausgefallen, wird er eine Minute lang übersprungen, und der nächste übernimmt die Anfrage. Fehler der Dienste selbst, etwa ein abgelehnter API-Schlüssel, werden wie gewohnt angezeigt und zählen nicht gegen den Proxy.

**Direkt verbinden, wenn alle Proxys ausfallen** ist standardmäßig aus: Sind alle Proxys ausgefallen, werden Anfragen gestoppt, statt deine Adresse preiszugeben. **Lokales Netz nicht über Proxy** lässt Server in deinem WLAN, etwa Ollama, direkt.

## Was über Proxys läuft

Modellanbieter (auch gestreamte Antworten), Websuche, Wikipedia und das Lesen von Webseiten. Nicht abgedeckt: das Herunterladen von Modellen auf das Gerät und Live-Räume, die das eigene Netzwerk des Telefons nutzen.

## Vertrauen

Ein Relay sieht, welche Dienste du nutzt, und kann sehen, was du an sie sendest. Nutze Relays, die du selbst betreibst oder denen du vertraust.
