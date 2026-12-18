# Projekte und Karten

Assistenten finden sich in großen Dingen zurecht — einem Code-Projekt, deiner Bibliothek, einem langen Raum — mithilfe von **Karten**: was da ist, wie die Teile zusammenhängen, und eine kurze Zusammenfassung von jedem, sodass sie nur lesen, was zählt.

## Ein Projekt hochladen

1. Tippe in einem Raum auf **+** → **Datei** und wähle eine **.zip** des Projekts.
2. Die App entpackt es in einen eigenen Arbeitsbereich (das Originalarchiv bleibt erhalten), überspringt Abhängigkeiten, Build-Ausgaben und Binärdateien und kartiert es: Ordner, Dateien, Funktionen und Klassen, Abschnitte von Dokumenten, die Skripte des Projekts, welche Datei welche importiert und welche Pakete es nutzt.
3. In der Bibliothek erscheint ein **Arbeitsbereich**-Eintrag mit einer Zusammenfassung und dem, was nicht kartiert werden konnte.
4. Frag im Raum nach dem Code deines Projekts („Wo wird die Anmeldung behandelt?“, „Was macht diese Zip?“): Der Assistent antwortet aus der Karte des Projekts und den Dateien, die er liest.

Dann frag einfach: „Wie ist der Store aufgebaut?“, „Wo wird die Anmeldung behandelt?“, „Benenne diese Funktion überall um, wo sie verwendet wird“.

## Wie der Assistent damit arbeitet

Er beginnt bei der Übersicht, findet den relevanten Teil, öffnet ihn, um zu sehen, was er enthält und womit er verbunden ist, und liest dann nur die Zeilen, die er braucht. Das kannst du in den Schritten unter seiner Antwort und in **Nachrichteninfo → Wie es dazu kam** verfolgen.

Für große Arbeiten (eine App aus vielen Dateien, ein langes Refactoring) teilt der Assistent sie in **Aufgaben** auf. Jeder Schritt nennt die Dateien und Notizen, die er braucht, und in jeder Runde lädt der Assistent nur den Kontext dieses Schritts — die Dateien in ihrer aktuellen Revision, was frühere Schritte getan haben — statt des ganzen Projekts. Große Diffs im Verlauf berechnet der schnelle native Kern der App.

## Wie Dinge zusammenhängen

Alles in einer Karte — eine Funktion, ein Abschnitt eines Bibliothekseintrags, eine Frage in einem Raum — ist mit den **Namen** verknüpft, die es definiert, aufruft oder erwähnt. So kann ein Assistent antworten:

- „Wer ruft diese Funktion auf?“ und „Wo ist sie definiert?“;
- „Welche Notizen behandeln das?“ — ein Bibliotheksabschnitt, der `makeStore` erwähnt, trifft auf die Funktion, die es definiert;
- „Wie hängt meine Frage mit dieser Datei zusammen?“ — er folgt der Kette von der Frage über den Namen bis zum Code.

Code-Aufrufe werden über den Namen zugeordnet, daher wird ein Aufruf eines Namens, der an mehreren Stellen definiert ist, mit allen verknüpft. Assistenten wissen das und prüfen die Quelle.

## Beziehungen in deinen eigenen Notizen schreiben

Jeder Bibliothekseintrag und jede Nachricht kann Beziehungen angeben, denen der Assistent folgt:

- `[[Humboldt Current]]` markiert einen Begriff; überall, wo er vorkommt, wird verknüpft.
- Eine Zeile wie `Humboldt Current --cools--> Chilean coast` gibt eine Beziehung an. Jede solche Zeile wird zu einer Verknüpfung, der der Assistent folgen kann: „Was beeinflusst der Humboldtstrom zwei Schritte weiter?“, „Wie hängt El Niño mit Valparaíso zusammen?“.
- Namen in Backticks (`fetchTideTable`) schließen sich den Code-Karten an.

## Wie ein Assistent an Code arbeitet

- **Er liest nie zweimal dieselben Zeilen.** Alles, was er in einer Aufgabe gelesen hat, bleibt im Blick — sein **Arbeitsstand** — und wird beim Bearbeiten aktuell gehalten (er sieht jede Datei so, wie sie jetzt ist). Wenn du später *weiter* sagst, beginnt die Aufgabe mit denselben Dateien zur Hand.
- **Projektanweisungen.** Eine `VEXYLINE.md` (oder `AGENTS.md` / `CLAUDE.md`) im Projekt wird zu Beginn jeder Aufgabe gelesen: Konventionen, die Befehle zum Bauen und Testen, was nicht angefasst werden soll. Bitte einen Assistenten, etwas zu *notieren* („notiere, dass Tests mit cargo test -p core laufen“), und er fügt dort eine Zeile hinzu.
- **Breite Fragen gehen an einen Helfer.** „Wie ist die Anmeldung verdrahtet?“ — der Assistent schickt einen *Erkunder*, der in seinem eigenen Kontext sucht und mit der Antwort und den genauen Stellen zurückkommt, damit die Hauptaufgabe fokussiert bleibt.
- Programmierrunden bekommen viele kleine Schritte (suchen → lesen → bearbeiten → prüfen) und laufen weiter, solange sie noch bearbeiten und prüfen.

## Code finden

Ein Assistent sucht zuerst auf dem günstigsten Weg: **grep** (ein regulärer Ausdruck über den Arbeitsbereich, mit den Zeilen um jeden Treffer) → nur die nötigen Zeilen lesen → nach Zeilennummern bearbeiten. Die Karte ist für große Projekte und das Verfolgen von Abhängigkeiten: wer eine Funktion aufruft, was bricht, wenn sie sich ändert, wie zwei Teile zusammenhängen.

Tippe in den Schritten einer Antwort auf einen Schritt, um ihn aufzuklappen: Ein **Schreib**-Schritt endet mit **Änderungen anzeigen** (der Diff der Datei, wie im Verlauf eines Arbeitsbereichs) und ein **Lese**-Schritt mit **Zeilen a–b anzeigen** (nur die gelesenen Zeilen).

## Bearbeitungen

Der Assistent ändert Dateien nach Zeilennummern aus dem, was er gelesen hat: Er schreibt nie eine ganze Datei neu, um ein paar Zeilen zu ändern. Nach einer Bearbeitung wird nur der Teil der Karte für diese Datei aktualisiert — der Rest des Projekts bleibt unberührt, sodass große Projekte schnell bleiben und die Karte stimmig. Hat sich eine Datei geändert, seit er sie gelesen hat, wird die Bearbeitung abgelehnt und er liest sie erneut, sodass eine Änderung nie an der falschen Stelle landet. Jede Bearbeitung lässt sich genau rückgängig machen — bitte ihn darum, und er nimmt die letzte Änderung an dieser Datei zurück.

Jedes Lesen und Schreiben nennt den **Arbeitsbereich**, in dem es stattfindet, die **Revision** der Datei
(einen kurzen Code für ihren Inhalt) und beim Schreiben den **Änderungssatz**, in den es einging,
und wie viele Zeilen hinzukamen und entfernt wurden. Eine Bearbeitung auf Grundlage einer älteren Revision wird
abgelehnt, ohne etwas zu ändern, und eine wiederholte Anfrage wird nicht zweimal angewendet.

## Verlauf des Arbeitsbereichs

Der Verlauf eines Arbeitsbereichs listet seine Änderungssätze, die neuesten zuerst; jede Datei ist markiert mit
**+** hinzugefügt, **~** geändert oder **−** gelöscht, mit ihren Zeilenzahlen. Ein Assistent kann
den Diff einer Datei in einem Änderungssatz öffnen, und bevor er einen Änderungssatz rückgängig macht, kann
er vorab sehen, was wiederhergestellt würde, was in Ruhe gelassen wird, weil es sich seitdem geändert hat,
und welche Dateien spätere Änderungen berührt haben.

## Ist die Karte aktuell?

Die Karte sagt, wenn sie ihrem Arbeitsbereich **hinterherhinkt**: wie viele Änderungen
seit ihrem Aufbau gemacht wurden. Dann können Zeilennummern und Namen aus der Karte abweichen, und der
Assistent liest die Datei, bevor er sie bearbeitet (Diagnose → **Karten jetzt aktualisieren**
baut die Karten neu auf).

Zwei Arbeitsbereiche können denselben Namen haben (eine Kopie zum Vergleichen ist in Ordnung): Die Liste zeigt,
wie alt jeder ist, und ein Assistent, der einen mit bereits vergebenem Namen anlegt, erfährt zuerst
von dem bestehenden.

## Was Karten nicht wissen

Karten entstehen, indem die Dateien nach Mustern gelesen werden, nicht indem sie ausgeführt oder vollständig kompiliert werden. Aufrufe zwischen Funktionen werden über den Namen zugeordnet, und Aufrufe über ein Objekt (`store.dispatch(…)`) werden nicht verfolgt. Der Arbeitsbereich-Eintrag listet, was übersprungen wurde und was nicht kartiert ist; der Assistent erfährt dasselbe und prüft daher die Quelle, statt zu raten.

## Die Bibliothek und Räume

Deine Bibliothek ist auch eine Karte: Einträge nach Art gruppiert und in ihre Abschnitte zerlegt, verknüpft mit dem Raum, aus dem sie kamen, dem Assistenten, der sie erstellt hat, und den Namen, die sie erwähnen — sodass Einträge zum selben Thema und der Code, über den sie sprechen, verbunden sind. Ändert sich ein Eintrag, wird nur dieser Eintrag neu kartiert. Die Karte eines Raums sind seine Anfragen, die Antworten darauf, die entstandenen Dokumente und was sie erwähnen. Neue Nachrichten kommen im Lauf des Raums hinzu. Private Nebengespräche mit einem Assistenten gelangen nie in eine Karte.

## Einen Arbeitsbereich ansehen

Öffne einen Arbeitsbereich in der Bibliothek: **Dateien** zeigt seine Ordner als Baum. Tippe auf eine
Datei, um ihre **Struktur** zu sehen — Funktionen, Klassen und Methoden mit ihren Zeilen-
bereichen, aus der Projektkarte — und ihren nummerierten Inhalt.

**Versteckt** (das Auge neben **Dateien**) listet auch die versteckten Ordner — `.vexyline`, mit den
Projektkarten des Assistenten in `.vexyline/cards/`, und `.git`. Tippe erneut, um sie auszublenden.

Assistenten arbeiten genauso an Code: `code_context` gibt ihnen den Quelltext einer Funktion,
was sie nutzt (über Dateien hinweg verfolgt) und wer sie aufruft, sodass eine Bearbeitung
vom Code ausgeht, den sie berührt, statt von ganzen Dateien. Nach einer Bearbeitung erfahren sie,
welche Aufrufer eventuell eine Änderung brauchen.

## Wie Assistenten an einem Projekt arbeiten

Ein Assistent, der ein Projekt ändert, folgt einer Schleife: Er **untersucht** (die Karte,
den Code um das, was er ändern wird, die Form der Daten), **plant** Schritte,
die jeweils die nötigen Dateien und Notizen und die Art der Prüfung nennen,
ändert ein wenig, **prüft** und sagt dir, was **verifiziert** und was
**nicht getestet** ist. Jede Änderung, die er macht, wird festgehalten (und lässt sich rückgängig machen), und
die Karte folgt jeder Änderung sofort.

Er führt eigene kurze **Projektkarten** — die Architektur, die
Konventionen, wo Daten liegen, wie getestet wird — als Dateien im Projekt
(`.vexyline/cards/`), sodass eine spätere Unterhaltung von ihnen ausgeht, statt
alles neu zu lesen. Du kannst sie öffnen und bearbeiten wie jede Datei.

Daten, die wachsen (Wörter, Level, Fragen), liegen in einer eigenen Datei als
Liste gleichartiger Einträge; der Assistent sieht diese Form und fügt neue
Einträge dort ein, wo sie hingehören, statt die Datei neu zu schreiben.
