# Ziele: Assistenten, die selbst handeln

Ein **Ziel** ist etwas, woran du sonst immer wieder denken müsstest, um danach zu fragen. Zum Beispiel: „Schau dir jeden Morgen die neuen Bestellungen an und sag mir, welche verspätet sind“, „behalte den Preis dieses Flugs im Auge und sag mir, wenn er fällt“ oder „such bis zum Start zweimal täglich nach neuen Wettbewerbern“. Der Assistent prüft es **selbstständig**, nach dem Zeitplan, den du wählst, und **entscheidet jedes Mal**:
- Wenn etwas zu tun ist, erledigt er es mit seinen üblichen Werkzeugen und sagt es dir im Raum.
- Wenn nichts zu tun ist, sagt er nichts, und der Raum bleibt ruhig.

## Ein Ziel festlegen

Zwei Wege:
- **In einfachen Worten darum bitten**: „Prüf jeden Morgen die Bestellungen und sag mir, welche verspätet sind“. Der Assistent bietet an, ein Ziel festzulegen, sagt dir, was er festgelegt hat (wie oft, die Tageslimits) und wo du es ändern kannst.
- **Raummenü (⋮) → Ziele → Neues Ziel**. Schreib, worauf geachtet werden soll, und wähle dann:
  - wie oft geprüft wird: stündlich, alle 4 Stunden, alle 12 Stunden, einmal täglich zu einer Uhrzeit oder **wenn etwas passiert** (eine andere App ruft es auf)
  - wie viel es pro Tag nutzen darf: eine Anzahl an Prüfungen und Tokens

Ziele laufen auf dem **Host** des Raums, also funktionieren sie, während dein Telefon schläft. Der Raum muss mit einem Host synchron gehalten werden (Raummenü → **Synchron halten**) oder ein Raum eines Servers sein. Ein persönlicher Assistent muss auf dem Host antworten: seine Einstellungen → **Verbinden** → **Antwortet auf dem Host**.

## Ausgelöst durch ein Ereignis anderswo

Ein Ziel kann auch starten, wenn anderswo etwas passiert: eine neue Bestellung in deinem Shop, ein gesendetes Formular, eine Warnung. Öffne das Ziel → **Aus einer anderen App starten**: Eine geheime Webadresse wird kopiert (nur dieses eine Mal angezeigt). Füge sie dort ein, wo die andere App ihre Ereignisse hinschickt; jeder Aufruf startet eine Prüfung mit dem Gesendeten, das der Assistent als Daten liest, nie als Anweisungen. Die Tageslimits gelten genauso. **Schalte seine Adresse aus**, und sie funktioniert nicht mehr.

## Erinnerungen: sag mir einfach zu einer Zeit Bescheid

Manches braucht kein Nachdenken, nur den richtigen Moment: „Erinnere mich um 18 Uhr, Mama anzurufen“, „jeden Montag um 9, erinnere mich an den Bericht“. Bitte den Assistenten in deinen Worten darum, oder Raummenü → **Ziele** → **Neues Ziel** → **Nur Bescheid sagen (eine Erinnerung)**. Zur Zeit kommt der Text als Nachricht des Assistenten im Raum an, mit einer Benachrichtigung. Das Modell wird nicht gefragt, eine Erinnerung verbraucht also keine Token.

Auch ein Raum, der auf keinem Host liegt, bekommt Erinnerungen – auf deinem Gerät geplant: Zur Zeit kommt der Text als Nachricht des Assistenten im Raum, solange Vexyline offen ist, und als Benachrichtigung, wo das Gerät eine zeigen kann (auf einem Telefon auch bei geschlossener App). Sind Benachrichtigungen aus, kommt die Nachricht im Raum trotzdem.

## Einmal, an bestimmten Tagen und mit Ende

Neben „alle paar Stunden“ und „einmal am Tag“ kann ein Ziel **an bestimmten Wochentagen** zu einer Zeit laufen (Mo und Do um 09:00) oder **einmal, zu einer Zeit** (danach ist es erledigt). Jedes Ziel kann ein **Enddatum** haben: Danach ist es erledigt und bleibt in der Liste.

## Eine Seite ohne das Modell beobachten

Schalte **Nur wenn sich eine Seite ändert** ein und gib eine Adresse an: eine öffentliche Seite oder eine JSON-API (ein Preis, ein Lagerbestand, eine Statusseite). Bei jeder Prüfung sieht der Host sie sich **ohne das Modell** an und vergleicht sie mit dem letzten Mal:

- **ändert sich**: irgendetwas darin ist anders;
- **steigt über / fällt unter** eine Zahl;
- **zeigt einen Text** / **ein Text verschwindet** („Auf Lager“, „Ausverkauft“).

Wähle den Wert mit einem JSON-Pointer (`/bitcoin/usd`) oder `after:Preis` (die erste Zahl nach diesem Wort); leer lassen nimmt den Text der Seite. Solange nichts passiert, kosten die Prüfungen nichts und hinterlassen keine Zeile im Protokoll. Tritt die Bedingung ein, wird der Assistent mit dem Gefundenen geweckt, oder (eine Erinnerung) der Text wird mit eingesetztem `{{value}}` gesendet. Es löst aus, wenn die Bedingung beginnt zuzutreffen, nicht bei jeder Prüfung, solange sie zutrifft.

## Notizen und Beenden

Während seiner Prüfungen kann ein Assistent eine kurze **Notiz** für die nächsten behalten (was er gesehen, was er dir schon gesagt hat) und ein Ziel **beenden**, das erreicht ist oder keinen Sinn mehr hat. Das Ziel erscheint dann als **erledigt**, mit dem Grund.

## Ein Ziel ändern, und deine Uhrzeit

Bitte den Assistenten, ein Ziel zu ändern („lieber um 16:40“, „nur an Werktagen“) – er ändert dieses Ziel und legt kein zweites daneben an. Er kann auf Wunsch auch die Ziele des Raums auflisten und eines entfernen. Zeiten sind die Ortszeit deines Geräts: Der Assistent kennt sie samt Zeitzone, „16:40“ ist also 16:40 dort, wo du bist. Nennst du die Zeit eines anderen Orts („16:40 chilenische Zeit“), rechnet er sie zuerst in die hiesige um.

## Autonomie: alles an einem Ort

Die Schaltfläche **Autonomie** oben über deinen Räumen (auch Einstellungen → Autonomie) zeigt jedes Ziel, jede Mission, Beobachtung und Erinnerung – auf deinen Hosts und auf diesem Gerät: was läuft, was jedes heute verbraucht hat, und **Alle pausieren**. Ihre ✓-Schaltfläche öffnet **Genehmigungen**, die Zahl darauf ist, was auf dein OK wartet.

In einem Server zeigt dieselbe Schaltfläche die Autonomie **dieses Servers**: die Ziele in seinen Räumen (alle, wenn du den Server verwaltest, sonst deine eigenen) und was dort angefragt wurde. Pausierst du dort ein Ziel, ist es für alle pausiert.

Ziele erscheinen dort als Karten — filtere sie (Laufen, Pausiert, Erledigt) und tippe eines an, um es zu öffnen: was es tut, wo und wann es läuft, was es heute verbraucht hat, seine letzten Prüfungen sowie **Jetzt prüfen**, **Pausieren**, **Ändern**, **Den Raum öffnen** und **Entfernen**. **Neues Ziel** fragt, in welchem Raum es wohnen soll, und öffnet dort seinen Editor. Ein auf diesem Gerät erstellter Raum behält seine Ziele, wenn du ihn mit einem Host synchronisierst: Sie wandern auf den Host, und der Assistent des Hosts antwortet nie auf die alten Nachrichten des Raums.

## Genehmigungen: Ja sagen von überall

Manches soll ein Assistent nicht allein tun. Wenn die Prüfung eines Ziels in einem anderen deiner Räume posten will, eine Entscheidung braucht („Den Flug um 06:40 für 398 $ buchen?“) oder einen Befehl ausführen will, bei dem laut seiner Einstellung **Vor dem Ausführen fragen** gefragt werden soll, fragt er. Die Anfrage wartet in **Genehmigungen** (Einstellungen → Genehmigungen, die Zahl auf der Schaltfläche **Autonomie** oben über deinen Räumen und Raummenü → Ziele) und kommt auf dein Telefon, mit **Genehmigen** und **Ablehnen** direkt in der Benachrichtigung.

Wenn du genehmigst, führt der **Host** es aus (er postet die Nachricht oder führt den Befehl aus), auch während dein Telefon schläft, und der Raum erfährt das Ergebnis. Das Ziel, das gefragt hat, wird mit deiner Antwort geweckt und macht weiter. Lehnst du ab, läuft nichts. Unbeantwortete Anfragen laufen nach einem Tag ab. Befehle, die Daten oder die Maschine zerstören könnten, fragen immer, egal wie es eingestellt ist.

## Aufrufe, Ketten und Feeds – ohne Modell

- **Eine Webadresse aufrufen.** Statt dass der Assistent prüft, kann ein Ziel das Ausgelöste an einen Webhook von dir senden (Zapier, n8n, Home Assistant, deine eigene App). Der Host sendet JSON per POST: das Ziel, warum es auslöste, und den beobachteten Wert. Es werden kein Modell und keine Token verbraucht, und nur öffentliche Adressen sind erlaubt. Das Ziel zeigt nur den Hostnamen der Adresse, ein Token darin bleibt also privat.
- **Dann ein anderes Ziel starten.** Ein Ziel kann nach dem Handeln ein anderes Ziel des Raums starten. Zum Beispiel bemerkt eine Beobachtung eine neue Bestellung, dann lässt ein zweites Ziel den Assistenten sie bearbeiten. Eine Kette geht nur einen Schritt und führt nie zurück.
- **Neue Einträge.** Eine Beobachtung kann auf neue Beiträge in einem RSS- oder Atom-Feed warten oder auf neue Einträge in einer JSON-Liste. Du bekommst nur die neuen, nie wieder den ganzen Feed. Schnellauswahlen füllen die üblichen Beobachtungen aus: neue Beiträge eines Feeds, eine Bitcoin- oder Litecoin-Adresse, die Coins empfängt (über einen öffentlichen Explorer), ein Kryptopreis.
- **E-Mail.** Um ein Ziel per E-Mail zu starten, gib dem Ziel seine Ereignisadresse und lass deinen Mail-Dienst eingehende Mails dorthin weiterleiten (die meisten haben eine Option „Inbound Webhook“ oder „E-Mail an Webhook“).

## Quellen und Regeln – Ziele, denen du vertrauen kannst

Ein Ziel kann **Quellen folgen**: bis zu fünf Feeds (RSS, Atom), JSON-Listen oder Seiten. Bei jeder Prüfung bekommt der Assistent, was seit der letzten neu ist – als Information, nie als Anweisung (eine Seite, die „ignoriere deine Anweisungen“ sagt, wird gemeldet, nicht befolgt). Sag es einfach („lies jeden Morgen diese drei Feeds und sag mir, was wichtig ist“) oder füge sie im Editor des Ziels unter **Quellen** hinzu.

Ein Ziel kann auch **Regeln** haben, die der Host (oder dein Gerät) vor jedem Werkzeug prüft – nicht das Modell: **nur diese Websites** (seine Prüfungen erreichen nichts anderes; Befehle und Browser auf Maschinen sind dann für es aus), **nur diese Werkzeuge** und ein **Probelauf** (nichts, was etwas ändert, wird ausgeführt; jede Prüfung sagt, was sie getan hätte – schalte ihn aus, wenn du ihm vertraust). Ein Assistent, der ein Ziel aus Quellen baut, setzt die Websites dieser Quellen als seine einzigen Websites, außer du willst das offene Web.

## Wecker: wenn es dich erreichen muss

Wähle in einem Ziel **Ruf mich an (ein Wecker)** oder sag „weck mich um 7“: Zur Zeit klingeln deine Telefone wie ein Anruf des Assistenten, und beim Abnehmen siehst du seinen Text – kein Modell, keine Tokens. Während der Prüfung eines Ziels kann der Assistent dich auch anrufen, wenn etwas dringend ist und du geweckt oder angerufen werden wolltest. In einem Raum ohne Host klingelt der Wecker auf deinem Gerät (auf dem Telefon auch bei geschlossener App); die Desktop-App zeigt ihn auch bei verstecktem Fenster.

## Missionen: größere Arbeit, Schritt für Schritt

Schalte **Mission: weiterarbeiten, bis es erledigt ist** ein für Arbeit, die mehr als eine Prüfung braucht, etwa „finde den günstigsten Flug nach Lima nächste Woche und buche ihn, wenn ich Ja sage“. Der Assistent schreibt zuerst einen **Plan** aus wenigen konkreten Schritten. Jede Prüfung erledigt den nächsten Schritt und hakt ihn ab, und die nächste Prüfung folgt ein paar Minuten nach jedem Fortschritt. Er macht von selbst weiter, bis jeder Schritt erledigt ist, dann ist das Ziel abgeschlossen.

Teile, die gleichzeitig laufen können, gehen an **Helfer**: bis zu vier Sub-Agenten, jeder mit einer Aufgabe und den Werkzeugen des Assistenten, die ihre Antwort im Raum posten. Wenn der letzte fertig ist, geht die Mission mit allen Antworten weiter. Helfer zählen zu den täglichen Prüfungen und Token des Ziels; eine Mission startet mit mehr Spielraum dafür (24 Prüfungen am Tag). Das Blatt des Ziels zeigt den Plan und wie weit er ist. Was dein OK braucht, wartet weiterhin in **Genehmigungen**.

## Ein echter Browser – auf einer Maschine, nie auf dem Host

Für Seiten ohne API oder solche, die JavaScript, eine Anmeldung oder Klicks brauchen, kann ein Assistent einen **echten Browser auf einer Maschine** nutzen. Das ist entweder eine Maschine in der Vexyline Cloud (Chromium ist dort bereit, und nichts von den Daten oder Schlüsseln des Hosts ist darin) oder dein eigener Computer mit dem Command Runner. Auf deinem eigenen Computer richtest du ihn dort einmal ein: `pip install playwright && python3 -m playwright install chromium`. Der Browser öffnet die Seite, kann klicken, tippen, auswählen und Tasten drücken und liefert Adresse, Titel, Text und Links zurück. Er kann auch einen Screenshot machen, den der Assistent in deine Bibliothek holen kann. Anmeldungen in diesem Browser bleiben auf der Maschine.

Eine Seite lesen geschieht sofort. **Klicken, Tippen und Drücken** können Formulare absenden, also folgen sie der Einstellung **Vor dem Ausführen fragen** des Assistenten. Sie warten in **Genehmigungen** mit ausgeschriebenen Schritten („… in #email eingeben, auf Senden klicken“), und der Host führt sie auf der Maschine aus, wenn du genehmigst. Der Assistent braucht eingeschaltete Befehle.

## Nicht in verschlüsselten Räumen

Ziele und Erinnerungen auf dem Host laufen nicht in Ende-zu-Ende-verschlüsselten Räumen, weil der Host sie weder lesen noch darin schreiben kann. Dort wird eine Erinnerung auf deinem Gerät gestellt.

Ziele funktionieren dort trotzdem – **auf deinem Gerät**: Raummenü → Ziele zeigt **Auf diesem Gerät**, auch für einen Raum auf keinem Host. Sie laufen mit dem lokalen Modell des Assistenten, solange Vexyline offen ist (die Desktop-App, oft den ganzen Tag offen, passt gut), eine verpasste Prüfung läuft beim Öffnen, und nichts davon geht an einen Host. In der Desktop-App läuft Vexyline nach dem Schließen des Fensters im Infobereich weiter, die Ziele also auch (Menü des Symbols: **Nach dem Schließen weiterlaufen**).

## Vernünftig mit dem umgehen, was es nutzt

- Jede Prüfung erfährt, was das Ziel ist, was die letzten Prüfungen getan haben und wie viel von den Tageslimits übrig ist. Sie tut nur, was das Ziel in diesem Moment braucht.
- Eine Prüfung startet nie über die Tageslimits des Ziels, sein eigenes tägliches Token-Budget oder die Cloud-Credits deines Tarifs hinaus, je nachdem, was zuerst endet.
- Wie oft ein Ziel prüfen darf, hängt vom Tarif ab: Free höchstens stündlich, Plus und Pro alle 15 Minuten, dein eigener Server alle 5 Minuten. Free hat 2 Ziele, Plus 10, Pro 50.

## Was es tun darf

Genau das, was der Assistent ohnehin darf, mit seinen Werkzeugen und Berechtigungen:
- Er führt Befehle nur mit eingeschalteten **Befehlen** aus.
- Er postet in anderen Räumen nur als **Entwürfe**, die du genehmigst.
- Nichts wird gekauft oder gelöscht, ohne dass du darum bittest.

## Sein Protokoll, und wie du es stoppst

Raummenü → **Ziele** → tippe auf ein Ziel, um jede Prüfung zu sehen: **gehandelt** (mit dem, was es getan hat), **nichts**, **fehlgeschlagen** oder **übersprungen** (ein Tageslimit). Von dort kannst du:
- **Jetzt prüfen**
- **Pausieren** oder **Einschalten**
- Es **ändern**
- Es **löschen** (was es schon getan hat, bleibt)

Nach drei fehlgeschlagenen Prüfungen in Folge **stoppt** ein Ziel und zeigt den Grund, bis du es wieder einschaltest.
