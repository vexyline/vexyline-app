# Websuche und Recherche

Assistenten können im Web suchen, Seiten lesen und mit Quellen antworten.

## Wann ein Assistent sucht

Der Assistent entscheidet selbst. Er sucht, wenn eine Frage aktuelle oder genaue Fakten braucht, bei denen er sich nicht sicher ist: Nachrichten, Preise, Daten, Personen, Produkte, Orte. Für lockeres Plaudern oder Dinge, die er gut kennt, sucht er nicht.

Bei einer größeren Frage recherchiert er schrittweise: Er sucht, liest die nützlichsten Seiten und sucht mit besseren Wörtern erneut, bis er genug hat. Während er arbeitet, zeigt die Antwort, was er gerade tut, zum Beispiel „Wird gesucht: …“ oder „example.com wird gelesen“.

## Quellen

Antworten zitieren ihre Quellen mit Nummern wie [1] oder [2] und enden mit einer Quellenliste. Um jede Seite zu sehen, die der Assistent genutzt hat, drücke lange auf die Antwort und tippe auf **Nachrichteninfo** → **Webquellen**. Tippe auf eine Quelle, um sie zu öffnen.

## Wikipedia oder das ganze Web

**Wikipedia** ist immer verfügbar, ohne Einrichtung und ohne Schlüssel. Der Assistent nutzt es für enzyklopädische Themen wie Orte, Geschichte, Wissenschaft und Personen und immer dann, wenn du ihn bittest, in Wikipedia zu suchen. Er kann einen ganzen Artikel lesen, auch in anderen Sprachausgaben („such in der spanischen Wikipedia nach …“).

Die **Websuche** deckt das ganze Internet ab: Nachrichten, Preise, Produkte und alles Aktuelle. Sie braucht eine Suchmaschine: Einstellungen → **Anbieter** → **Anbieter hinzufügen** → **Brave Search**, **Tavily** oder **SearXNG**. Stelle dann **Routing** → **Websuche** darauf ein. Bei **Vexyline Cloud** angemeldet? Dann ist die Websuche schon da: Die App fügt **Vexyline-Cloud-Suche** von selbst hinzu (Einstellungen → Anbieter) und nutzt sie, sofern du keine andere Suchmaschine gewählt hast. Es ist kein Schlüssel nötig, und Suchen zählen gegen deinen Tarif (doppelt so viele wie seine täglichen Anfragen). Auch ohne Konto: Mit „Ohne Konto ausprobieren“ und einer Verbindung fügt die App sie von selbst hinzu. Ohne Suchmaschine sagt der Assistent, dass die Websuche nicht eingerichtet ist, statt so zu tun als ob. Fällt die Suchmaschine aus, zeigt die Antwort eine Warnung.

## Recherche für einen Assistenten ausschalten

Öffne die Einstellungen des Assistenten und schalte unter **Antwortet mit** den Chip **Web** aus.

## Was Recherche braucht

Das Modell des Assistenten muss Werkzeuge unterstützen: Anthropic, OpenAI, Gemini und Groq tun das. Modelle auf dem Gerät suchen nicht. Bittest du einen Assistenten zu suchen und sein Modell kann es nicht, zeigt die Antwort eine entsprechende Warnung. Manche selbst gehosteten Modelle unterstützen ebenfalls keine Werkzeuge; der Assistent antwortet dann ohne Suche.

## SearXNG

Wenn du **SearXNG** hinzufügst, schlägt der Editor ein paar öffentliche Instanzen zum Ausprobieren vor. Tippe auf **Testsuche ausführen**, um zu sehen, ob eine funktioniert. Die meisten öffentlichen Instanzen schalten die JSON-Ausgabe ab, daher liest die App stattdessen ihre normale Ergebnisseite; manche sperren Apps ganz (sie antworten mit 403), und dann sagt der Test das. Deine eigene Instanz ist die zuverlässige Option; die öffentliche Liste findest du auf searx.space.

## DuckDuckGo und Bing ohne Schlüssel

**DuckDuckGo** und **Bing** lassen sich ohne Schlüssel als Suchmaschinen hinzufügen: Die App liest ihre einfachen Ergebnisseiten. DuckDuckGo liefert auf diese Weise meist die relevantesten Ergebnisse. Eine kurze Anfrage (ein oder zwei Wörter, etwa ein Name) wird genau so gesucht, wie sie geschrieben ist, damit eine Suchmaschine sie nicht in etwas anderes „korrigiert“, und Ergebnisse, die das Gefragte erwähnen, kommen zuerst. Beide können bei vielen Suchen hintereinander langsamer werden; füge eine weitere Suchmaschine als Ausweichlösung hinzu. Die Ergebnisseite von Google braucht JavaScript, daher wird sie nicht angeboten.

## Seiten, die JavaScript brauchen

Die App liest Seiten, ohne JavaScript auszuführen, daher liefert eine Seite, die sich erst im Browser aufbaut, fast nichts. Für manche Websites gibt es eine einfache Version, die funktioniert: **Reddit** (jeder Beitrag und jede Liste), **Wikipedia** und **GitHub**-Dateien werden stattdessen über ihre eigenen Daten gelesen. Bei allem anderen erfährt der Assistent, dass die Seite JavaScript braucht, und sucht den Inhalt auf anderem Weg, statt so zu tun, als hätte er sie gelesen.

## Seiten in der Web- und Desktop-App lesen

Ein Browser darf eine andere Website nur lesen, wenn diese es erlaubt – und fast keine tut das. Deshalb werden Seiten in der Web-App und der Desktop-App über **Vexyline Cloud** gelesen (angemeldet oder mit „Ohne Konto ausprobieren“): Die Cloud ruft die Seite von einer öffentlichen Adresse ab und reicht sie weiter. Ohne die Cloud schlägt das Lesen einer Seite dort mit einer Meldung fehl, die den Grund nennt; die Handy-App liest Seiten direkt.

## Recherche, die nicht verloren geht

Alles, was ein Assistent beim Recherchieren liest oder findet, wird sofort im Raum gespeichert — Seiten, Artikel, Suchen und die Erkenntnisse, die er notiert. Wird eine Antwort gestoppt, beginnt die nächste (mit jedem Assistenten) mit diesem Material: Sie sieht die Liste und öffnet den vollen Text eines Eintrags nur, wenn sie ihn braucht, ohne ihn erneut abzurufen. Rauminfo → **Hier gesammelt** zeigt es. Erkenntnisse bleiben 30 Tage, Seiten eine Woche, Suchen einen Tag; was erneut genutzt wird, bleibt länger.

## Recherche in Server-Räumen

In den Räumen eines Servers, wo Assistenten auf dem Host antworten, wird Recherche genauso aufbewahrt: Was eine Antwort gesucht hat, welche Seiten sie gelesen, welche Erkenntnisse sie notiert und welche Bibliothekseinträge sie geöffnet hat (diese nur als Verweis — ihr Text bleibt in der Bibliothek), merkt sich die nächste Antwort, egal welcher Assistent antwortet. **Rauminfo → Hier gesammelt** listet sie zusammen mit dem, was dieses Telefon gesammelt hat; **Leeren** entfernt beides. Auf einem Host lesen Assistenten nur öffentliche Webseiten — nie Adressen innerhalb des eigenen Netzes des Hosts.

## Rechercheschritte in Aufgaben

Jede Suche und jede gelesene Seite wird als Schritt der Aufgabe der Antwort aufbewahrt. Öffne **Bibliothek** → **Alle Aufgaben** und tippe auf die Antwort, um zu sehen, was sie gesucht und gelesen hat.
