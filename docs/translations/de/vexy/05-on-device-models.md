# Modelle auf diesem Gerät

Modelle auf dem Gerät laufen auf deinem Telefon, funktionieren offline und kosten pro Nachricht nichts. Sie sind kleiner als Cloud-Modelle, daher sind die Antworten einfacher.

## Modelle finden und wechseln

1. Öffne **Einstellungen** → **Modelle auf diesem Gerät**.
2. Wähle eine Art: **Assistentenmodelle** (Antworten, Umschreiben, Absicht, Übersetzung auf dem Gerät), **Spracherkennung** oder **Stimmen**. Jede Zeile zeigt das verwendete Modell und wie viele auf dem Telefon sind.
3. Gib auf der Seite der Art etwas in **Modelle suchen** ein, um eines zu finden. Bei Stimmen filtern die Sprach-Chips nach Sprache.
4. Tippe auf ein Modell, um es herunterzuladen. Tippe bei einem heruntergeladenen Modell auf **Wechseln**, um es zu nutzen.

Ein Wechsel lädt nur diese Art von Modell neu: Ein Stimmwechsel lädt das Assistentenmodell nicht neu, und du bleibst auf der Seite. Die App fragt nur vorher, wenn gerade eine Antwort mit dem aktuellen Assistentenmodell geschrieben wird, weil der Wechsel sie stoppt.

Das Modell **in Verwendung** kann nicht gelöscht werden; wechsle zuerst zu einem anderen, dann **Löschen**. Ein Modell, das das Telefon geladen hat, bleibt als heruntergeladen markiert, auch nachdem du gewechselt hast.

Downloads können mehrere hundert Megabyte groß sein. Nutze WLAN.

## Braucht einen Dev-Build

Modelle auf dem Gerät brauchen den vollständigen App-Build. In Expo Go (einer Entwicklungsvorschau) zeigen sie **Braucht einen Dev-Build**; nutze dort stattdessen einen Cloud-Anbieter.

## Wann das Gerät antwortet

Assistenten antworten auf dem Gerät, wenn **Antwortet mit** **Auf diesem Gerät** enthält, wenn nichts anderes gewählt ist und kein Anbieter für **Assistentenantworten** festgelegt ist, oder wenn der gewählte Cloud-Anbieter ausfällt und ein Modell auf dem Gerät als Nächstes dran ist.

Die Webversion hat keine Modelle auf dem Gerät: Ein Browser kann sie nicht ausführen.


## Semantische Suche auf diesem Telefon

Einstellungen → **Modelle** → **Semantische Suche** lässt Assistenten Passagen in deiner Bibliothek und deinen Dokumenten nach ihrer *Bedeutung* finden, nicht nur nach passenden Wörtern. Wähle ein Modell (MiniLM ist klein und schnell; MPNet ist genauer und größer); es wird einmal heruntergeladen, läuft auf deinem Telefon, und deine Dokumente werden im Hintergrund indiziert, sobald es bereit ist. Bis dahin funktioniert die Suche wie bisher über Wörter. Diese Modelle eignen sich am besten für Englisch.

## Jedes GGUF-Modell (llama.cpp)

Einstellungen → **Modelle auf diesem Gerät** → **GGUF-Modelle** (in der Desktop-App öffnet **Modelle auf diesem Gerät** sie
direkt) führt jedes GGUF-Modell mit llama.cpp aus — Qwen, Gemma, Llama, Phi, Mistral, die kleinen
DeepSeek-R1-Modelle und Tausende weitere von Hugging Face:

**Hier anfangen** ist der schnellste Weg: Ein Tipp wählt die Qwen3-Größe, die dieses Gerät gut schafft (0.6B bis 8B, je nach Arbeitsspeicher – ein offenes Modell, Apache-2.0, das Werkzeuge nutzt und viele Sprachen spricht), lädt die passende Datei und nimmt sie in Verwendung. Oder wähle ein anderes:

1. Durchsuche **Hugging Face** (die meistgeladenen zuerst) und öffne ein Repository: Jede Datei zeigt ihre
   Quantisierung (Q4_K_M, Q8_0…), ihre Größe und ob sie in den Speicher dieses Geräts **passt**; **Am besten hier**
   markiert die zu nehmende. Die Lizenz des Repositorys wird angezeigt — manche Modelle sind nur für nicht kommerzielle Nutzung.
2. Tippe auf eine Datei, um sie herunterzuladen. Große Dateien dauern eine Weile; ein unterbrochener Download wird fortgesetzt. In der Desktop-
   App wird jede Datei mit dem SHA-256 abgeglichen, den Hugging Face für sie angibt.
3. Tippe auf das Modell unter **Auf diesem Gerät**: Es ist **In Verwendung** — die Verbindung „Auf diesem Gerät“ antwortet
   damit, überall dort, wo das eigene Modell des Geräts genutzt wird (Ausweichlösung, verschlüsselte Räume, Assistenten mit einem
   Gerätemodell). Es lädt bei der ersten Nachricht und bleibt geladen; tippe erneut darauf, um es nicht mehr zu nutzen.

**.gguf-Datei hinzufügen** nutzt eine, die du schon hast (die Desktop-App nutzt sie dort, wo sie liegt; ein Telefon kopiert sie).
Modelle, die ein Hugging-Face-Konto und akzeptierte Bedingungen brauchen, sagen das: Lade sie auf Hugging Face herunter und
füge die Datei hinzu.

Auf einem Telefon nutzt llama.cpp die GPU, wo es kann (iPhone; Adreno-GPUs unter Android), sonst die CPU. Ein Telefon
mit 8 GB Speicher führt Modelle bis etwa 3–4 GB gut aus; die Größenzeile sagt, was zu deinem passt.

**Standardmäßig die GPU.** In der Desktop-App legt llama.cpp so viel vom Modell auf die Grafikkarte, wie
ihr Speicher fasst — Vulkan unter Windows und Linux (NVIDIA, AMD, Intel), Metal auf Macs — und den Rest auf die
CPU. Die GGUF-Seite zeigt **Läuft auf**: die GPU, die es sieht, und sobald ein Modell geladen ist, **Auf der GPU** mit
der Karte und wie viele Schichten darauf liegen. Kann die GPU nicht starten (ein alter oder defekter Treiber), antwortet
stattdessen die CPU, und die Seite sagt, warum. **Grafikkarte (GPU)** → **Aus — nur die CPU** nutzt sie nie.
Unter Linux braucht die GPU ihren Vulkan-Treiber (den von Mesa oder NVIDIA).


**llama.cpp selbst** ist in der Desktop-App enthalten. Fehlt es – etwa in einem eigenen Build –, holt die App beim ersten Start eines Modells die offizielle llama.cpp-Version für diesen Computer (Vulkan unter Windows und Linux, Metal auf Apple Silicon) aus den Releases auf GitHub, oder mit **llama.cpp für diesen Computer holen** auf der GGUF-Seite, die den Download zeigt. Intel-Macs: `brew install llama.cpp`, und die App nutzt diese Version.

**Nur Chat-Modelle.** Die GGUF-Suche von Hugging Face listet auch Sprachmodelle (Whisper, Qwen3-ASR …), Bild- und Embedding-Modelle; der Server von llama.cpp kann mit ihnen nicht antworten. Die App kennzeichnet sie (**Sprachmodell — nicht zum Chatten**) und fragt vor dem Herunterladen; die Desktop-App liest den Typ außerdem aus der Datei selbst, sodass ein bereits heruntergeladenes nie als Chat-Modell gestartet wird — das vorher genutzte Modell antwortet wieder. Für Sprache hat die App ihre eigene Spracherkennung.