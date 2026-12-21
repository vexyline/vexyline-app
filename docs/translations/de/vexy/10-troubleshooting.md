# Fehlerbehebung

## Ein Assistent sagt „Antwort konnte nicht erzeugt werden“

Drücke lange auf die Antwort und tippe auf **Nachrichteninfo**, um den Fehler zu sehen. Häufige Ursachen:

- **Schlüssel abgelehnt (401 oder 403).** Der API-Schlüssel ist falsch, abgelaufen oder hat keinen Zugriff. Öffne Einstellungen → Anbieter, tippe auf den Anbieter, füge den Schlüssel erneut ein und tippe auf **Testnachricht senden**.
- **Modell nicht gefunden (404).** Die **Modell-ID** ist falsch geschrieben oder für dein Konto nicht verfügbar. Tippe in den Anbieterdetails auf **Modelle abrufen** und wähle eines aus der Liste.
- **Limit erreicht oder Guthaben aufgebraucht (429).** Der Anbieter hat wegen Limits oder Abrechnung abgelehnt. Prüfe dein Konto auf der Website des Anbieters oder warte und versuche es erneut.
- **Server nicht erreichbar.** Kein Internet, oder bei einem selbst gehosteten Server erreicht das Telefon die **Basis-URL** nicht. Prüfe, ob Telefon und Computer im selben Netz sind und die Adresse den Port enthält.
- **Kein Modell auf dem Gerät.** Nichts anderes hat geantwortet, und auf dem Telefon ist kein Modell geladen. Lade eines unter Einstellungen → **Modelle auf diesem Gerät** herunter oder füge einen Cloud-Anbieter hinzu.

## Der Test funktioniert, aber Räume nutzen das Gerät

Prüfe **Antwortet mit** beim Assistenten. **Wie die App** folgt **Assistentenantworten** unter Einstellungen → Anbieter → **Routing**; diese Zeile muss auf deinen Anbieter zeigen.

## Vexy weiß etwas über die App nicht

Vexy antwortet aus diesem Handbuch. Ist eine Frage nicht abgedeckt, sollte Vexy das sagen, statt zu raten. **Nachrichteninfo** → **Was er nachgeschlagen hat** zeigt, welche Teile des Handbuchs Vexy bekommen hat.

## Ein Dokument wurde angehängt, aber der Assistent nutzt es nicht

Öffne das Dokument in der **Bibliothek**. Steht dort, dass das PDF OCR braucht, ist es ein Scan ohne lesbaren Text und wurde nicht indiziert. Passwortgeschützte PDFs und alte Word-Dateien (.doc) werden abgelehnt; die Aufgabe unter **Alle Aufgaben** sagt, warum. Dokumente werden nur in dem Raum durchsucht, an den sie angehängt wurden, und nicht, wenn **Wie viel er sich merkt** auf **Kein Gedächtnis** steht.

## Es erscheinen keine Notizen

Für Notizen braucht der Assistent Kategorien unter **Merkt sich über dich**. Notizen schreibt das Modell nach jeder Antwort. Kann nichts sie schreiben (kein Modell auf dem Telefon und kein Anbieter), erscheinen keine.

## Die App wirkt irgendwo langsam

Notiere den Bildschirm und was du kurz davor getan hast, und ob es nach dem Schließen und erneuten Öffnen der App immer noch langsam ist. Langsamkeit, die erst nach einer langen Sitzung auftritt und nach einem Neustart verschwindet, deutet darauf hin, dass sich etwas ansammelt. Entwickler messen sie mit den Werkzeugen des Entwicklungs-Builds: dem **Perf Monitor** im Entwicklermenü, dem Profiler der React DevTools und dem Profiler von Android Studio.

## Die App braucht zu viel Platz

Einstellungen → **Daten und Speicher** zeigt als Diagramm, was die App aufbewahrt — Bibliotheksdateien, Arbeitsbereiche, erzeugte Sprache, Modelle auf dem Gerät, den Cache. **Cache leeren** gibt temporäre Dateien frei; Modelle auf dem Gerät sind meist der größte Teil und lassen sich unter **Modelle auf dem Gerät** löschen. Unter Android legt **Downloads speichern in** den Ordner fest, in den jeder Download geht (erstelle einen Ordner „Vexyline“ in Downloads). In der Desktop-App liegen die Dateien und die Datenbank (Räume, Nachrichten, der Index der Bibliothek) auf der Festplatte des Computers, im eigenen Datenordner der App: Der freie Platz ist der der Festplatte. Kann die Web- oder Desktop-App nicht speichern (die Festplatte oder der Speicher des Browsers ist voll), sagt sie es und speichert, sobald wieder Platz ist; bis dahin bleibt, was du tust, nur erhalten, solange die App offen bleibt.

## Langsam direkt nach einem Update

Nach einem Update muss die App deine Arbeitsbereiche und die Bibliothek eventuell neu kartieren. Sie
wartet, bis die App einige Sekunden geöffnet ist und sich nichts bewegt,
und läuft dann als Hintergrundaufgabe (**Karten werden aktualisiert** unter Aufgaben), mit Pausen zwischen
Arbeitsbereichen, damit Tippen und Scrollen flüssig bleiben. Das passiert einmal pro Update.

## „Gespeicherter App-Zustand konnte nicht gelesen werden“

Schließt sich die App unerwartet beim Speichern, kann ihre gespeicherte Liste von Räumen,
Bibliothekseinträgen und Einstellungen beschädigt zurückkommen. Die App lädt dann die
letzte intakte Kopie, die sie aufbewahrt (ein Hinweis sagt das), oder — wenn es keine gibt — startet
**ohne den beschädigten Zustand zu überschreiben** und sagt das. Deine Nachrichten,
Dokumente und Dateien werden getrennt gespeichert und sind nicht betroffen. Einstellungen →
Diagnose → **Gespeicherter App-Zustand** zeigt seine Größe und was passiert ist. Ein PDF,
dessen Text mit falschen Zeichen herauskam (chinesische Zeichen für einen spanischen
Text), wird jetzt richtig gelesen: Importiere es erneut.
