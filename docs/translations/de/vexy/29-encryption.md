# Verschlüsselte Räume

Ein **Ende-zu-Ende-verschlüsselter** Raum kann nur auf den Geräten der Menschen darin gelesen werden. Seine Nachrichten, Fotos, Dateien und Sprachnachrichten werden auf deinem Gerät verschlossen, bevor sie es verlassen. Der Host bewahrt sie als Rauschen auf, in der Vexyline Cloud genauso wie auf einem Server, den du selbst betreibst. Niemand, der den Host betreibt, kann sie lesen, auch Vexyline nicht.

```figure:flow
phone | Dein Telefon | Der Vertrag ist unterschrieben — bis um neun.
host | Der Host | 9fQxL2vT+aB0kz7WcR1nHq3sYp8uE5mJ4dGt6oVyXi
phone | Ihr Telefon | Der Vertrag ist unterschrieben — bis um neun.
```

## Deine Schlüssel sind deine Schlüsselsätze

Deine verschlüsselten Räume öffnen sich mit denselben **12 Wörtern** wie deine Wallets – deinen **Schlüsselsätzen** unter Einstellungen → Datenschutz und Sicherheit → **Verschlüsselung**. Sonst ist nichts einzurichten:

```figure:steps
key | Ein Schlüsselsatz macht deine Schlüssel | Auf deinem Gerät, aus seinen 12 Wörtern: ein X25519-Schlüssel und ein ML-KEM-768-Schlüssel (post-quanten). Der Host bekommt nur die öffentlichen Hälften.
lock | Dein erster verschlüsselter Raum nutzt Main | Hast du noch keinen Schlüsselsatz, wird Main dann gemacht – seine 12 Wörter stehen unter Schlüsselsätze, zum Aufschreiben.
words | Jeder Schlüsselsatz öffnet seine Räume | Auf jedem Host, von selbst – nichts muss erneut eingegeben werden.
```

Die Schlüssel zu machen dauert beim ersten Mal absichtlich eine Sekunde: Diese Langsamkeit macht das Erraten von Wörtern aussichtslos.

## Einen verschlüsselten Raum erstellen

Neuer Raum → wähle einen Host (oder öffne einen Server) → schalte **Ende-zu-Ende-verschlüsselt** ein. Du entscheidest beim Erstellen des Raums; später lässt es sich nicht ändern.

- **Ein eigener Raum**: Auch sein Name ist verschlüsselt. Teile ihn über Raummenü → **Raumcode**.
- **Ein Raum in einem Server**: Seine Mitglieder sind alle, die den Raum sehen dürfen. Sein Name bleibt im Server sichtbar, wie die anderen Raumnamen; Nachrichten und Dateien sind verschlüsselt.

Ein verschlüsselter Raum zeigt in der Liste ein kleines **Schloss** neben seinem Namen.

Mit mehreren Schlüsselsätzen wählst du unter **Schlüssel aus**, welchen er nutzt (Main, wenn du keinen anderen wählst).

## Ein anderes Gerät

Melde dich auf einem neuen Telefon oder in der Web-App an und füge deine 12 Wörter unter **Schlüsselsätze** → **12 Wörter importieren** hinzu. Deine verschlüsselten Räume auf jedem Host öffnen sich von selbst. Der Teil jedes Hosts auf der Seite Verschlüsselung sagt, welcher Schlüsselsatz seine Räume öffnet; nutzen sie Wörter, die kein Schlüsselsatz auf dem Gerät sind, sagt er das und bietet **12 Wörter importieren** an.

## Wörter verloren?

Hat kein Gerät die Wörter, die die Räume eines Hosts nutzen, wähle dort **Mit neuen Schlüsseln neu beginnen**: Dein Haupt-Schlüsselsatz wird zu ihren Schlüsseln.

```figure:cards
users | Räume mit anderen kommen zurück | Sobald einer von ihnen den Raum öffnet, gibt sein Gerät deinen neuen Schlüsseln jeden Raumschlüssel seit deinem Beitritt.
lock | Ein Raum, in dem nur du warst, bleibt gesperrt | Niemand sonst hat seinen Schlüssel, er kann nicht mehr geöffnet werden.
phone | Deine anderen Geräte brauchen den Schlüsselsatz | Gib dort einmal die 12 Wörter von Main ein.
```

## Wenn jemand geht

Verlässt jemand, der den Raum lesen konnte, ihn oder wird aus dem Server entfernt, wartet die nächste Nachricht, bis das Gerät eines Mitglieds einen **neuen Raumschlüssel** für die Verbleibenden erstellt hat. Das geschieht von selbst. Wer gegangen ist, behält, was er vorher lesen konnte, und bekommt den neuen Schlüssel nie.

## Was sich in einem verschlüsselten Raum ändert

Nichts, was im Raum geschrieben oder gesagt wird, geht an einen Anbieter:

- Übersetzung und Spracherkennung laufen nur auf dem Gerät;
- Anrufe haben keine Untertitel;
- Assistenten antworten nur mit einem Modell auf dem Gerät; andere sagen das stattdessen;
- ein Assistent, den du privat fragst, sieht nur deine Frage, nicht das Gespräch;
- Benachrichtigungen sagen nur „Neue verschlüsselte Nachricht“.

## Dokumente und Einträge der Bibliothek

Ein Eintrag, den du in einem verschlüsselten Raum sendest (ein Dokument, eine Notiz, ein Bild oder eine Datei aus deiner Bibliothek), geht vollständig und wie ein Foto versiegelt. Sein Schlüssel reist in der verschlüsselten Nachricht. Die anderen sehen den Titel und die ersten Zeilen; ein Tippen öffnet ihn in ihrer Bibliothek. Projekte und Apps gehen nur als Text.

Einträge aus einem verschlüsselten Raum bleiben auf dem Gerät: dort von einem Assistenten geschrieben, dort eingefügt oder aus einer Nachricht geöffnet. Die Bibliothekssynchronisierung schickt sie nie an einen Host, und der Raum bietet keine Server-Bibliothek an. Ein Freigabelink ist der einzige Weg, eine lesbare Kopie auf einen Host zu legen – das Link-Fenster sagt es dir.

## Was der Host trotzdem sieht

Der Host kann die Nachrichten, die Dateien und den Namen eines eigenen Raums nicht lesen. Er sieht aber, wer im Raum ist, wann Nachrichten gesendet werden und wie groß Nachrichten und Dateien sind. Anrufe sind zwischen den Geräten per WebRTC verschlüsselt; ihre Schlüssel werden über den Host vereinbart und noch nicht mit den Sicherheitscodes geprüft. Auf deinen Geräten werden geöffnete Nachrichten und Dateien wie alle anderen gespeichert – sperre die App (App-Sperre), wenn andere dein Telefon nutzen.

## Sicherheitscode

**Dein Sicherheitscode** (Einstellungen → Verschlüsselung) ist ein kurzer Code aus deinen öffentlichen Schlüsseln. In einem verschlüsselten Raum listet **⋯ → Sicherheitscodes** den Code jedes Mitglieds so, wie DEIN Gerät dessen Schlüssel hält — die Schlüssel, für die es den Raumschlüssel versiegelt. Bitte die Person, dir ihren eigenen Code vorzulesen, persönlich oder in einem Anruf: Gleiche Ziffern bedeuten, dass es ihre echten Schlüssel sind und niemand, auch nicht der Host, sie unterwegs vertauscht hat. Andere Ziffern: Ihre Schlüssel wurden ersetzt (oder sie hat neue erstellt) — teile dort keine Geheimnisse, bis du weißt, warum.

## Schlüsselsätze

Einstellungen → Sicherheit und Datenschutz → Verschlüsselung beginnt mit **Deine Schlüsselsätze — Räume und Wallets**: Sätze aus 12 Wörtern, die auf diesem Telefon liegen. Jeder sagt, was er öffnet: **Räume und Wallets**, nur Räume, nur Wallets oder **Nicht in Verwendung**. **Neuer Schlüsselsatz** erzeugt 12 neue Wörter (einmal angezeigt; nach PIN oder Fingerabdruck kannst du sie wieder sehen), und **12 Wörter hinzufügen** übernimmt Wörter aus einer anderen Wallet. Tippe auf einen Satz, um seine Wörter anzuzeigen, **Für Räume und Wallets verwenden**, **Umbenennen** oder **Von diesem Telefon entfernen**. **Für Räume und Wallets verwenden** stellt die Wallet auf diesen Satz um und zieht deine verschlüsselten Räume auf jedem Host auf Schlüssel aus seinen Wörtern um — jeder Raumschlüssel, den dieses Gerät lesen kann, wird zuerst umgezogen; die alten Wörter öffnen deine Räume nicht mehr, und deine anderen Geräte brauchen einmal die neuen Wörter. Jeder Schlüsselsatz öffnet seine eigenen Räume von selbst; in Neuer Raum wählt **Schlüssel aus** den Satz, den ein neuer verschlüsselter Raum nutzt. Darunter sagen die **Verschlüsselten Räume** jedes Hosts, welche Schlüsselsätze sie auf diesem Gerät öffnen (wenn keiner: **12 Wörter importieren**).

## Der technische Teil

```figure:cards
key | X25519 + ML-KEM-768 | Ein Raumschlüssel erreicht jedes Mitglied, mit beiden verpackt. Er bleibt sicher, solange einer von beiden hält, auch gegen künftige Quantencomputer.
shield | XChaCha20-Poly1305 | Jede Nachricht und Datei wird damit versiegelt. Ein verändertes Byte wird abgelehnt.
words | scrypt | Es macht aus deinen 12 Wörtern den Schlüssel, der deine Schlüssel verschließt (N = 2^15, r = 8, p = 1).
```

Die Schlüssel nutzen die geprüften noble-Bibliotheken. Die Phrase nutzt die englische BIP-39-Wortliste: 128 zufällige Bits plus eine Prüfsumme. In der Web-App liegen die Schlüssel im Speicher dieses Browsers, nicht im Schlüsselbund eines Telefons.
