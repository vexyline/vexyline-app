# Cloud-Anbieter und API-Schlüssel

Ein Anbieter ist ein Cloud-Dienst oder dein eigener Server, der für Assistenten antworten kann. Anbieter sind optional. Du bringst deinen eigenen API-Schlüssel mit; Vexyline verkauft keinen Zugang zu Modellen.

Unterstützte Dienste: **OpenAI**, **Anthropic**, **Groq**, **Google Gemini** und **Benutzerdefiniert / selbst gehostet** für alles, was die Chat-API von OpenAI spricht, etwa Ollama, vLLM oder LM Studio.

## Einen Anbieter hinzufügen

1. Öffne **Einstellungen** → **Anbieter**.
2. Tippe auf **Anbieter hinzufügen**.
3. Wähle unter **Dienst** den Dienst, zum Beispiel **Anthropic**.
4. Füge deinen **API-Schlüssel** ein. Den Schlüssel bekommst du auf der Website des Anbieters (bei Anthropic: die Console; bei OpenAI: die Seite mit API-Schlüsseln auf der Plattform-Website).
5. Tippe auf **Modelle abrufen**, um die Modelle zu laden, die dein Schlüssel nutzen kann, und tippe auf eines, um **Modell-ID** auszufüllen. Du kannst eine Modell-ID auch von Hand eingeben.
6. Tippe auf **Testnachricht senden**. Ein grüner Haken bedeutet, dass Schlüssel, Adresse und Modell funktionieren.
7. Tippe auf **Speichern**.

Für **Benutzerdefiniert / selbst gehostet** fülle auch die **Basis-URL** aus, zum Beispiel `http://192.168.1.20:11434/v1` für Ollama auf deinem Computer. Das Telefon muss diese Adresse erreichen können.

## Vexyline-Cloud-Modelle

Bei **Vexyline Cloud** angemeldet? Die App fügt von selbst einen Anbieter namens **Vexyline Cloud** hinzu (und **Vexyline-Cloud-Suche** für die Websuche). Hast du ihn entfernt, füge ihn wieder hinzu: **Einstellungen → Anbieter → KI-Anbieter hinzufügen** — **Vexyline Cloud** ist der erste Dienst, ohne etwas einzugeben (keine Adresse, kein Modell, kein Schlüssel): Tippe auf **Vexyline Cloud nutzen**. Noch nicht angemeldet? An derselben Stelle gibt es **Bei Vexyline Cloud anmelden**.

Er braucht keinen eigenen Schlüssel: Die App holt sich einen persönlichen Modellschlüssel von der Cloud und bewahrt ihn auf diesem Gerät auf. Er wird nur dann zum Modell für Antworten, wenn du noch keines gewählt hattest. Welche Modelle er bietet, hängt von deinem Tarif ab:

- **Free**: **Claude Haiku** 100-mal am Tag, danach kostenlose Modelle ohne Tageslimit.
- **Plus**: schnelle und kluge Modelle, Bildverständnis und Bilder, mit 2.000 **Cloud-Credits** im Monat.
- **Pro**: die stärksten Modelle, mit 8.000 Credits im Monat.

Die Nutzung wird danach gezählt, was jede Antwort **kostet** — die Wörter hinein und heraus mal dem Preis des Modells —, nicht nach der Zahl deiner Nachrichten: Eine kurze Frage an ein schnelles Modell verbraucht einen Bruchteil eines Credits; ein langes Dokument für das stärkste Modell mehr. Tarife (Einstellungen → dein Konto → Tarife) zeigt, wie viele Credits diesen Monat übrig sind. Du kannst **mehr Credits kaufen**: Sie verfallen nie, werden genutzt, wenn die des Monats aufgebraucht sind, und öffnen auch Modelle, die dein Tarif nicht enthält. Das Modell **auto** wählt das beste, das dein Tarif enthält. Anfragen gehen von der Cloud an einen externen Modellanbieter, der nie erfährt, wer du bist.

**Das Modell wählen**: Anbieter → **Vexyline Cloud** → **Modell** listet die Modelle deines Tarifs mit ihrem Preis in Credits (**Für dich gewählt** lässt die Cloud jedes Mal wählen); **Bilder** wählt das Modell, das Bilder erstellt. Modelle für Erwachseneninhalte erscheinen nur, wenn **Inhalte für Erwachsene anzeigen** auf 18+ steht. Übersetzung und Absichtserkennung nutzen das **kostenlose** Modell der Cloud, wenn nichts anderes sie übernimmt, sie kosten also keine Credits, und Spracherkennung kann das Whisper der Cloud nutzen (Einstellungen → Routing → **Spracherkennung**). Hast du die App zuerst ohne Konto genutzt? Mit der Anmeldung wird der kostenlose Schlüssel gegen den deines Kontos getauscht, sodass die Modelle deines Tarifs erscheinen.

**Mehr als ein Cloud-Modell**: Im Bereich Vexyline Cloud erstellt **Weiteres Cloud-Modell hinzufügen** einen weiteren Anbieter, der mit seinem eigenen Cloud-Modell antwortet — etwa ein starkes für den Chat und ein günstiges für die Übersetzung oder eine Ausweichlösung —, und das Routing kann jeder Aufgabe ihr eigenes geben. Alle nutzen dein eines Cloud-Konto. Modelle, die Erwachseneninhalte erstellen, lehnen jede Anfrage nach sexuellen Inhalten mit Minderjährigen ab, bevor etwas gesendet oder berechnet wird.

**Ohne Konto** („Ohne Konto ausprobieren“) nutzt die App, wenn du online bist, von selbst die Modelle und die **Websuche** der Vexyline Cloud, sodass Vexy ab deiner ersten Nachricht antwortet: **Claude Haiku** 20-mal am Tag, danach das **kostenlose Modell**, insgesamt ein paar Dutzend Fragen am Tag. Ein kostenloses Konto bekommt Haiku öfter am Tag. Deine Fragen gehen an die Vexyline Cloud und ihren Modelldienst, um beantwortet zu werden; sonst verlässt nichts das Gerät, und nichts wird unter deinem Namen gespeichert (die App sendet nur eine zufällige ID dieser Installation). Zum Beenden: Anbieter → **Vexyline Cloud (kostenlos)** → **Auf diesem Gerät nicht mehr nutzen**; die App fügt ihn nicht von selbst wieder hinzu. Ein kostenloses Konto bietet mehr.

## Einen Anbieter für Assistentenantworten nutzen

Einen Anbieter hinzuzufügen, schaltet nichts von selbst um. Wähle, wo er genutzt wird:

- **Für jeden Assistenten:** Einstellungen → Anbieter → **Routing** → **Assistentenantworten** → wähle den Anbieter.
- **Für einen Assistenten:** Öffne die Infos des Assistenten, tippe auf **Bearbeiten** (bei Vexy auf **Anbieter und Notizen ändern**) und wähle den Anbieter unter **Antwortet mit**.

Die eigene Wahl **Antwortet mit** eines Assistenten hat Vorrang vor der appweiten Einstellung **Assistentenantworten**.

## Websuchmaschinen

**Anbieter hinzufügen** listet auch Suchmaschinen: **Brave Search**, **Tavily** und **SearXNG**. Füge eine mit ihrem Schlüssel hinzu (SearXNG braucht stattdessen die Adresse deiner Instanz) und wähle sie dann unter **Routing** → **Websuche**. Ohne Suchmaschine durchsuchen Assistenten Wikipedia.

## Andere Aufgaben

**Routing** hat auch Zeilen für **Übersetzung**, **Notizen und Zusammenfassungen** (kleine Hintergrundarbeit wie das Verdichten alter Teile eines Raums) und **Embeddings (Suche)**. Jede Aufgabe ist eine Reihenfolge: Füge einen zweiten und dritten Anbieter als Ersatz hinzu — der nächste wird probiert, wenn der vorige scheitert. Aufgaben ohne Auswahl laufen auf dem Gerät; jeder Assistent kann auch eine eigene Reihenfolge haben (seine Einstellungen → Modell → Routing).

**Embeddings (Suche)** lässt die Wissenssuche Bedeutung verstehen, nicht nur Wörter. Dafür braucht es einen Anbieter, in dessen Details ein **Embedding-Modell** festgelegt ist (zum Beispiel OpenAI mit `text-embedding-3-small`). Anthropic bietet keine Embeddings an. Ohne Embedder funktioniert die Suche weiterhin über Stichwörter.

## Sprache

Ein Anbieter mit einem Sprachendpunkt kann Antworten in vielen Sprachen vorlesen. Fülle **Sprachmodell** und **Stimmen** in seinen Details aus und stelle **Routing** → **Text zu Sprache** darauf ein. Siehe die Seite über Stimmen und Sprachen.

Ist ein Text in einer anderen Sprache als die Stimme auf dem Gerät und hast du eine Stimme für diese Sprache heruntergeladen, wechselt die App von selbst zu ihr.

## Spracherkennung

Ein Anbieter mit Transkriptionsendpunkt (OpenAI `whisper-1` oder `gpt-4o-mini-transcribe`, Groq, ein Whisper-Server in deinem Netz) kann deine Stimme in Text verwandeln. Fülle **Spracherkennungsmodell** in seinen Details aus und stelle **Routing** → **Sprache zu Text** darauf ein. Der Sprachmodus nutzt ihn dann auf jedem Gerät (auch den der Vexyline Cloud): Während du sprichst, erscheinen deine Wörter alle paar Sekunden (eine lange Aufnahme wird an ihren Pausen geteilt), und wenn du aufhörst, wird das Transkript des Anbieters zu deiner Nachricht. Der Anbieter erkennt die Sprache selbst. Das **Aa** einer Sprachnachricht verwandelt sie in Text; der Globus unter dem Text übersetzt ihn (Tippen: in deine Sprache oder die nächste Übersetzung; Halten: eine andere Sprache), mit angezeigten Sprachcodes; die Übersetzung wird mit der Aufnahme aufbewahrt. Wo das Gerät keine Sprachen erkennen kann (im Web), findet der für die Übersetzung gewählte Anbieter die Sprache selbst. **Übersetzen…** im Menü einer Sprachnachricht (sichtbar, sobald sie Text hat) tut dasselbe und zeigt diese Sprache in der Blase. Damit neue Sprachnachrichten von selbst in Text verwandelt werden, schalte **Einstellungen → Räume → Sprachnachrichten transkribieren** ein (Räume, die nie selbst gewählt haben, folgen dem) oder in einem Raum **Raumeinstellungen → Sprachnachrichten → Automatisch transkribieren**; nur Nachrichten des letzten Tages werden so transkribiert.

## Kontextfenster

**Kontextfenster** in den Anbieterdetails ist, wie viel Text das Modell auf einmal lesen kann, in Tokens. Lass es leer, um die übliche Größe des Dienstes zu nutzen. Lege es für ein selbst gehostetes Modell fest, damit lange Räume passend gekürzt werden.

## Wo Schlüssel aufbewahrt werden

Schlüssel werden im Schlüsselbund des Geräts gespeichert. Der App-Zustand hält nur fest, dass ein Schlüssel existiert, nie den Schlüssel selbst. Ein Schlüssel wird nur an den Anbieter gesendet, für den er eingegeben wurde. Das Entfernen eines Anbieters löscht seinen Schlüssel vom Gerät.

## Kosten

Anfragen an einen Cloud-Anbieter rechnet dieser Anbieter über dein Konto ab. Die **Nachrichteninfo** jeder Antwort zeigt, wie viele Tokens sie verbraucht hat.

## Bilderzeugung und Sprache zu Text

Ein Anbieter, der mit einem Bildmodell (`gpt-image-2`, `dall-e-3`, einem Flux- oder
Stable-Diffusion-Modell…) oder einem Transkriptionsmodell (`gpt-4o-transcribe`,
`whisper-1`…) als Modell hinzugefügt wurde — oder mit ausgefülltem Feld **Bildmodell** / **Spracherkennungsmodell**
— kann unter **Einstellungen → Routing**
für **Bilderzeugung** oder **Sprache zu Text** gewählt werden. Jeder Dienst, der das
OpenAI-Format spricht, funktioniert genauso (ein lokaler Server oder eine Brücke vor
etwas wie ComfyUI). Ein Anbieter, der nur mit einem solchen Modell eingerichtet ist, wird
für den Chat nicht angeboten.
