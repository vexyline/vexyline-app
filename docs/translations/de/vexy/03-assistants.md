# Assistenten

Ein Assistent ist ein Kontakt mit eigener Persönlichkeit, eigenem Gedächtnis und Wissen. Du kannst so viele haben, wie du möchtest.

## Einen Assistenten erstellen

1. Öffne den Tab **Räume**.
2. Tippe in der Bilderreihe auf **+** und wähle **Neuer Assistent**.
3. Wähle zuerst **Antwortet mit**: den Anbieter, der den Assistenten entwirft und später für ihn antwortet.
4. Beschreibe, was der Assistent tun soll, und tippe auf **Erstellen**.
5. Lies den Entwurf. Jedes Feld lässt sich bearbeiten: Name, die einzeilige Beschreibung, Bild, Art, **Persönlichkeit**, **Hilft bei**, **Wie er antwortet** (Ton, Länge, Sprache), **Regeln für diese Rolle**, **Merkt sich über dich**, **Wie viel er sich merkt**, **Erste Nachricht** und **Vorgeschlagene Einstiege**.
6. Tippe auf **Speichern**.

Der Entwurf entsteht im Hintergrund. Du kannst den Bildschirm verlassen: Er erscheint in der Aufgabenleiste der **Bibliothek**, und ein Tippen darauf öffnet den Entwurf wieder, wenn er fertig ist.

## Bitte ansehen

Nach dem Entwurf listet eine Karte **Bitte ansehen** alles, was fehlt oder einen Blick wert ist, etwa keine Persönlichkeit, nichts, wobei er hilft, oder ein Tutor, der keine Notizen führt. Auf jedem betroffenen Abschnitt erscheint eine Markierung. Die Liste aktualisiert sich, während du Felder ausfüllst.

Konnte kein Modell den Assistenten entwerfen, wird er aus Stichwörtern deiner Beschreibung eingerichtet, und der Bildschirm sagt warum, zum Beispiel „Der API-Schlüssel wurde abgelehnt“. Prüfe jedes Feld vor dem Speichern.

Ist kein Modell auf diesem Telefon und hat ein Anbieter den Assistenten entworfen, wird **Antwortet mit** auf diesen Anbieter gesetzt, damit deine erste Nachricht funktioniert.

## Einen Assistenten ansehen oder bearbeiten

Tippe auf das Bild des Assistenten in der Reihe oben unter **Räume**. Tippe dann oben auf dem Bildschirm auf seinen Namen, um sein Profil zu öffnen: Die runden Tasten sind **Notizen** und **Nachricht**, und **⋯** zeigt seine Aktionen direkt im selben Blatt (**‹** geht zurück): neuer Raum, Notizen, **Einstellungen**, duplizieren, löschen. **Einstellungen** öffnet seinen Editor, in seitlich scrollenden Tabs: **Profil**, **Verhalten**, **Gedächtnis**, **Modell**, **Berechtigungen**. Um etwas in einfachen Worten zu ändern, nutze **Etwas ändern**, beschreibe die Änderung und tippe auf **Änderung anwenden**.

Eingebaute Assistenten wie Vexy können nicht bearbeitet werden. Ihr Infoblatt bietet **Anbieter und Notizen ändern** (wählen, wer für sie antwortet, und ihre Notizen verwalten) und **Duplizieren und anpassen** (eine eigene bearbeitbare Kopie erstellen).

## Wie viel er sich merkt

**Wie viel er sich merkt** bestimmt, wie viel vom Raum ein Assistent in jeder Runde sieht:

- **Kein Gedächtnis** — jede Nachricht beginnt neu.
- **Dieser Raum** — merkt sich den Verlauf; ältere Teile werden zusammengefasst statt verworfen.
- **Raumübergreifend** — schlägt auch in seinen Bibliothekseinträgen und an den Raum angehängten Dokumenten nach.

## Notizen über dich

Assistenten können kurze Notizen über dich führen, etwa dein Niveau oder deine Ziele. Siehe die Seite über Notizen.

## Die Modelle eines Assistenten wählen: Antwortet mit

Um für einen Assistenten ein anderes Modell zu nutzen, stelle es in dessen **Antwortet mit** ein. Das ist eine Liste von Modellen, die der Reihe nach versucht werden. Das erste antwortet; fällt es aus, antwortet das zweite und so weiter. Füge so viele hinzu, wie du möchtest. Es steht in den Einstellungen des Assistenten und auf dem Erstellungsbildschirm, bevor du auf **Erstellen** tippst.

- Tippe auf **Modell wählen** (oder **Ausweichmodell hinzufügen**) und wähle **Auf diesem Gerät** oder einen hinzugefügten Anbieter.
- Tippe auf eine Modellkarte, um das genutzte Modell zu ändern: Bei einem Anbieter listet **Anderes Modell wählen** die Modelle, die dein Schlüssel nutzen kann, oder du gibst eine ID ein; auf dem Gerät wählst du **Modell in Verwendung** oder ein bestimmtes heruntergeladenes Modell.
- Der Pfeil schiebt ein Modell in der Liste nach oben; **×** entfernt es.
- Eine leere Liste bedeutet **Wie die App**: die Einstellung **Assistentenantworten** unter Einstellungen → Anbieter.

### Das Modell pro Aufgabe wählen

Mit zwei oder mehr Modellen in der Liste spart **Modell pro Aufgabe wählen** (standardmäßig an) Tokens. Leichte Aufgaben beginnen auf dem leichtesten Modell: einen gespeicherten Workflow ausführen, ein einfacher Befehl, „ja“, „weiter“ oder „schick 10 weitere“. Ein Dokument schreiben, Code bearbeiten und lange Analysen beginnen auf dem stärksten. Andere Nachrichten behalten deine Reihenfolge. Merkt ein leichtes Modell, dass die Aufgabe schwerer ist als gedacht, gibt es die Nachricht an ein stärkeres weiter, bevor es etwas geändert hat.

Jedes Modell zeigt seine Größe, **Leicht**, **Normal** oder **Stark**, abgeleitet aus seinem Namen. Tippe auf die Größe, um sie selbst festzulegen. Die **Nachrichteninfo** zeigt, wann ein Modell für die Aufgabe gewählt wurde und wann eines übergeben hat.

Fällt ein Modell aus und antwortet ein anderes, zeigt die Antwort eine Warnung mit dem Grund.

### Sein eigenes Routing

Unter den Modellen legt **Routing** fest, wer jede seiner anderen Aufgaben erledigt: **Websuche**, **Bilder sehen**, **Bilderzeugung**, **Übersetzung** (in seinen Räumen), **Text zu Sprache** (die Stimme, die seine Antworten vorliest) und **Notizen und Zusammenfassungen** (seine Hintergrundarbeit). Jede Zeile sagt **Standard** — die Reihenfolge der App unter Einstellungen → Routing — oder zeigt seine eigene. Tippe auf eine Aufgabe: **Standard verwenden** oder **Eigene Reihenfolge** — füge Anbieter der Reihe nach hinzu; Nr. 1 erledigt sie, und scheitert er oder ist nicht erreichbar, wird Nr. 2 probiert, dann Nr. 3. Die Pfeile ordnen um, × entfernt. **Reihenfolge prüfen** probiert jeden Schritt wirklich aus und zeigt, ob er antwortet und wie schnell; ein Schritt, dessen letzte Prüfung fehlschlug, ist in der Liste mit ⚠ markiert.

## Was ein Assistent nutzen darf: Berechtigungen

Der Tab **Berechtigungen** im Editor sagt, was er tun und sehen darf. Aus einem Server geöffnet (sein ⋯ → Einstellungen), sind die Ordner die Bibliotheksordner **dieses Servers**, mit **Standard in neuen Räumen** und **Aus dem Server nehmen**; aus deiner eigenen Liste geöffnet, deine Ordner:

- **Web** — darf Wikipedia durchsuchen und, wenn eine Suchmaschine eingerichtet ist, das Web. Siehe die Seite über die Websuche.
- **Dokumente** — darf lange Ergebnisse wie Berichte oder Skripte in die Bibliothek schreiben.
- **Befehle** — darf Befehle auf deinen Maschinen ausführen (und wie oft er vorher fragt).
- **MCP-Server, die er nutzen darf** — Werkzeuge anderer Dienste.
- **Bibliotheksordner, die er lesen kann** — neben dem, was er erstellt hat und was aus seinen Unterhaltungen stammt, alles in den gewählten Ordnern (und den Ordnern darin).

Web und Dokumente brauchen ein Modell, das Werkzeuge unterstützt, etwa Anthropic, OpenAI, Gemini oder Groq.

## Dateien von einem Assistenten

Bitte um eine Datei — „schick mir die Skripte als Zip“, „mach ein Word-Dokument daraus“, „exportiere die Tabelle als CSV“ — und der Assistent erstellt sie und verlinkt sie in seiner Antwort. Die Datei öffnet sich im Dateibetrachter (eine Zip zeigt ihren Inhalt, eine Word-Datei ihren Text) mit **Herunterladen** und **Teilen**.

Dateien liegen im eigenen Arbeitsbereich des Assistenten, **<Name> — Dateien**, der in der Bibliothek erscheint, sobald er die erste erstellt. Eine verlinkte Datei ist an sich kein Bibliothekseintrag, daher füllt sich die Bibliothek nicht mit jeder Datei.

## Profile

Tippe unter **Räume** auf das Bild eines Assistenten in der Reihe oben und dann oben auf dem Bildschirm auf seinen Namen. Das Profil zeigt, wie viele Räume und Nachrichten du mit ihm hast, wie viele Notizen er über dich führt, was er in der Bibliothek erstellt hat, mit welchen Modellen er antwortet und was er nutzen darf. **Nachricht** startet einen neuen Raum, und **Notizen** öffnet seine Notizen über dich. Die Taste **⋯** im Banner hat die übrigen Aktionen: bearbeiten, duplizieren, löschen.

Ist der gewählte Anbieter nicht erreichbar, antwortet stattdessen das Modell auf dem Gerät, wenn eines geladen ist.


## Deine Assistenten auf jedem Gerät

Die Assistenten, die du erstellst, reisen mit deiner Bibliothek: Ist **Meine Bibliothek synchronisieren** für einen Host an (Einstellungen → Verbindungen → ein Host — **Alles** oder **Deine Assistenten** gewählt), geht jeder mit seinen Anweisungen, den genutzten Modellen und seinem Bild dorthin und erscheint auf deinen anderen Geräten — auch auf einem neuen Gerät, sobald du dich anmeldest. Ein Anbieterschlüssel reist nie: Jedes Gerät nutzt seine eigenen Schlüssel, und ein Modell, das das andere Gerät nicht hat, fällt auf das Routing dieses Geräts zurück. Ein Assistent, der nie auf einem Server antwortet, reist genauso. Assistenten, die du aus einem Server oder der Suche hinzugefügt hast, bleiben die dieses Servers.

## Bild und Profil

Tippe in den Einstellungen eines Assistenten auf sein Bild, um Symbol und Farbe zu ändern (der letzte Kreis wählt eine beliebige Farbe), ein **Kopfbild** für sein Profil hinzuzufügen oder mit **Foto wählen** ein Foto zu nutzen (es wird in die App kopiert, daher entfernt das Löschen aus deiner Galerie es nicht). Das Bild eines Raums ist nur ein Symbol und eine Farbe.

Das Profil eines Assistenten hat zwei Tabs: **Profil** (wer er ist, wie er antwortet, was er über dich weiß) und **Leistung** (wie viele Antworten, wie lange er typischerweise braucht, wie lange der Anbieter bis zum Antwortbeginn braucht, Tokens, die Modelle und Werkzeuge, die er am meisten nutzt). **Nachricht** und **Notizen** stehen neben seinem Bild.


## Skills (Know-how)

**Einstellungen → Skills** listet das Know-how, das Assistenten vor einer Art von Arbeit lesen: die **eingebauten** Anleitungen (schreibgeschützt — **Eigene erstellen** kopiert eine zum Bearbeiten; bei gleichem Titel gewinnt deine) und **deine Skills** (Bibliothekseinträge, die du wie jedes Dokument bearbeitest). Ein Skill kann ein **Zweig** eines anderen sein (eine Zeile `Parent: Building apps`): Er erscheint unter seinem Elternteil und wird nur gelesen, wenn die Arbeit ihn braucht — *App-Sound* und *App-Netzwerk* sind Zweige von *Apps bauen*. Die Einstellungen eines Servers haben eigene **Skills**, die nur in den Räumen dieses Servers genutzt werden.

## Skills (Fähigkeiten)

Manche Fähigkeiten ergeben nur für manche Assistenten Sinn, daher sind sie **Skills**: Nur ein Assistent, der einen Skill hat, weiß davon. Wenn du einen Assistenten erstellst, werden die Skills, die zu seiner Beschreibung passen, für dich eingeschaltet; ändere sie jederzeit unter **Skills** in seinen Einstellungen.

- **Aussprache** — fremdsprachige Wörter in seinen Antworten werden mit ♪ hervorgehoben. Tippe auf eines: Ein kleines Feld zeigt, wie es ausgesprochen wird, und spielt es ab. Das Feld bleibt offen (zieh es irgendwohin, schließ es mit ×); tippe auf andere Wörter, und es aktualisiert sich. Hat dein Telefon keine Stimme für eine Sprache (etwa Chinesisch), nutzt das Feld deinen Sprachanbieter, falls du einen hast, oder bietet **Stimme für diese Sprache installieren** an, was die Spracheinstellungen des Telefons öffnet. Eine Stimme, die das Telefon beim ersten Gebrauch herunterlädt, kann einen Moment dauern. Empfohlen für Sprachlehrer und Tutoren.
- **Sehen** — ein Assistent kann sich ein Foto immer mit einem Werkzeug ansehen: eines, das du gesendet hast (auch früher in der Unterhaltung), oder eines aus der Bibliothek — nie „Ich kann es nicht sehen“. Was er gesehen hat, wird beim Foto aufbewahrt.
- **Bilder erstellen** — mit einem gerouteten Bildmodell (Einstellungen → Routing → **Bilderzeugung**) kann er ein Bild erstellen; es wird in der Bibliothek gespeichert und in seine Antwort gesetzt. Er kann von **Referenzbildern** ausgehen — einem Foto, das du gerade gesendet hast, oder mehreren aus der Bibliothek (bis zu 8 mit GPT-Bildmodellen): „lass dieses Foto wie Nacht aussehen“, „setz die Person aus dem ersten Foto in das zweite“.
- **Erinnerungen** — er kann zu einer vereinbarten Zeit eine Benachrichtigung auf deinem Telefon planen. Empfohlen für Coaches, Planer und Routinen. (Braucht den App-Build mit Benachrichtigungen.) Für etwas, das er immer wieder selbst prüfen soll, nutze ein **Ziel** (Raummenü → Ziele).

## In andere Räume posten

Ein Assistent, der in mehreren Räumen ist, kann in einen anderen posten, wenn du darum bittest —
„schick diese Zusammenfassung in den Raum Team“, mit Fotos, Dokumenten oder Links.
Standardmäßig zeigt er dir hier einen **Entwurf** (wohin es geht, der Text, die
Anhänge) und postet erst, wenn du auf Genehmigen tippst. In den Einstellungen des Assistenten
kann **In andere Räume posten, in denen er ist** auf **Nie**, **Entwurf zum Genehmigen** (Standard)
oder **Senden, wenn ich jetzt sage** stehen — dann überspringt „schick es jetzt“
den Entwurf. Die gepostete Nachricht sagt, aus welchem Raum sie kam, und die Infos jedes Raums
listen jeden Beitrag, den Assistenten in ihn hinein oder aus ihm heraus gemacht haben, mit wer entschieden hat.

## Maschinen und Suchmaschinen, die er nutzen darf

In den **Berechtigungen** eines Assistenten: Mit eingeschalteten **Befehlen** begrenzt **Maschinen, die er nutzen darf**,
auf welchen deiner Maschinen er Befehle ausführen kann (keine gewählt: alle). Mit
eingeschaltetem **Web** und mehr als einer eingerichteten Suchmaschine wählt **Suchmaschinen, die er nutzen darf**,
sie der Reihe nach — Nr. 1 wird bevorzugt, die nächste antwortet, wenn sie ausfällt oder nicht
antwortet. Du kannst auch eine in deiner Nachricht nennen („such mit NL01“).

## Schreiben, während er arbeitet

Sende eine Nachricht, während ein Assistent noch arbeitet: Er liest sie bei seinem nächsten
Schritt, und der Rest seiner Antwort geht in einer **neuen Blase unter deiner Nachricht**
weiter — was er vorher getan hat, bleibt oben.
