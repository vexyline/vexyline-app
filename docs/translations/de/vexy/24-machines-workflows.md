# Deine Maschinen und Workflows

Ein Assistent mit eingeschalteten **Befehlen** kann über einen **Befehls-Runner** Befehle auf deinen Computern ausführen — ein kleines Programm, das du auf jeder Maschine startest. Du genehmigst jeden Befehl (oder einen ganzen Workflow auf einmal), bevor irgendetwas läuft.

## Einen weiteren PC hinzufügen (zum Beispiel einen Arch-Linux-PC)

1. Bring `vexyline-runner/runner.py` aus dem Repository vexyline-tools (https://github.com/vexyline/vexyline-tools) auf den PC.
2. Führe ihn **als der Benutzer aus, in dessen Namen er handeln soll** — er kann nur, was dieser Benutzer kann. Für einen eigenen Benutzer, z. B. `assistant`:
   `sudo -iu assistant python3 runner.py --token <a long random token>`
   Um ihn mit der Sitzung dieses Benutzers zu starten, mach ihn zu einem Benutzerdienst (`~/.config/systemd/user/vexy-runner.service`, dann `systemctl --user enable --now vexy-runner`).
3. In der App: Einstellungen → Anbieter → **Maschinen** → **Maschine hinzufügen**. Gib ihr einen kurzen Namen (z. B. `arch`), die Adresse des PCs — `192.168.1.20`, `192.168.1.20:8765`, `mypc.local` oder eine Domain funktionieren alle — und das Token. **Testen** verbindet sich mit dem Runner und zeigt, als welcher Benutzer und auf welchem System er läuft und ob Arbeitsbereich-Synchronisation verfügbar ist.
4. Schalte **Befehle** für den Assistenten ein, der ihn nutzen soll. Bei mehreren Maschinen nennt der Assistent die gewünschte (`arch`); du siehst die Maschine auf jeder Genehmigungskarte.

Befehle mit `sudo` funktionieren nur ohne Passwortabfrage (`sudo -n`) und nur für das, was du diesem Benutzer in `sudoers` erlaubt hast — halte diese Liste kurz.

## Workflows

Ein Workflow ist eine gespeicherte Routine: ein Bibliothekseintrag in einfachem Markdown, den du lesen und bearbeiten kannst.

```
# Den Arch-PC aktualisieren
Machine: arch
Stop on failure: yes

## 1. Freien Speicher prüfen
    df -h /
## 2. Pakete aktualisieren
    sudo -n pacman -Syu --noconfirm
```

(der Befehl jedes Schritts steht in einem ```sh Block)

Bitte einen Assistenten, einen Workflow **auszuführen**: Du bekommst eine Karte mit allen Befehlen; nach deiner Genehmigung laufen die Schritte der Reihe nach und stoppen beim ersten, der fehlschlägt, und der Assistent sagt dir, was jeder getan hat. Bitte ihn, eine Routine, die er gerade erarbeitet hat, zu **speichern** („speichere diese Schritte als Workflow“), und er erstellt einen aus den Befehlen, die erfolgreich waren.


## Arbeitsbereiche: Code auf deinem Telefon, ausgeführt auf deiner Maschine

Lade ein Projekt als **.zip** in einer Unterhaltung hoch: Es wird zu einem **Arbeitsbereich** in der Bibliothek, und sein Code wird kartiert (Dateien, Funktionen, wie sie einander aufrufen). Codeänderungen passieren **im Arbeitsbereich auf deinem Telefon**, und der Arbeitsbereich führt einen Verlauf darüber.

Öffne den Arbeitsbereich-Eintrag, um:
- **Mit <Maschine> synchronisieren** (die Taste mit dem Namen der Maschine) — in beide Richtungen: Dateien, die seit der letzten Synchronisation **auf der Maschine** erstellt oder geändert wurden, kommen zuerst aufs Telefon (im Verlauf festgehalten, also rückgängig machbar; Build-Ausgaben, Abhängigkeiten und `.git` bleiben dort), dann gehen die Änderungen des Telefons hinaus (dort werden nur Dateien gelöscht, die das Telefon selbst hingelegt hat). Eine auf beiden Seiten geänderte Datei behält die Version des Telefons, und die der Maschine wird daneben als `<file>.machine` gespeichert. Assistenten, die auf der Maschine arbeiten, synchronisieren genauso zurück, sodass ihre Arbeit im Arbeitsbereich des Telefons erscheint.
- **README** — ein Arbeitsbereich mit einer `README.md` zeigt sie oben formatiert an.
- **Dateien** und **Verlauf** sind Überschriften, die du zum Einklappen antippst: Dateien ist anfangs offen, Verlauf geschlossen (er wird gelesen, wenn du ihn öffnest). Eine `.md`-Datei öffnet sich **Formatiert**, mit **Text** für ihre Quelle.
- **Checkpoint** — markiere diesen Moment; du (oder ein Assistent, nachdem er dich gefragt hat) kannst dorthin zurückkehren.
- **Verlauf** — jede Gruppe von Codeänderungen (pro Antwort, pro Workflow-Schritt, pro Abruf), mit einer Taste zum Rückgängigmachen. Rückgängigmachen überschreibt nie eine seitdem bearbeitete Quelldatei; das Rückgängigmachen eines Rückgängigmachens bringt die Änderungen zurück.

## Eine Programmieraufgabe auf deiner Maschine (ohne Telefon)

Eine lange Programmieraufgabe kann allein auf einem Computer laufen, mit derselben Engine, die die App nutzt: Führe auf dieser Maschine im Projektordner des Vexyline-Quellcodes aus

`node server/agent-worker/run.mjs --dir path/to/project --task "what to do" --provider openai --model gpt-4.1 --key-env OPENAI_API_KEY`

(`--allow-shell` lässt sie deine Tests und deinen Build ausführen; `--continue` setzt eine Aufgabe nach ihrem gespeicherten Plan fort; Schlüssel werden aus der Umgebungsvariable gelesen, die du nennst, nie auf der Kommandozeile eingegeben).

## Ein Workflow pro Routine

Um einen Workflow zu ändern, bearbeitet ein Assistent ihn an Ort und Stelle (seine Schritte, einen Schritt, seinen Titel, Auslöser oder Eingaben) — er legt keinen zweiten mit demselben Namen an. Eine Routine, die du genehmigt hast, muss nach einer Änderung erneut genehmigt werden.

## Dinge ohne Maschine ausführen

In `js` oder `python` geschriebene Schritte laufen **in der App** (in einer Sandbox), bei JavaScript sogar offline. Python wird beim ersten Mal einmal heruntergeladen. Dafür braucht es den App-Build mit der Sandbox (`react-native-webview`).

## Workflow-Schritte im Detail

Unter jeder Überschrift `## step` kannst du hinzufügen:
- `> target: arch` oder `> target: sandbox` — wo er läuft (Standard: sh → die Maschine, js/python → die App)
- `> on failure: continue` oder `> on failure: retry 2`
- `> timeout: 300` (Sekunden)
- `> action: sync push` oder `> action: sync pull src/main.py` — statt Code
- `{{prev.stdout}}` in einem Befehl — die Ausgabe des vorigen Schritts
- `> capability: image-generation` mit den Eingaben als ```json Block — der
  Schritt tut, was ein Assistent tun kann, in der App (zum Beispiel ein Bild aus
  Referenzen erstellen). Seine Ausgabe ist der ganze Datensatz: Anfrage-ID, Modell, die
  genutzten Referenzen, ID und Ordner des neuen Bildes. Ein so erstelltes Bild ist
  ein **Kandidat**: Nur du kannst es genehmigen.

Und oben: `Workspace: my-app` und `Trigger: every 6h` / `daily 09:00` / `after sync`.

## Routinen — Workflows, die von selbst laufen

Öffne einen Workflow mit Auslöser und schalte **Von selbst ausführen** ein. Das genehmigt **genau diese Schritte**: Ändert sich der Workflow in irgendeiner Weise, läuft er nicht mehr von selbst, bis du ihn erneut genehmigst. Assistenten können Workflows schreiben und bitten, sie auszuführen, aber nur du kannst einen von selbst laufen lassen. Routinen laufen, während die App geöffnet ist. Für etwas, das ein Assistent selbstständig prüfen soll, auch wenn dein Telefon aus ist, nutze ein **Ziel** (Raummenü → Ziele).


## Skripte und Workflows ohne Maschine

Jeder Assistent kann Skripte und Workflows schreiben, die **in der App** laufen — ohne den Befehle-Schalter. Frag zum Beispiel: *„Erstelle einen Arbeitsbereich mit einem Skript, das einen Wert erzeugt, und einem anderen, das ihn nutzt, dann einen Workflow, der beide ausführt“*. Er erstellt die Dateien (python kann die andere Datei mit `import` laden; JavaScript mit `require()`), und der zweite Schritt bekommt die Ausgabe des ersten. Nur Schritte, die auf einer **Maschine** laufen, brauchen eingeschaltete Befehle für diesen Assistenten.
