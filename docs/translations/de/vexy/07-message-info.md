# Nachrichteninfo: wie eine Antwort entstand

Jede Assistentenantwort bewahrt eine Aufzeichnung darüber, wie sie entstand. Drücke lange auf die Antwort und tippe auf **Nachrichteninfo**.

## Was sie zeigt

- **Beantwortet von** — die Verbindung, die geantwortet hat: **Auf diesem Gerät** oder der Name eines Anbieters, den du hinzugefügt hast.
- **Modell** — die genaue Modell-ID.
- **Dauer** — wie lange die Antwort gedauert hat.
- **Tokens** — wie viel Text hinein- und herausging. Als **geschätzt** markiert, wenn die Engine keine genauen Zahlen liefert (Modelle auf dem Gerät).
- **Wie viel er sich merkt** — die für diese Runde genutzte Gedächtniseinstellung.
- **Anweisungen** — die vollständigen Anweisungen, die der Assistent bekam, genau so, wie sie gesendet wurden.
- **Kontextbudget** — wie der Leseraum des Modells genutzt wurde: Anweisungen, der Raum, nachgeschlagene Passagen, Zusammenfassungen.
- **Gesehener Raum** — welche früheren Nachrichten enthalten waren und welche **zusammengefasst** wurden.
- **Was er nachgeschlagen hat** — Passagen aus dem Handbuch, der Bibliothek oder angehängten Dokumenten, die der Assistent bekam.
- **Genutzte Notizen über dich** — die Notizen, die enthalten waren.

## Zur Nachricht gehen

Öffnest du die **Nachrichteninfo** außerhalb des Raums, etwa über das ⓘ einer Notiz, bringt dich **Zur Nachricht** in den Raum und hebt diese Antwort hervor.

## Übersetzung

Wurde eine Nachricht übersetzt, sagt die Nachrichteninfo für jede Sprache, was sie übersetzt hat: dein Anbieter, ML Kit auf diesem Telefon, das Modell auf dem Gerät oder der eingebaute Sprachführer — und ob sie aus einer früheren Übersetzung wiederverwendet wurde.

## Zeitleiste: wohin die Zeit ging

**Zeitleiste** (tippen zum Öffnen) zeigt einen Balken, wohin die Zeit einer Antwort ging — dieses Telefon, das Nachdenken des Anbieters, das Schreiben und Werkzeuge dazwischen:

- **Vorbereitung (dieses Telefon)** — Verlauf, Notizen, Fakten und alles Nachgeschlagene sammeln; einschließlich wie lange auf Hintergrundarbeit (etwa Kartieren oder Indizieren) gewartet wurde und welche Arbeit das war.
- **Für jeden Aufruf des Modells**: Zeit bis zur Reaktion, Zeit bis zu den ersten Worten und wie lange die Antwort gestreamt wurde, mit der Anzahl der Stücke.

Darunter sagt ein kurzes Fazit, was auffiel, zum Beispiel, dass der Anbieter lange zum Starten brauchte oder dass eine Antwort auf einmal kam, weil das Streaming unterwegs gepuffert wurde. Auf dem Telefon haben deine Antworten Vorrang vor Hintergrundarbeit.

## Wie es dazu kam

**Wie es dazu kam** listet jeden Schritt der Reihe nach auf, auch die vor dem Beginn der Antwort: Nachschlagen auf dem Telefon, Zusammenfassen älterer Nachrichten, Ansehen eines Fotos, jede Suche oder jeder gelesene Artikel und das Schreiben der Antwort.

Die erste Zeile summiert die Runde: wie viele Schritte, wie viele einzelne Modellaufrufe, Tokens hinein und heraus über alle hinweg und die Gesamtzeit. Bei Kartenwerkzeugen zeigt jeder Schritt auch die Spur: die besuchten Knoten und die verfolgten Beziehungen. Jeder Schritt zeigt dann, welches Modell ihn ausgeführt hat, was gesendet wurde (bei einem Foto: nur das Bild und deine Anfrage, nicht der Raum), wie viel zurückkam, wie lange es dauerte und ob das Ergebnis aus dem Cache kam.

## Warnungen bei Antworten

Ein Warndreieck neben dem Namen des Assistenten bedeutet, dass die Antwort funktioniert hat, aber mit einem Vorbehalt, der unter der Antwort steht: Ein anderes Modell hat geantwortet, weil das erste ausfiel, eine Suche schlug fehl, oder das Modell konnte nicht suchen, als du es darum gebeten hast. Eine rote Markierung bedeutet, dass die Antwort fehlgeschlagen ist. Die **Nachrichteninfo** hat die Details.

## Mehr als ein Modell

Haben mehrere Modelle an einer Antwort gearbeitet, listet **Modelle in dieser Antwort** sie der Reihe nach auf. Zum Beispiel: das Modell, das ein Foto angesehen hat, ein leichtes Modell, das begann und dann an ein stärkeres übergab, ein Modell, das ausfiel, und das, das die Antwort schrieb. **Gewählt für** zeigt, wenn ein Modell gewählt wurde, weil die Aufgabe leicht oder schwer war.

## Wenn ein Anbieter ausfiel

Ist der gewählte Anbieter ausgefallen und hat eine andere Verbindung geantwortet, sagt die **Nachrichteninfo**, welcher Anbieter ausfiel und warum. Konnte nichts antworten, sagt die Antwort das, und die **Nachrichteninfo** zeigt den Fehler.

## Lange Räume

Um jede Anfrage klein zu halten, sieht der Assistent lange ältere Nachrichten auf ihren Anfang gekürzt, mit einem Hinweis, wie der Rest zu lesen ist. Braucht er eine vollständig, liest er sie erneut (du siehst vielleicht „Frühere Nachricht wird erneut gelesen“). Lange Webseiten und Artikel werden ebenfalls in Teilen gelesen, und bereits genutzte Rechercheergebnisse werden gekürzt. Sagt ein Anbieter, eine Anfrage sei zu groß, kürzt die App die Recherche und versucht es noch einmal.

## Gelöschte Quellen

Die Nachrichteninfo verweist auf Nachrichten, Passagen und Notizen; sie bewahrt keine Kopien auf. Löschst du eine, zeigt die Aufzeichnung sie als gelöscht, statt eine private Kopie zu behalten.

## Gestoppte Antworten

Eine Antwort, die du stoppst, behält ihre Aufzeichnung: jeden Schritt, den sie gemacht hat, Tokens, die Zeitleiste
und — falls ein Schritt lief — welcher abgebrochen wurde. Die Aufgabe des Assistenten
merkt sich diesen Schritt, sodass er nach **Weiter** prüft, was dieser Schritt getan hat, bevor er
ihn wiederholt.
