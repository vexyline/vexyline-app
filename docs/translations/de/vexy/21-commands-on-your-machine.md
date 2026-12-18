# Befehle auf deinem Computer ausführen

Assistenten können Befehle auf einem deiner Computer ausführen — um ein Projekt zu prüfen, Tests oder ein Skript laufen zu lassen — über ein kleines Programm namens **Befehls-Runner**. Du genehmigst jeden Befehl, bevor er läuft.

## Den Runner einrichten

1. Lege auf dem Computer einen eigenen Benutzer dafür an (empfohlen), damit Assistenten nur erreichen, was dieser Benutzer erreichen kann.
2. Hol dir den Runner aus dem Repository **vexyline-tools** — `git clone https://github.com/vexyline/vexyline-tools` (oder lade `vexyline-runner/runner.py` von https://github.com/vexyline/vexyline-tools herunter) — und starte ihn als dieser Benutzer:
   `python3 runner.py --token <a long random secret> --cwd <folder> --port 8765`
   Ohne Token startet er nicht. Füge `--readonly` hinzu, um nur lesende Befehle zu erlauben, oder `--allow <file>` mit Mustern erlaubter Befehle. Das Terminal zeigt jeden Befehl und seine Ausgabe während der Ausführung (Geheimnisse verborgen); füge `--quiet` hinzu, um nur die Befehle zu zeigen.
3. In der App: Einstellungen → **Anbieter** → **Anbieter hinzufügen** → **Befehls-Runner**. Gib `http://<the computer's address on your Wi-Fi>:8765` und das Token als Schlüssel ein und tippe dann auf **Verbindung prüfen**: Es zeigt den Benutzer und den Computer.

## Einen Assistenten ihn nutzen lassen

Öffne die Einstellungen des Assistenten und schalte unter „Antwortet mit“ den Chip **Befehle** ein. Er ist standardmäßig aus.

## Befehle genehmigen

Wenn der Assistent etwas ausführen will, erscheint im Raum eine Karte mit dem Computer, dem Ordner und dem genauen Befehl. Nichts läuft, bevor du auf **Genehmigen und ausführen** tippst. **Ablehnen** bedeutet, dass er den Computer nie erreicht; eine unbeantwortete Karte läuft nach ein paar Minuten ab und gilt als abgelehnt. Das Ergebnis — Exit-Code und Ausgabe — geht an den Assistenten zurück und erscheint in seinen Schritten.

## Sicherheit

Der Runner arbeitet in deinem lokalen Netz über einfaches HTTP, geschützt durch das Token. Er läuft als der Benutzer, der ihn gestartet hat, also gib diesem Benutzer nur, was er anfassen soll. Jeder Befehl wird auf dem Computer protokolliert.

## Wie oft er fragt

Wähle im Editor des Assistenten bei eingeschalteten **Befehlen** **Vor dem Ausführen eines Befehls fragen**:

- **Jeder Befehl** (Standard) — jeder wartet auf Genehmigung.
- **Nur riskante** — lesende Befehle (`ls`, `git status`, `cat`, Tests) laufen
  sofort; alles, was löscht, verschiebt, installiert, pusht, Dateien schreibt,
  Berechtigungen ändert oder Daten sendet, wartet auf dich.
- **Nie** — der Assistent führt Befehle und Skripte selbstständig aus.

In jedem Modus **fragen immer** Befehle, die eine Festplatte oder deinen Home-Ordner löschen, ein
Laufwerk formatieren, die Maschine herunterfahren oder einen Download direkt in eine Shell leiten könnten.
Jedes Ergebnis sagt, ob es genehmigt wurde oder ohne Nachfrage lief. Das Stoppen der
Antwort zieht eine ausstehende Genehmigung sofort zurück.
