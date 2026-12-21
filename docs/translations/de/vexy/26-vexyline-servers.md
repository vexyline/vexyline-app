# Vexyline-Hosts und -Server

Zwei verschiedene Dinge teilen sich ein Wort, deshalb hält die App sie auseinander:

- ein **Host** ist ein Vexyline-Backend – die Vexyline-Cloud oder `vexyline-server` auf deinem eigenen Computer. Dort synchronisieren sich deine Geräte, und dort leben Server. Hosts findest du unter **Einstellungen → Verbindungen**.
- ein **Server** ist ein geteilter Bereich mit Räumen, Personen und Rollen (wie ein Discord-Server). Server leben auf einem Host und werden unter **Räume → Hinzufügen** erstellt und betreten.

Ein Host hält deine Gespräche auf deinen Telefonen, Tablets und Computern synchron – und beherbergt geteilte Bereiche mit Räumen, vielen Personen und vielen Assistenten, Arbeit, die weiterläuft, während dein Telefon schläft, Benachrichtigungen und Anrufe. Du kannst **deinen eigenen** betreiben (zu Hause, auf einem Computer oder einem NAS) oder den gehosteten nutzen. Die App funktioniert auch ganz ohne.

## Geräte und Verbindungen

Die Einstellungen haben dafür zwei Orte:

- **Geräte** – dieses Telefon und jedes Gerät, das auf jedem Host mit dir angemeldet ist: **Dieses Telefon verknüpfen**, **Weiteres Gerät hinzufügen** (ein QR-Code zum Scannen auf dem anderen Gerät – teile ihn als Bild oder als Link) und ein Gerät **abmelden**.
- **Verbindungen** – die Hosts, die dieses Telefon nutzt: die **Vexyline-Cloud** (wenn verfügbar) und deine eigenen oder benutzerdefinierten Hosts, jeweils mit Status (verbunden, offline – neuer Versuch). Mehrere gleichzeitig sind kein Problem. Tippe auf einen für **Meine Bibliothek synchronisieren**, E-Mail, **Neu verbinden**, **Trennen**.

## Einen Host verknüpfen

Einstellungen → **Geräte und Verbindungen** (unter Intelligenz) → **Verbindungen** → **Host verknüpfen**. Tippe auf die **Kamera**, um den QR-Code zu scannen, den dein Host zeigt, oder füge seinen Link ein. Ein Tipp auf ein Feld öffnet das Fenster in voller Höhe.

Verknüpfst du **denselben Host erneut** vom selben Telefon, wird das Gerät dieses Telefons wieder angemeldet – es kommt nie eine zweite Kopie des Telefons zu deinen Geräten hinzu. **Trennen** meldet das Gerät dieses Telefons auf dem Host ab. Solange ein Host nicht erreichbar ist, bietet Geräte **Erneut versuchen** statt *Weiteres Gerät hinzufügen*.

Die QR-Felder (eine Einladung, ein neues Gerät) haben drei runde Buttons: **Kopieren**, **Link teilen** und **Bild teilen**.

- **Kopplungslink** (empfohlen): Der Host gibt einen Link aus, der mit `vexyline://pair?` beginnt (und einen QR-Code in seinem Fenster). Füge ihn ein. Das erste Telefon, das ihn nutzt, wird **Eigentümer** des Servers; du kannst ein Handle, einen Namen und ein Passwort wählen, um dich später von anderen Geräten anzumelden (alles optional). Ein Link funktioniert nur einmal und nur eine Weile.
- **Adresse und Passwort**: für ein Konto, das schon ein Passwort hat – gib die Adresse des Servers ein (zum Beispiel `192.168.1.20:7480`), dein Handle und dein Passwort.

Die App prüft, dass der Link zu dem Server führt, der ihn erstellt hat; ein Link, der woandershin zeigt, wird abgelehnt, bevor irgendetwas gesendet wird.

## Deine Geräte

Einstellungen → **Geräte**: für jeden Server deine Geräte darauf, **Weiteres Gerät hinzufügen** (ein Einmal-Link, 10 Minuten gültig – öffne ihn auf dem anderen Gerät) und ein Gerät **abmelden** (es verliert sofort den Zugriff). Vexyline Cloud steht zuerst. Tippe auf ein Gerät für seine Details – sein System, den Browser oder die App, die es nutzt, seine letzte Adresse und sein Land (eine Flagge neben dem Namen), wann es sich angemeldet hat, wann es zuletzt gesehen wurde, ob Benachrichtigungen es erreichen –, und **Alle anderen Geräte abmelden** entfernt jedes Gerät außer diesem (ein Ladekreis läuft, bis es fertig ist). In der Web-App heißt dieses Gerät „dieser Browser“. Einstellungen → **Verbindungen** → ein Server: **Neu verbinden**, **Aktuelle Sitzungen** (die Geräte, die nur bei diesem Host angemeldet sind) und **Trennen** (dieses Telefon meldet sich ab; auf dem Server wird nichts gelöscht).

**Von einem Host abgemeldet** (er zeigt *Abgemeldet*, oder dieses Gerät wurde von einem anderen abgemeldet): Öffne ihn unter Einstellungen → Verbindungen – dort sind ein Passwortfeld und **Erneut anmelden**. Derselbe Host und dasselbe Konto kommen mit allem auf diesem Gerät zurück; kein Trennen und neu Verknüpfen nötig.

## Der QR-Code deines Hosts, jederzeit

Tippe in dem Fenster, in dem `vexyline-server` läuft, `link` ein und drücke Enter: Es zeigt einen QR-Code (und einen Link, 10 Minuten gültig, einmalig), der dem Konto des Eigentümers ein Gerät hinzufügt; `link <handle>` macht das für ein anderes Konto.

## Der eigene Server deiner Organisation

Organisationen können Vexyline mit einer Self-Hosting-Lizenz auf ihren eigenen Servern betreiben: Alles bleibt auf ihren Maschinen, und die App funktioniert genauso. Betreibt dein Team einen, melde dich mit **Anderen Server verwenden** an und gib seine Adresse ein (zum Beispiel `https://cloud.example.com`), oder scanne den QR-Code, den dein Team teilt. Um eine Lizenz für deine Organisation zu bekommen, nutze das Formular **Vexyline für deine Organisation** im Hilfe-Center. Ein Server ohne Lizenz läuft als Testversion für bis zu 5 Konten.

## Einen Raum synchron halten

In einem Raum: **⋮ → Synchron halten…**. Der Raum und sein Verlauf gehen an deinen Server (älteste zuerst), und von da an bleibt alles mit deinen anderen Geräten im Takt: neue Nachrichten, Bearbeitungen, Löschungen und der Name des Raums. Ein Raum, den du auf einem anderen synchronisierten Gerät beginnst, erscheint hier von selbst; löschst du einen synchronisierten Raum, wird er auch auf deinen anderen Geräten gelöscht. **⋮ → Synchronisiert mit … – stoppen** beendet das (der Server behält seine Kopie). Offline geschriebene Nachrichten gehen raus, sobald der Server wieder erreichbar ist, der Reihe nach, nie doppelt.

Fotos, Videos und Aufnahmen gehen mit ihren Nachrichten: Jede Datei wird einmal gesendet und auf deinen anderen Geräten heruntergeladen, wenn die Nachricht ankommt.

## Deine Bibliothek synchronisieren

Einstellungen → **Verbindungen** → ein Host → **Meine Bibliothek synchronisieren**. Wähle, was dieser Host behält: Dokumente und Notizen, Fotos und Aufnahmen, Apps, Workflows, Projekte (mit ihren Dateien), deine Assistenten – und alle Ordner oder nur einige. Der Host speichert, was du synchronisierst, und wer ihn betreibt, kann es lesen; synchronisiere also nur, was du dort aufbewahren willst. Das Senden läuft als Aufgabe, der du unter **Aufgaben** folgen kannst. Deine Einträge, Ordner, Fotos und Aufnahmen gehen an den Server und bleiben auf jedem Gerät, auf dem es eingeschaltet ist, im Takt: neue Einträge, Änderungen, Umbenennungen, Löschungen. Wurde derselbe Eintrag auf zwei Geräten geändert, bevor sie aufholen konnten, bleiben beide Versionen erhalten – die andere erscheint als „… (Konfliktkopie)“, und du behältst die, die du willst. Projekte (Arbeitsbereiche, Apps aus Dateien) synchronisieren mit ihren Dateien: Eine geänderte Datei geht einen Moment nach dem Speichern hoch und kommt auf deinen anderen Geräten an.

**Löschen ist endgültig.** Ein Eintrag, den du löschst, verlässt auch den Host, auf jedem Gerät, und nichts davon bleibt dort. Nur was du löschst, wird auf dem Host gelöscht: Verlassen viele Einträge ein Gerät auf einmal von selbst (ein Update, ein anderer Tab, der eine ältere Kopie speichert), behält der Host sie und schickt sie zurück. Eine offline vorgenommene Löschung wird gesendet, wenn der Host wieder da ist.

**Die Bibliothek eines Servers** gehört allen: Ein Eintrag verlässt sie nur, wenn ihn dort jemand absichtlich löscht – nie, weil er ein Gerät verlassen hat (Abmelden, ein geleerter Browser). Einen Eintrag aus der Bibliothek eines Servers zu löschen ist **endgültig**: Er verschwindet für jedes Mitglied, und nichts davon bleibt auf dem Host; deshalb fragt die App zuerst und sagt das. Nur Mitglieder, die die Bibliothek ändern dürfen, können löschen. Löschst du einen Arbeitsbereich, der als Projekt online läuft, läuft das Projekt mit seinen Daten weiter, kann aber aus diesen Dateien nicht mehr aktualisiert oder neu gestartet werden.

## E-Mail und vergessenes Passwort

Dein Profil (tippe in den Einstellungen auf deinen Namen) → **Kontoeinstellungen**, eine Seite mit deiner E-Mail und deinem Passwort (und bei Vexyline Cloud deinem Konto auf vexyline.com und **Mein Konto löschen**). Das Profil selbst zeigt unter deiner Bio die Cloud-Zeile (verbunden, deine Server dort, ob deine Bibliothek synchronisiert) und drei Buttons: **Kontoeinstellungen**, **Tarif und Credits**, **Synchronisierung und Geräte**. Die Adresse wird immer verborgen angezeigt (`al•••@ex•••.com`) – die App zeigt sie nie vollständig.

- **Passwort ändern**: dein aktuelles Passwort, dann zweimal das neue. Deine anderen Geräte melden sich neu an; dieses bleibt angemeldet.
- **E-Mail-Adresse hinzufügen / ändern**: die neue Adresse und dein Passwort. Ein Code geht an die neue Adresse – und, wenn du schon eine bestätigte Adresse hast, einer auch an die alte. Die Adresse ändert sich erst, wenn beide Codes eingegeben sind, sodass niemand, der nur dein Telefon in der Hand hat, dein Konto verschieben kann.
- **Bestätigen**: Eine noch nicht bestätigte Adresse zeigt **E-Mail bestätigen** in den Kontoeinstellungen – ein Code geht an diese Adresse (die App zeigt sie weiterhin verborgen); gib ihn ein, und die Adresse ist bestätigt.
- Eine E-Mail-Adresse gehört zu einem Konto. Du kannst dich mit deinem @Handle oder deiner Adresse anmelden.
- **Passwort vergessen?** (beim Anmelden) schickt einen Code an deine Adresse – auch an eine, die du nie bestätigt hast –, um ein neues festzulegen; danach meldet sich jedes Gerät neu an.

E-Mails kommen in der Sprache deiner App. Ein Server, den du zu Hause betreibst, legt E-Mails in einem Ordner ab, es sei denn, sein Eigentümer verbindet einen Maildienst.

## Server: Räume mit anderen Leuten

Ein **Server** ist ein geteilter Bereich – dein Team, deine Familie oder deine Klasse – mit eigenen Räumen, Mitgliedern und Berechtigungen. Er lebt auf einem verknüpften Host (deinem zu Hause oder dem gehosteten).

- **Einen erstellen**: Tippe auf dem Bildschirm Räume auf **Hinzufügen** (die erste Blase der oberen Leiste) → **Server erstellen**. Ein eigener Bildschirm: ein Name, wofür er ist, ein Bild (optional) und – bei mehr als einem verknüpften Host – auf welchem Host er lebt. Er beginnt mit einem Raum namens *general*, und du bist sein **Eigentümer** (du darfst alles).
- **Beitreten**: Räume → **Hinzufügen** → **Server beitreten** öffnet *Einem Server beitreten*: Der Einladungslink wird aus der Zwischenablage eingefügt (oder scanne seinen QR-Code mit dem Kamera-Button). Der Kopplungslink eines Hosts ist keine Einladung – das wird gesagt. Bist du neu auf diesem Host, wähle ein Handle und ein Passwort: Dein Konto dort wird durch die Einladung angelegt. Dein Telefon muss diesen Server erreichen (dasselbe WLAN, ein VPN wie Tailscale oder eine öffentliche Adresse – frag, wer ihn betreibt).
- **Seine Räume** erscheinen in der Raumliste; tippe auf die Blase des Servers in der oberen Leiste, um nur sie zu sehen. Nachrichten anderer zeigen deren Namen.
- **Neuer Raum**: Mit ausgewähltem Server tippe auf das runde **+** – derselbe Bildschirm Neuer Raum wie immer, im Server erstellt, mit Auswahl eines **Bereichs** (braucht das Recht, Räume zu verwalten).
- **Bereiche** gruppieren die Räume eines Servers (wie Ordner): Im Server öffnet **Hinzufügen** → **Bereich erstellen** einen eigenen Bildschirm (braucht das Recht, Räume zu verwalten). Bereiche stehen in der oberen Leiste nach den Mitgliedern; tippe auf einen, um nur seine Räume zu sehen, tippe erneut für alle. Ist ein Bereich offen, kommt ein neuer Raum hinein.
- **Eine Person** – ein Mitglied, ein Kontakt oder jemand, der in einem Raum geschrieben hat: Tippe darauf für EIN Profilfenster: ihr Name, ihr **@Handle** (zum Kopieren tippen), der Host ihres Kontos, wann sie beigetreten ist, ihre **Rollen** (wer Rollen vergeben darf, tippt, um eine zu geben oder zurückzunehmen). **⋮** in der Kopfzeile: als **Kontakt** hinzufügen oder entfernen, **Benachrichtigungen**, **Blockieren** (du siehst ihre Nachrichten nicht mehr) und für die, die es dürfen, **Vom Server entfernen** (Kick) oder **Sperren** (sie kann nicht zurückkommen, auch nicht mit Einladung).
- **Benachrichtigungen** für eine Person oder einen Server: ein Schalter, dann **Stummschalten für…** – ein Regler von 15 Minuten über Stunden, Tage und Wochen bis **für immer**; während die Zeit abläuft, wandert der Regler mit zurück.
- **Bereiche** haben **#** als Symbol. Tippe auf einen, und die Kopfzeile zeigt ihn; sein **⋮** hat **Bereich bearbeiten** (Name, Beschreibung und **Standard-Assistenten**), **Neuer Raum** und **Link kopieren**.
- **Ein Assistent** in der oberen Leiste des Servers: Tippe darauf, um die Räume zu sehen, in denen er ist; **+** erstellt einen neuen Raum, in dem er schon ist. Beim Hinzufügen eines Assistenten zu einem Serverraum werden nur die Assistenten des Servers angeboten.
- **Die Serverinfo**: Tippe auf Bild und Namen in der Kopfzeile – ein Fenster mit eigener Kopfzeile (Benachrichtigungen dort), Beschreibung, Mitgliedern, Räumen und Bereichen und dem Host, auf dem er lebt. Eigentümer bearbeiten dort direkt den Namen, die Beschreibung, das **Bild** (darauf tippen), das **#Handle** des Servers und **Jeder mit dem Link kann beitreten**; **Beitrittslink kopieren** kopiert `vexyline://join?…` für Leute auf demselben Host.
- **Rauminfo** in einem Server listet die **Personen, die dort geschrieben haben** (keine Assistenten), zwanzig auf einmal mit **Mehr anzeigen**.

### Live-Nachrichten, Tippen und Hinweise

Nachrichten anderer kommen **an, sobald sie gesendet werden** (der Host schickt sie), und während jemand tippt, sagt eine Zeile unter dem Gespräch **… tippt**. Ist die App nicht in diesem Gespräch, zeigt eine **Telefonbenachrichtigung** die Nachricht (tippe darauf, um den Raum zu öffnen) – es sei denn, diese Person oder dieser Server ist stummgeschaltet oder die Person blockiert.

### Wer dich erreichen kann, und blockierte Personen

**Einstellungen → Bedienungshilfen → Wer mich erreichen kann** legt für dein Konto auf jedem Host fest (Vexyline Cloud zuerst), wer **dir schreiben und dich in Räume einladen** darf (eine erste Nachricht startet einen Raum, daher ist es dieselbe Regel) und wer **dich anrufen** darf: Alle, Meine Kontakte oder Niemand. Der Host setzt das durch; wen du nicht zulässt, erfährt nur, dass du auf diesem Weg nicht erreichbar bist. Deine **Kontakte** und die Personen, die du **blockierst**, werden in deinem Konto gespeichert, sodass jedes deiner Geräte dieselbe Liste hat – **Einstellungen → Sicherheit und Datenschutz → Blockierte Personen** zeigt sie und hebt Blockierungen auf.

**Abmelden** (Einstellungen → **Abmelden**) meldet dieses Gerät auch von deinen Hosts ab: Die Räume, Bibliothekseinträge und Kontakte aus deinem Konto verlassen dieses Gerät, mit ihren Nachrichten (Anmelden bringt sie zurück), während auf diesem Gerät erstellte Räume bleiben, nicht mehr synchronisiert. Ein Gerät, das du von einem anderen Gerät aus abmeldest, tut dasselbe, sobald es erfährt, dass es abgemeldet wurde. **Von Vexyline Cloud abmelden** oder **Von** deinem eigenen Server **abmelden** (die letzte Zeile der Einstellungen, wenn du dich über **Anderen Server verwenden** angemeldet hast) und einen Host **trennen** (Einstellungen → Verbindungen) tun dasselbe für diesen einen Host: Was von ihm kam, verlässt dieses Gerät, was hier erstellt wurde, bleibt.

**Bei geschlossener App** sendet dein Host die Benachrichtigung selbst (über den Push-Dienst des Telefons): Jeder verknüpfte Host erfährt beim Verbinden die Push-Adresse dieses Telefons. Was du stummgeschaltet hast, wen du blockiert hast, **Nur wenn ich erwähnt werde** und **Nachrichtentext anzeigen** (das Benachrichtigungsfenster eines Servers) werden auch dem Host mitgeteilt, sodass er diese nie pusht. Eine Antwort, die dein Assistent auf dem Host fertigstellt, während du weg bist, klingelt ebenfalls.

### Assistenten, die auf deinem Host antworten

Ein Assistent kann **auf deinem Host** antworten statt auf diesem Telefon – so antwortet er in deinen synchronisierten Räumen und in Servern, **während dein Telefon schläft**. Öffne den Assistenten → Tab **Modell** → **Antwortet auf** → **Mein Host**. Er antwortet dort mit dem, was **Antwortet mit** sagt (sein erster Anbieter und sein Modell) – sein Schlüssel wird von diesem Telefon aus für den Host versiegelt; sonst ist nichts auszufüllen. Optional **Tokens pro Tag** – sind sie verbraucht, pausiert er bis morgen und sagt es dir. **Heute: … Tokens** zeigt, was er verbraucht hat. Seine Anweisungen folgen seinen Änderungen von selbst.

**Server laufen über den Host**: Fügst du einen deiner Assistenten zu einem Server hinzu, gehen seine Anweisungen und sein Modell an den Host des Servers, sodass **jeder dort ihn fragen kann**, ob dein Telefon wach ist oder nicht (ein Assistent, dessen erstes Modell auf diesem Telefon läuft, antwortet weiter von hier). In den Räumen eines Servers können nur die Assistenten dieses Servers gefragt werden, und ein getipptes @Handle bleibt in der Nachricht.

Auf dem Host arbeitet er mit der **Bibliothek des Servers** wie auf einem Telefon: Er listet und liest Einträge (die Ordner, die er nutzen darf) und legt Ergebnisse dort ab – in einem passenden Ordner – statt in der eigenen Bibliothek von jemandem. Auf einem Telefon genauso: Was ein Assistent in einem Serverraum erstellt (Dokumente, Apps), kommt in die Bibliothek des Servers, und er kann Dinge in bestehende Ordner legen.

Wo er antwortet: in einem Raum, in dem er der **einzige Assistent** ist, auf jede Nachricht; überall sonst, wenn jemand ihn **@erwähnt**. Seine Antwort wächst im Raum, während sie geschrieben wird, und er kann eine **Benachrichtigung** senden, wenn etwas Aufmerksamkeit braucht (an alle im Raum oder nur an dich). In einem Server sagt der Assistenten-Bildschirm des Servers, wo jeder antwortet.

### Schlüssel auf dem Host – wie sie aufbewahrt werden

Einstellungen → Verbindungen → der Host → **Schlüssel auf dem Host** (die eigenen Schlüssel eines Servers: sein Assistenten-Bildschirm → **Schlüssel auf dem Host**, für Leute, die Assistenten verwalten). Ein Schlüssel:

- geht **einmal** an den Host und wird **nie wieder angezeigt** – nicht dir, niemandem; die Liste zeigt seinen Namen, seine letzten vier Zeichen und wann er zuletzt benutzt wurde;
- wird auf dem Host mit dessen **Hauptschlüssel** **verschlüsselt**, der nicht in der Datenbank des Hosts liegt (eine beim ersten Start erzeugte Datei oder aus dem Secrets-Manager des Hosts) – eine kopierte Datenbank oder ein Backup enthält keinen nutzbaren Schlüssel;
- wird nur **für den einen Modellaufruf** geöffnet, der ihn braucht, im Host-Programm; der Coding-Worker und jeder Befehl, den er ausführt, **sehen ihn nie** (der Host macht die Modellaufrufe für sie).

Was niemand ehrlich versprechen kann: Die Maschine, die den Anbieter aufruft, hält den Schlüssel während des Aufrufs im Speicher. Auf **deinem eigenen Host** gehört diese Maschine dir. Auf einem Server, den **jemand anderes betreibt**, nutze einen Schlüssel mit **Ausgabenlimit** – oder lass den Assistenten auf deinem Telefon antworten.

### Arbeit auf deinem Host

**Aufgaben** ist eine Liste: was auf diesem Telefon läuft und was auf deinen Hosts läuft, in denselben Zeilen – die Aufgabe eines Hosts hat eine kleine **Host-Markierung** an ihrem Ring und den Namen des Hosts in ihrer Zeile, mit **Abbrechen**, solange sie läuft. Die Antworten eines Assistenten, der **wie eine Person** antwortet, werden nicht aufgeführt. Damit an einem Projekt gearbeitet wird, während dein Telefon schläft, bitte in einem Raum einen Assistenten, der auf deinem Host antwortet – er ändert die Dateien des Projekts dort, und sie kommen zurück ins Projekt (der Host braucht seinen eingeschalteten Worker – `--agent-worker`).

Tippe auf eine Aufgabe, um sie **live** zu öffnen: ein kleines schwarzes Terminal mit jedem Schritt, jeder Datei und jedem Satz, während es passiert, und einem roten Button zum Stoppen. Hält eine Aufgabe an, weil sie etwas von dir braucht, bekommst du eine Benachrichtigung (**Aufgabe braucht dich**), die Aufgabe wird als **Braucht dich** markiert, und ihre Frage ist die letzte Zeile – tippe die Antwort dort ein, und die Aufgabe läuft weiter.

**Ein Spiel bauen.** Ein Bevy-Spielprojekt hat **⋯ → Bauen**. Das Fenster listet jeden verknüpften Host und jeden verbundenen Computer (Command Runner) und sagt, warum einer nicht bauen kann – auf einem gehosteten Dienst wie der Vexyline-Cloud ist Bauen eine **Premium**-Funktion; auf deinem eigenen Host braucht es den Coding-Worker. Wähle **Release** (klein und schnell) oder **Debug** (schneller gebaut). Auf einem Host läuft der Build im Hintergrund, und du bekommst eine Benachrichtigung; auf einem Computer verfolgt das Fenster ihn Schritt für Schritt, und das Spiel – samt großer .wasm – kommt zurück ins Projekt, spielbereit. Ein Assistent kann dasselbe mit seinem Werkzeug **build_game** tun. Ist das Spiel größer geworden als das, was auf Telefone synchronisiert wird (das Limit des Hosts oder Tarifs), zeigt die Spielseite **Gebaut – zu groß**, mit dem, was gekürzt werden sollte; ein nie gebautes Spiel sagt stattdessen das.

### Links, die die App öffnen

`vexyline://pair…` (einen Host verknüpfen), `vexyline://invite…` (eine Einladung) und `vexyline://join…` (ein offener Server) öffnen die App im richtigen Fenster, schon ausgefüllt.

### Handles und Erwähnungen

Personen haben **@Handles**; Server und Bereiche haben **#Handles**. Tippe in einer Nachricht **@** für Personen oder **#** für Bereiche und Server – Vorschläge erscheinen (in einem Server zuerst seine Bereiche, dann Server auf demselben Host). Tippe auf eine Erwähnung in einer Nachricht, um diese Person, diesen Bereich oder Server zu öffnen; ein Server, in dem du nicht bist, bietet **Beitreten** an, wenn er für alle offen ist. Beitreten geht auch per Handle: Räume → **Hinzufügen** → **Server beitreten** nimmt `#handle`. Jeder Server hat ein #Handle – ein neuer bekommt es aus seinem Namen (`Design Team` → `#design-team`), und früher erstellte Server haben auch eins bekommen; Eigentümer können es ändern, aber nicht entfernen. Tippe in der Serverinfo darauf, um es zu kopieren (ein ✓ erscheint). Eine lange Beschreibung öffnet sich mit **Mehr anzeigen**.

Die Anbieter eines Servers (Servereinstellungen → Anbieter der Assistenten) bieten auf einem Server der Cloud zuerst **Vexyline Cloud** an: ihre Modelle, ohne etwas einzutippen – was die Assistenten des Servers nutzen, wird aus Tarif und Credits des Mitglieds bezahlt, das ihn hinzugefügt hat. Ein Assistent von dir, der mit Vexyline Cloud antwortet, kann auch auf dem Host antworten („Antwortet auf“: Vexyline Cloud zuerst); der Host nutzt für dich seinen eigenen Schlüssel, sodass ein Neustart der App ihn nie kaputt macht.

### Standard-Assistenten

Einstellungen → **Assistenten** (im Servermodus) listet die Assistenten des Servers mit einem Schalter **Standard**: Standard-Assistenten werden jedem neuen Raum hinzugefügt. Ein Bereich hat eigene Standards – gewählt bei **Bereich erstellen**, geändert unter **Bereich bearbeiten** (**Speichern** ist oben). Tippe auf einen Assistenten für sein Fenster: welche **Ordner** der Serverbibliothek er lesen darf (alle oder ausgewählte) und **Vom Server entfernen**.

### Einladen

Alles steckt in EINEM Fenster: im Server **Hinzufügen** in der oberen Leiste (oder **+** bei *Mitglieder und Einladungen*), mit **‹** zurück:

- **Assistenten einladen** – einen deiner eigenen (durchsuche die Liste); er erscheint in der oberen Leiste des Servers und bei *Mitglieder und Einladungen*. Die Geräte seines Eigentümers antworten für ihn. Braucht das Recht, Assistenten hinzuzufügen.
- **Kontakt einladen** – Leute, die du **auf demselben Host** kennst (deine Kontakte dort und Leute aus deinen anderen Servern dort); sie werden sofort hinzugefügt.
- **Einladungslink** – ein **7-Tage**-Link mit seinem QR-Code (**Neuer Link** erstellt einen weiteren) oder der **Dauerhafte** Link des Servers: Er läuft nie ab, zeigt jedes Mal denselben Link, und **Dauerhaften Link ersetzen** erstellt einen neuen, falls er bei den falschen Leuten gelandet ist. 7-Tage-Links lassen sich daneben weiterhin erstellen. Nur Leute mit dem Recht einzuladen sehen das.

### Kontakte

Räume → **Hinzufügen** → **Kontakt hinzufügen**: Mit einem verknüpften Host (der Vexyline-Cloud oder deinem eigenen) tippst du dort das **@Handle** ein. Ein Kontakt gehört zu diesem Host (ein Konto gilt pro Host) und ist jemand, den du zu deinen Servern darauf hinzufügen kannst.

Das Fenster einer Person (tippe irgendwo auf ihren Avatar) hat **Nachricht**, eine **Glocke** (ihre Benachrichtigungen: eine Weile stummschalten oder bis du sie wieder einschaltest) und einen **Person +**-Button, der sie zu deinen Kontakten hinzufügt; danach zeigt er einen Haken, und erneutes Tippen entfernt sie (nach Bestätigung). Eine stummgeschaltete Person hat neben ihrem Namen eine kleine Stumm-Markierung. Jedes Fenster lässt sich an seinem oberen Teil nach unten ziehen, nicht nur am Griff.

### Wie ein Server aussieht

Ein Server hat einen Avatar und ein **Kopfbild** (⋯ in seiner Info → **Server bearbeiten** → **Kopfbild hinzufügen**; es wird vor dem Hochladen auf dem Telefon verkleinert). Sein Infofenster zeigt sie, sein #Handle und seine Beschreibung; **⋯** enthält Bearbeiten, Benachrichtigungen, Mitglieder und Einladungen und den Beitrittslink. Bereiche haben ein **Symbol und eine Farbe** (Vorgaben oder der letzte Kreis für jede Farbe). Dein eigenes Bild und deine Farbe (Einstellungen → das Feld oben → **⋯**) gehen auch an deine Hosts, sodass die Leute in deinen Servern sie sehen; Kopfbild und Farbe eines Assistenten reisen mit ihm in Server.

### Servereinstellungen

Im Servermodus zeigen die Einstellungen nur den Server, in denselben Gruppen wie deine eigenen Einstellungen:

- **Dein Profil** – das Feld oben: dein Konto auf dem Host des Servers (der Vexyline-Cloud oder deinem eigenen), deine Rollen und was du dort darfst. (Außerhalb von Servern zeigt dasselbe Feld dich auf diesem Telefon und dein Konto auf jedem verknüpften Host.) Tippe in deinem Profil auf deinen Namen, um ihn direkt zu ändern, und auf die Zeile darunter, um ein paar Worte über dich zu schreiben (eine Bio, auf Vexyline Cloud); andere sehen sie auf deinem Profil, mit der PRO-/PLUS-Markierung deines Tarifs.
- **Server** – **Serverinfo** (Avatar, Name und Beschreibung, für die, die ihn verwalten) und **Benachrichtigungen** (den ganzen Server stummschalten).
- **Personen** – **Mitglieder und Einladungen**: **Alle Mitglieder** (suchen, auf eines tippen für sein Fenster; **⋮** in einer Zeile zum Entfernen oder Sperren), **Gesperrte Nutzer** (die Gesperrten, mit **Entsperren**) und die offenen **Einladungslinks** (**Widerrufen** – ein Ladekreis läuft beim Widerrufen). **+** öffnet das Einladungsfenster. **Rollen und Berechtigungen**: **@everyone** (was jedes Mitglied darf) und die **Rollen** – **Neue Rolle** (ein Name, eine Farbe, ihre Berechtigungen, gruppiert: Räume und Nachrichten, Personen, Assistenten, Bibliothek und Arbeit, Anrufe und Administrator – nur die Berechtigungen, die heute tatsächlich geprüft werden, werden gezeigt), tippe auf eine, um sie zu ändern oder zu **löschen**. Rollen vergibst du im Fenster eines Mitglieds. Niemand vergibt mehr, als er selbst hat; der Eigentümer hat alles.
- **Intelligenz** – **Assistenten** (siehe *Standard-Assistenten*; für die, die sie verwalten, enthält sein Teil **Intelligenz** die Anbieter, das Routing und die MCP-Server des Servers, siehe unten) und **Skills** für die Räume dieses Servers.
- **Sicherheit und Datenschutz** – **Geheimnisse** (für die, die Assistenten verwalten) und **Bedienungshilfen** (für wen der Server ist).
- **Server verlassen**, oder für den Eigentümer **Server löschen**.

Der Hinzufügen-Kreis in der Leiste und das **+** der Bibliothek erscheinen nur, wenn du dort etwas hinzufügen darfst.

Die Intelligenz-Seiten des Servers (Assistenten → Intelligenz):

- **Anbieter**: womit seine Assistenten antworten – ein Name, OpenAI-kompatibel oder Anthropic, seine Adresse, sein **Schlüssel** (direkt im Formular eingegeben: Er wird als eines der Geheimnisse des Servers gespeichert, an diese Adresse gebunden) und seine Modelle. **Von diesem Telefon** holt einen deiner Anbieter, samt Schlüssel.
- **Routing**: die Reihenfolge, in der Anbieter für Assistenten mit „Routing des Servers“ antworten – scheitert einer, bevor er ein Wort schreibt (ausgefallen, kein Guthaben), antwortet der nächste. Und ob Mitglieder standardmäßig ihren eigenen Anbieter nutzen dürfen.
- **MCP-Server**: Werkzeuge anderer Dienste, die die Assistenten des Servers auf dem Host nutzen dürfen – eine Adresse, ein Token (im Formular eingegeben, als an diese Adresse gebundenes Geheimnis gespeichert) und welche seiner Werkzeuge erlaubt sind. **Von diesem Telefon** holt einen deiner eigenen.

**Geheimnisse** (Sicherheit und Datenschutz): die Schlüssel und Tokens des Servers. Einmal gespeichert, werden sie nie wieder angezeigt – auch dir nicht. Jedes wird mit **Wohin es gesendet werden darf** gespeichert – den Adressen (eine pro Zeile, z. B. `https://api.openai.com`), an die es je gehen darf; die Liste zeigt sie. Ein Anbieter, ein MCP-Server oder ein Assistent kann es nur an diesen Adressen nutzen: Niemand sonst, der den Server verwaltet, kann es auf seine eigenen richten. **Von diesem Telefon** holt deine Anbieterschlüssel und Geheimnisse (und fragt, wohin sie gesendet werden dürfen). Jedes verlässt das Telefon **versiegelt mit dem eigenen Schlüssel des Hosts**, mit eingesiegelten Adressen: Nur dieser Host kann es öffnen, und die Adressen können unterwegs nicht geändert werden (die Seite zeigt den Fingerabdruck des Host-Schlüssels; der Host gibt beim Start denselben aus). Um einen Schlüssel woanders zu nutzen, speichere ihn erneut mit der neuen Adresse.

### Einen Server per Bitte einrichten

Schreib in einem Raum deines Servers, was du brauchst, zum Beispiel „richte diesen Server für einen Shop mit einem Support-Bereich ein“. Deine Hilfe liest zuerst den Server, legt dann Bereiche, Räume und Rollen an, fügt deine eigenen Helfer hinzu und setzt sie in Räume. Sie tut nur, was du selbst tun könntest, und nur für deine eigenen Nachrichten. Sie legt nie einen zweiten Bereich oder Raum mit demselben Namen an. Rollen, die sie anlegt, enthalten nie Administrator, Server verwalten oder Rollen verwalten: Die vergibst du selbst.

### Anbieter, Routing und MCP-Server des Servers

Es sind **dieselben Bildschirme** wie in deinen eigenen Einstellungen, für den Server: **Anbieter** (KI-Anbieter – OpenAI, Anthropic, Groq, Gemini, ein eigener OpenAI-kompatibler – **Suchmaschinen**: SearXNG, Brave, Tavily – und **Maschinen** mit dem Command Runner), dasselbe Formular **Anbieter hinzufügen** (Dienst, Adresse, Modell, **Modelle abrufen**, der Schlüssel, Test), **Routing** und **MCP-Server**. Die Unterschiede: keine zusätzlichen Header; ein im Formular eingegebener Schlüssel wird für den Host versiegelt und an diese Adresse gebunden; **Testen** läuft von diesem Telefon mit einem dort eingegebenen Schlüssel. **Von diesem Telefon** holt einen deiner eigenen.

**Routing** enthält die **Standards** des Servers, wie dein eigenes Routing: **Chat** (wer antwortet) und **Websuche** (die Suchmaschine, mit der die bedienten Assistenten suchen). Unter **Andere Aufgaben** je ein Anbieter für **Bilder sehen**, **Übersetzung**, **Bilder erstellen**, **Sprache**, **Spracherkennung**, **Embeddings** (die Suche der Bibliothek) und **Absichtserkennung**. Ausweichmodelle gibt es hier nicht: Jeder Assistent hat seine eigenen nächsten Modelle, wie auf deinem Telefon. Maschinen sind auch keine Routing-Aufgabe: Sie sind Anbieter, und jeder Assistent bekommt die, die er nutzen darf, unter **Wie er hier antwortet** → **Was er nutzen darf** → **Maschinen**. Ein Assistent kann den Standards folgen oder eigene haben: Mit **Eigener** Reihenfolge zeigt jede Aufgabe **Die des Servers: …**, bis du für ihn eine andere wählst.

### Wie der Assistent eines Servers antwortet

Tippe unter **Assistenten** auf einen Assistenten → **Wie er hier antwortet** (deiner öffnet seinen Editor im Tab **Modell**, mit einem Teil für den Server):

- **Antwortet mit**: den Einstellungen seines Eigentümers (dessen Telefon oder Host), dem **Routing des Servers** (seinen Standards) oder einer **eigenen** Reihenfolge – **Chat** und **Wenn es scheitert**, gewählt wie beim Routing. Mit den Anbietern des Servers antwortet er auf dem Host, während Telefone schlafen, und der Server zahlt.
- **Anweisungen hier**: wie er in diesem Server helfen soll (leer: die seines Eigentümers).
- **Mitglieder dürfen ihren eigenen Anbieter nutzen**: Dann kann ein Mitglied in seinem Fenster **Mit meinem Anbieter fragen** einschalten – seine @Erwähnungen werden auf seinem eigenen Telefon beantwortet, mit seinem Modell und Schlüssel, und die Anweisungen hier werden mit ihm geteilt.
- **Öffentlich**: Jeder auf diesem Host kann ihn finden (**Suchen → Assistenten**), zu seinen Assistenten hinzufügen und in eigenen Räumen mit ihm sprechen – beantwortet mit dem Anbieter des Servers.
- **Was er nutzen darf**: welche MCP-Server und Geheimnisse; **Tokens pro Tag**.

Anbieter, Geheimnisse, Werkzeuge, Öffentlichkeit und Budget des Servers entscheiden die, die seine Assistenten verwalten; der Eigentümer eines Assistenten entscheidet über dessen Anweisungen und darüber, ob Mitglieder ihren eigenen Anbieter mitbringen dürfen.

### Das Profil eines Server-Assistenten

Sein Fenster sieht aus wie die Profile deiner eigenen Assistenten: **wobei er hilft**, was er **sich über dich merkt**, Web / Dokumente, wo er antwortet, wem er gehört, was er von der Bibliothek liest. Das Telefon seines Eigentümers teilt dieses Profil mit dem Server (und erneut, wenn er es ändert). Die runden Buttons: **Nachricht** (sein @Handle im Raum oder ein neuer Raum mit ihm) und **Person +** – **zu deinen Kontakten hinzufügen**: Er erscheint in deiner Raumleiste wie deine eigenen, und ein Raum mit ihm ist ein Raum in seinem Server (wo er antwortet). Ein Tipp auf den Haken entfernt ihn wieder.

Jeder Assistent hat ein **@Handle**: seinen Namen als ein Wort (Part Part2 → `@part-part2`). Die @-Liste im Eingabefeld setzt das in die Nachricht, sodass die Erwähnung ein Link ist; ein Assistent, der sowohl deiner als auch der des Servers ist, wird einmal aufgeführt. Erwähnst du einen Assistenten, der vom Telefon seines Eigentümers antwortet, und dieses Telefon ist offline, wird dir das sofort gesagt.

In den Räumen eines Servers erscheinst du unter deinem Konto auf dessen Host (nicht als Gast dieses Telefons); dein Avatar dort öffnet dein Profil. Das Bild eines Servers wird auf dem Telefon gespeichert, also erscheint es auch offline.

### Assistenten finden

Räume → **Suchen** → **Assistenten** (der Schalter über den Ergebnissen): deine und die öffentlichen Assistenten der Server auf deinen verknüpften Hosts, zuerst per **@Handle** gefunden, dann per Name, dann nach dem, was sie tun. **Hinzufügen** stellt einen öffentlichen zu deinen Assistenten und in die Raumleiste; ein Raum mit ihm lebt auf diesem Host, der antwortet. Ein Server-Assistent, den du zu deinen Kontakten hinzugefügt hast, funktioniert genauso: **+** mit ihm ausgewählt erstellt hier einen Raum, synchronisiert mit seinem Host, der ihm antwortet.

Die Suche öffnet sich sofort mit ihren Pillen: **Chats**, **Assistenten**, **Server** (offene Server auf deinen Hosts – **Beitreten** oder einen öffnen, in dem du bist) und **Apps** (auf deinen Hosts veröffentlichte Apps – oder ohne Konto die auf Vexyline Cloud veröffentlichten – tippe auf eine, um ihren eigenen App-Bildschirm zu öffnen, dann oben **Zu meiner Bibliothek hinzufügen** und wähle einen Ordner). Assistenten, Server und Apps über der Stufe, die du unter **Inhalte für Erwachsene zeigen** erlaubst, werden nicht angezeigt.

### Benachrichtigungen bei geschlossener App

Deine Hosts benachrichtigen dieses Telefon, wenn die App geschlossen oder im Hintergrund ist – Nachrichten von Leuten, Antworten deiner Assistenten, ein Hinweis eines Assistenten, eine fertige Aufgabe. Einstellungen → **Benachrichtigungen** prüft jedes Glied: Benachrichtigungen erlaubt, die **Push-Adresse** dieses Telefons und für jeden Host, ob er hierher pusht (oder was der Push-Dienst gesagt hat). Tippe auf einen Host, um **einen Test zu senden** – tippe, dann verlass die App, um ihn ankommen zu sehen wie im echten Fall. Ein Tipp auf eine Benachrichtigung öffnet ihren Raum, auch wenn sie die App gestartet hat.

Auf Android braucht das Firebase im Build (`google-services.json` neben `app.config.js`) und den FCM-Schlüssel im Expo-Projekt (`eas credentials`); ohne sie bekommt das Telefon keine Push-Adresse, und die Seite sagt das.

### Einen Server löschen

Sein Eigentümer: Servereinstellungen → **Server löschen** (rot umrandet, ganz unten), dann seinen Namen eintippen. Alle verlieren ihn sofort (Räume, Bibliothek, Assistenten; sein #Handle ist wieder frei). Seine Daten bleiben auf dem Host, bis jemand, der ihn betreibt, `purge-servers` eintippt (Server, die vor 30 Tagen oder länger gelöscht wurden; `purge-servers 7` für 7).

### Ein Server, dessen Host weg ist

Ist ein Host nicht mehr erreichbar (er wurde abgeschaltet, umgezogen oder existiert nicht mehr), blieben seine Server für immer in der oberen Leiste, weil Verlassen und Löschen den Host brauchen. Es gibt zwei Auswege:

- **Verlassen** oder **Server löschen** bietet **Von diesem Telefon entfernen** an, wenn der Host nicht antwortet.
- Die Servereinstellungen zeigen **Von diesem Telefon entfernen**, solange der Host nicht erreichbar ist.

Einen Server von diesem Telefon zu entfernen vergisst ihn, seine Räume und seine Kopien in deiner Bibliothek. Auf dem Host ändert sich nichts: Kommt der Host zurück, verknüpfe ihn erneut, und die Server sind wieder da.

### Inhalte für Erwachsene

Der Eigentümer eines Servers legt fest, für wen er ist – **Alle**, **13+**, **16+** oder **18+** (Servereinstellungen → **Sicherheit und Datenschutz** → **Bedienungshilfen**; die Änderung gilt sofort). Die Serverinfo und seine Assistenten tragen dann eine kleine neutrale Markierung mit der Stufe. In deinen Einstellungen → **Bedienungshilfen** → **Filter** wählst du, bis zu welcher Stufe du Server, ihre öffentlichen Assistenten und Apps in der Suche siehst (standardmäßig nur, was für alle ist).

### Wie eine Antwort vom Host aussieht

Ein Assistent, der auf einem Host antwortet, zeigt seine Arbeit wie auf deinem Telefon – oder spricht wie eine Person. Sein Editor → **Modell** → **Antwortet auf** → **Mein Host** → **Seine Antworten**:

- **Seine Arbeit zeigen**: Seine Blase erscheint sofort mit einem Ladekreis, wie auf deinem Telefon; die Schritte, die er macht (Suchen, Befehle, Dateien, **Web wird geladen**, wenn er eine Gruppe von Werkzeugen lädt), was er dazwischen sagt, Einträge, die er erstellt, als Karten in der Antwort, und dieselbe **Nachrichteninfo** wie bei einer Telefonantwort – **Beantwortet auf**, die Zeitleiste (der Host bereitet vor, der Anbieter denkt, Schreiben, Werkzeuge), **Wie es dazu kam** Schritt für Schritt, die genutzten Modelle und Tokens – für technische Arbeit.
- **Wie eine Person**: nur seine Worte – keine Schritte, kein Modell oder Anbieter in der Nachrichteninfo, und seine Arbeit wird nicht unter Aufgaben aufgeführt – für einen Begleiter.

Begleiter und Figuren beginnen mit **Wie eine Person**; die übrigen mit **Seine Arbeit zeigen**. Während er arbeitet, bleibt **… tippt** die ganze Zeit stehen. Bricht die Verbindung mittendrin ab, bleibt die Antwort, wie sie war, und wird fertig, wenn der Host es erneut versucht. Er liest Nachrichten, die **während er arbeitet** gesendet werden, vor seinem nächsten Schritt („stopp“, „mach auch X“), und er kann entscheiden, **nichts** zu senden (wenn ihn jemand gebeten hat, still zu sein). Auf dem Host nutzt er auch seine **nächsten Modelle** aus „Antwortet mit“, wenn das erste scheitert, bevor es ein Wort schreibt.

### Befehle und Dateien auf einem Host

Ein Assistent, der auf einem Host antwortet, kann Befehle ausführen und Dateien erstellen (ein Zip, ein umgewandeltes Bild) – auf dem ersten, das zutrifft:

1. **der Maschine seines Eigentümers** – **Antwortet auf** → **Seine Maschine** (ein Command Runner von dir, den der Host erreichen kann; sein Token wird für den Host versiegelt). In einem Server funktioniert das für Leute, die **Assistenten Code ausführen lassen** dürfen;
2. **einer Maschine des Servers**, die ihm gegeben wurde (**Wie er hier antwortet** → **Maschinen**), für Leute, die Assistenten Code ausführen lassen dürfen;
3. **der Sandbox des Hosts**, wenn der Host mit `--sandbox bwrap` (isoliert: kein Netzwerk, nur der Ordner des Gesprächs beschreibbar) oder `--sandbox plain` (nur auf deiner eigenen Maschine) läuft.

Er kopiert Bibliothekseinträge dorthin, arbeitet daran und bringt Ergebnisse als neue Einträge zurück (im Raum eines Servers: in dessen Bibliothek; in deinem: in deine Bibliothek).

**Hybrid**: Eine Antwort, die dieses Telefon gerade schreibt, wenn du die App für ein paar Sekunden verlässt, wird an den Host des Raums übergeben (wenn er online ist und dieses Modell ausführen kann) – mit den Schritten, die schon gemacht wurden: Der Host macht von dort weiter, statt neu anzufangen, und seine Nachrichteninfo zeigt **An den Host übergeben**.

### Anrufe

Der Telefon-Button vor ⋯ in einem Raum startet dort einen **Anruf** – oder tritt dem laufenden bei (der Button ist dann grün, und die Teilnehmerleiste zeigt mit Bildern, wer dabei ist; tippe darauf, um den Anruf zu öffnen). Ein Anruf ist eine Sitzung, der man beitritt und die man verlässt, wie ein Sprachkanal: Beim Beitreten sind **Mikrofon und Kamera aus**. Der Anrufbildschirm zeigt alle – ihre Kamera oder ihren geteilten Bildschirm, sonst ihr Bild in einem Kreis, der aufleuchtet, während sie sprechen – mit Buttons für Mikrofon, Kamera (und **Kamera wechseln**), Bildschirm teilen und Verlassen. **⋯** oben rechts öffnet die Aktionen des Anrufs: **Zum Anruf einladen** (Leute wählen – zuerst die des Raums, dann die Mitglieder des Servers – und sie werden angerufen; in einem Server braucht das **Andere Mitglieder anrufen**), Kamera wechseln, den **Raum-Chat** (der Raum selbst – der Anruf läuft weiter) und **Live-Untertitel**: für alle im Anruf eingeschaltet – was jede Person sagt, erscheint während des Sprechens über dem Anruf (ihre Zeile wächst und steht dann bei ihrer Pause fest), und eine Zeile in einer anderen Sprache bekommt darunter eine in deiner (Einstellungen → Räume → Anrufuntertitel übersetzen). Das eigene Gerät jeder Person schreibt ihr eigenes Mikrofon mit seiner Spracherkennung mit (der von Vexyline Cloud oder der im Routing); solange niemand spricht, wird nichts gesendet, und der Host reicht die Zeilen weiter, ohne sie zu behalten. Auf einem Telefon siehst du die Untertitel aller; deine eigenen Worte werden untertitelt, wenn du aus der Web-App anrufst (der Anruf eines Telefons belegt das Mikrofon).

In der **Linux-Desktop-App** laufen Anrufe über die eigene Anruf-Engine der App, weil die Web-Engine des Systems (WebKitGTK) bei den meisten Distributionen ohne WebRTC gebaut ist. In der App funktioniert alles: Sprache mit Echo- und Rauschunterdrückung, deine Kamera, Bildschirmfreigabe (dein Desktop fragt, welcher Bildschirm oder welches Fenster – GNOME und KDE tun das über ihr Portal zur Bildschirmfreigabe) sowie Sprachnachrichten und Diktieren. Video ist VP8, das jeder Browser und jedes Telefon anzeigt.

Das Video ist scharf: Kameras gehen in HD hinaus (1280×720, 30 Bilder pro Sekunde), geteilte Bildschirme in Full HD (1920×1080, 15 pro Sekunde), damit ihr Text lesbar bleibt; ein langsamerer Computer schickt ein kleineres Bild, statt zu ruckeln, ein unterwegs beschädigtes Bild wird sofort repariert (wer zusieht, fordert ein neues Schlüsselbild an), und was du empfängst, wird in der Größe gezeichnet, in der es angezeigt wird — ein geteilter Bildschirm auf der Bühne in voller Auflösung, eine kleine Kachel sparsam. Sprachnachrichten, Vorlesen und andere Töne spielt die App ebenfalls selbst ab (WAV, MP3, AAC, Vorbis, FLAC), sie funktionieren also ohne die Plugins von GStreamer.

**Wie ein Anruf angeordnet ist**: zu zweit — die andere Person groß, du in einer Ecke; wenige — ein Raster passend zu deinem Bildschirm (breite Kacheln auf einem breiten Bildschirm); viele — so viele, wie lesbar bleiben, wer zuletzt sprach zuerst, mit **+N** für den Rest; ein geteilter Bildschirm oder jemand, den du antippst, kommt auf die Bühne, alle anderen in eine Leiste daneben (darunter auf dem Handy). Die Ansichtstaste oben im Anruf wechselt zwischen **Auto**, **Raster** (alle gleich groß) und **Sprecher** (wer spricht, groß — sie wartet kurz, bevor sie wechselt, ein Husten reicht also nicht). Sanfte Töne erklingen, wenn du dich stumm schaltest und wieder an, und wenn jemand kommt oder geht (leise in großen Anrufen); Einstellungen → **Anrufe** schaltet sie ab.

**Tastenkürzel** (überall mit Tastatur): **Strg+Umschalt+M** (⌘⇧M auf dem Mac) Mikrofon, **Strg+Umschalt+E** Kamera, **Strg+Umschalt+S** Bildschirm teilen, **Strg+Umschalt+G** Ansicht, **Strg+Umschalt+H** verlassen, **Strg+K** Suche, **Strg+,** Einstellungen, **Strg+/** die Liste. Einstellungen → **Tastenkürzel**: Tippe eins an und drücke deine eigene Kombination. In der Desktop-App funktionieren die Kürzel für Mikrofon und Overlay auch, wenn die App im Hintergrund ist — etwa in einem Spiel; unter Wayland, wo Apps Tasten nur in ihren eigenen Fenstern hören, lege `vexyline --action toggleMic` (oder toggleOverlay, toggleCam, toggleScreen, cycleLayout, leaveCall) in den Tastatur-Einstellungen deines Desktops an.

**Das Anruf-Overlay** (Desktop-App): Einstellungen → Anrufe → **Anruf-Overlay** zeigt während eines Anrufs ein kleines, durchsichtiges Fenster über Spielen und anderen Apps — wer da ist, wer spricht, wer stumm ist. Die Maus geht hindurch; **Strg+Umschalt+O** schaltet es ein und aus, auch aus einem Spiel heraus; die Ecke wählst du.

**Seit Runde 138**: Was im Anruf gesagt wird, erscheint im eigenen Chatfeld des Anrufs zwischen den Nachrichten, mit einem Mikrofon markiert (und darunter übersetzt, wenn es eine andere Sprache ist) — kein eigenes Feld mehr. Geschrieben wird nur, wo wirklich gesprochen wird, in der Sprache, die du für Sprache eingestellt hast (oder der deiner letzten Sätze), und Sätze, die Sprachmodelle aus Stille erfinden, fallen weg. Das Overlay ist genau so groß wie sein Inhalt, fast durchsichtig und verborgen, solange Vexyline vorne ist; Einstellungen → Anrufe → **Verschieben** lässt es dich irgendwohin ziehen (dort bleibt es). Unter Linux und Windows hat die Desktop-App keinen Systemrahmen: Zieh das Fenster am oberen Rand, Doppelklick maximiert, die Ränder ändern die Größe; die Schaltflächen erscheinen oben rechts (Einstellungen → Über holt den Systemrahmen zurück).

**Seit Runde 139**: Du kannst deinen Bildschirm teilen, während die Kamera an ist — die anderen sehen deinen Bildschirm auf der Bühne und dein Gesicht daneben (wer eine ältere Version der App nutzt, sieht beim Teilen deinen Bildschirm statt deiner Kamera). In der Desktop-App für Linux wählt Einstellungen → Anrufe → **Mikrofon und Lautsprecher**, welche Geräte Anrufe, Sprachnachrichten und Diktat nutzen; ein laufender Anruf wechselt sofort. Eine gerade eingetroffene Übersetzung erscheint in ihrer Blase wie fließende Tinte, ein arbeitender Assistent zeigt ein Licht, das an der Kante seiner Antwort entlangläuft, und ein Projekt, das online geht, oder eine Zahlung, die durchgeht, bekommt einen kurzen Konfettiregen — nichts davon, wenn dein System weniger Bewegung wünscht. Live-Untertitel schreiben jetzt auch in der Linux-App deine eigenen Worte mit. **Zum Sprechen gedrückt halten**: Einstellungen → Tastenkürzel → Zum Sprechen gedrückt halten — wähle eine Taste (mit Strg, ⌘ oder Alt, oder eine Funktionstaste allein); halte sie zum Sprechen, lass los und du bist wieder stumm. In der Desktop-App klappt das auch, wenn Vexyline im Hintergrund ist, etwa in einem Spiel (nicht unter Wayland).

**Seit Runde 144**: Ein Link, den du teilst (Bibliothek → ⋯ → Link teilen), zeigt beim Einfügen in X, Telegram, Slack, Discord und Ähnliches, was er ist — Titel und erste Worte, ein Bild als Bild, eine App mit ihrer Beschreibung. Ein Link nur für ausgewählte Personen oder ein ausgeschalteter zeigt nichts davon. Die Web-App öffnet sich außerdem ohne Verbindung, sobald du sie benutzt hast, und ihr erster Bildschirm wartet nicht mehr auf die Zeichen-Engine. Apps, Dokumente und 3D-Modelle bekommen außerdem ein eigenes Bild, das dein Gerät beim Erstellen des Links zeichnet — auf dem Telefon für Titel in jeder Sprache, im Web für Titel in lateinischer, kyrillischer oder griechischer Schrift.

**Die Worte des Anrufs im Chat**: Solange Untertitel an sind, wird, was du sagst, auch als deine Nachrichten im Raum gespeichert, mit einem kleinen Mikrofon markiert. Ihre Nachrichteninfo (Nachricht halten → Info) sagt, welche Spracherkennung sie mitgeschrieben hat, und Übersetzungen sagen, was sie übersetzt hat. Schalte es aus unter Einstellungen → Räume → Worte des Anrufs im Chat behalten. In der Web-App hört man die anderen auch, wenn alle Kameras aus sind.

Einstellungen → Räume → **Spracheingabe** (und dasselbe in den Einstellungen eines Raums) ist eine Wahl aus dreien: **Tippen zum Sprechen** (tippen zum Starten und Stoppen; deine Worte warten auf Senden), **Halten zum Sprechen** (halte das Mikro, während du sprichst; nach oben wischen bricht ab) und **Freihändig** (einmal tippen: Jede Pause sendet, was du gesagt hast, und es hört weiter zu, bis du wieder tippst). Läuft die Spracherkennung über ein Modell, das viele Sprachen kennt, gibt es keinen Sprach-Button – es erkennt die Sprache, die du sprichst; Anrufuntertitel nennen die Sprache jeder Zeile. Auf einem Telefon hört der Sprachmodus zuerst über die eigene Spracherkennung des Telefons: Deine Worte erscheinen, während du sprichst, und sind fertig, sobald du eine Pause machst; wo das Telefon es nicht kann (kein Sprachdienst, Sprache nicht installiert), übernimmt der Anbieter oder das Modell in der App. Einstellungen → Räume → **Spracherkennung des Telefons** schaltet es aus. Eine Pause ohne Worte ist kein Fehler: Freihändig hört einfach weiter zu.

In deinem eigenen Raum (ein Einzelchat, Leute, die du eingeladen hast) **klingelt** ein Anruf bei den anderen: Ihr Kreis zeigt das Klingeln, bis sie abheben oder ablehnen. In einem Serverraum trittst du einfach bei; niemand wird angeklingelt. Das Profil einer Person hat auch einen Button **Anrufen**: Er nutzt euren letzten Raum nur zu zweit oder erstellt einen.

Ein Anruf an dich klingelt: Der eingehende Anruf öffnet sich mit seinem Klingelton (abheben oder ablehnen); ist die App im Hintergrund oder geschlossen, klingelt eine Anrufbenachrichtigung auf dem Kanal **Anrufe** des Telefons. Eine Videokachel hat einen Vollbild-Button – das Video füllt den Anrufbildschirm, bis du erneut tippst. Die neuesten Zeilen des Raums schweben unten im Anruf; wisch sie nach oben, um sie zu vergrößern, und ganz nach oben, um in den Raum selbst zu gehen (der Anruf läuft weiter – sein Button bringt dich zurück). Sprachnachrichten funktionieren während eines Anrufs: Das Anrufmikrofon tritt zur Seite, während du aufnimmst.

Der Anruf läuft weiter, wenn du die App verlässt oder den Bildschirm sperrst: Eine Benachrichtigung zeigt ihn, mit **Stumm** und **Verlassen**. Wurde die App geschlossen oder das Telefon neu gestartet, wird der Anruf, in dem es war, beim Neustart verlassen – tritt ihm erneut bei, um Ton zu haben. Während du in einem Anruf bist, wird das Logo oben in Räume, Notizbuch und Einstellungen (oder das Bild des Servers im Servermodus) zu einem grünen Telefon – tippe darauf, um zum Anruf zurückzukehren. Anrufe laufen über einen Host: Der Raum muss mit einem synchronisiert sein. Wer einen Host betreibt, richtet TURN für Anrufe mit `--turn` und `VEXYLINE_TURN_SECRET` (coturn) ein.

**Assistenten können dich anrufen** – für etwas, das nicht warten kann (eine Frage, die ihre Arbeit blockiert, etwas, worüber du sofort informiert werden wolltest). Dein Telefon klingelt; heb ab, und was er sagt, wird vor dir mitgeschrieben.

Im Anruf tippst du auf jemanden, um nur ihn zu sehen (erneut tippen für alle); der Vollbild-Button eines Videos füllt damit die Mitte des Anrufs, deine eigene Kamera in einer Ecke. Halte jemanden gedrückt für sein Profil – und, wenn du darfst (**Andere stummschalten und verschieben** in einem Server oder in deinem eigenen Raum), schalte ihn stumm oder entferne ihn aus dem Anruf. Der Kamera-Button lässt dich die Kamera wählen. Der Chat unten folgt deinem Finger und bleibt, wo du ihn lässt; zieh ihn ganz nach oben für den Raum; sein Chat-Button tauscht die Anruf-Buttons gegen ein Textfeld.

Ruft jemand an, während die App geschlossen ist, zeigt das Öffnen sofort den eingehenden Anruf. Wisch seine Kopfzeile nach unten (oder tippe auf ⌄), um ihn wegzulegen – das Klingeln hört auf. Der rote Button verlässt sofort. Solange der Host des Raums nicht erreichbar ist, wird der Anruf nicht angezeigt (der Anrufbildschirm sagt **Verbindung wird wiederhergestellt…**). Dein Mikrofon ist stummgeschaltet wirklich aus: Das Telefon hat überhaupt kein Mikrofon offen (die Mikrofonanzeige des Systems erlischt), also kann nichts gesendet werden, bis du die Stummschaltung aufhebst. Ein Druck auf den Mikrofon-Button öffnet es einen Moment früher, damit dein erstes Wort nicht verloren geht; ein Druck, der nicht zum Aufheben der Stummschaltung wird, schließt es wieder.

**Serverbibliothek**: Das ⋯ eines Eintrags (auch in der Liste) und das Auswahlmenü haben **In meiner Bibliothek speichern** – eine Kopie in deiner eigenen Bibliothek. **Server erstellen** hat einen Schalter **Privater Server**.

**Anrufe bei geschlossener App**: Das Telefon klingelt wie bei einem Telefonanruf – im Vollbild über dem Sperrbildschirm, mit **Annehmen** und **Ablehnen**. Ab Android 14 einmal erlauben: Einstellungen → Benachrichtigungen → **Anrufe über dem Sperrbildschirm**. Leg den eingehenden Bildschirm weg, und der Anruf wartet still in deinen Benachrichtigungen, bis er aufhört zu klingeln.

**Server beitreten** nimmt auch das Handle eines Servers: Gib es ein, und jeder Host, mit dem dein Telefon verknüpft ist, wird gefragt. Ein privater Server zeigt **Beitritt anfragen**.

### Private Server

Servereinstellungen → **Sicherheit und Datenschutz** → **Bedienungshilfen** → **Privater Server**: Er wird in der Suche nicht aufgeführt. Wer sein genaues #Handle eintippt, sieht nur Namen und Bild und kann **Beitritt anfragen**; Anfragen warten unter **Mitglieder und Einladungen** (annehmen oder ablehnen, für die, die Einladungen verwalten).

### Leute in deinen Räumen und Lesemarkierungen

**⋯ → Einladen → Aus Kontakten einladen** in einem DEINER Räume (mit einem Host synchronisiert) listet die Leute, mit denen du auf diesem Host einen Server teilst: Wähle jemanden, ✓, und der Raum erscheint in dessen Liste. Sie lesen und schreiben dort; der Raum bleibt deiner (nur du benennst um, löschst oder lädst ein). Sie können **Diesen Raum verlassen**.

Deine Nachrichten in einem synchronisierten Raum tragen eine Markierung, wo Lesehaken stehen: ein kleiner Ladekreis unterwegs, ein Haken, sobald sie auf dem Host ist, zwei (in deiner Akzentfarbe), wenn jemand sie **gelesen** hat. Eine gelbe Wolke heißt, sie ist **nicht angekommen** – tippe darauf, um sie erneut zu senden (sie rückt nach unten, sobald sie gesendet ist; ist der Host weiterhin nicht erreichbar, bleibt sie und wird gesendet, wenn du wieder da bist).

Die Info eines Serverraums listet, wer dort geschrieben hat – auch dich – und zeigt die letzte bekannte Liste, wenn der Host nicht erreichbar ist.

### Suche in einem Server

Im Servermodus findet die Suche die Räume, Mitglieder, Assistenten und Bereiche dieses Servers – nicht deine anderen Gespräche.

### Die Bibliothek des Servers

In einem Server ist die Bibliothek **die des Servers**: Ihre Einträge und Ordner (derselbe Ordnerbaum wie deiner) liegen auf seinem Host und werden mit seinen Mitgliedern geteilt. Mitglieder mit dem Recht, die Bibliothek zu lesen, sehen sie; mit dem Recht, sie zu bearbeiten, bietet **+** **Aus meiner Bibliothek hinzufügen** (Kopien deiner Einträge – deine bleiben deine), **Aus Dateien importieren** und **Neuer Ordner**. Die **Info** jedes Eintrags sagt, dass er dem Server gehört, **wer ihn hinzugefügt hat** und wer ihn zuletzt geändert hat. In deiner eigenen Bibliothek macht Einträge auswählen → **⋯** → **An einen Server senden…** dasselbe von der anderen Seite. **Apps und Projekte reisen mit ihren Dateien**: Die Dateien gehen mit dem Eintrag an den Host, und das Telefon jedes Mitglieds bekommt dieselbe App, startbereit (eine Änderung ihrer Dateien wird erneut gesendet). Sendest du einen deiner Einträge, bekommt der Server seine eigene Kopie – deine und die des Servers ändern sich getrennt.

Das ist nicht dasselbe wie deine Bibliothek mit einem Host zu synchronisieren: Ein synchronisierter Eintrag ist weiterhin **deiner** (nur deine Geräte sehen ihn); der Eintrag eines Servers gehört dem Server. Verlässt du einen Server oder wirst entfernt, verlässt auch seine Bibliothek dein Telefon.

Einen Serverraum von deinem Telefon zu entfernen, entfernt ihn nur hier; im Server bleibt er (beim nächsten Aktualisieren kommt er zurück). Wer einen Raum sehen, schreiben, Dateien senden oder Räume verwalten darf, entscheidet der Server.

### In deiner Bibliothek speichern, veröffentlichen, einen Link teilen

- Der Eintrag eines Servers → **⋯ → In meiner Bibliothek speichern**: Deine Ordner erscheinen im selben Fenster (wie beim Verschieben von Einträgen); **Hier speichern** oder erst dort einen Ordner anlegen, wo du bist. Braucht **Kopien von Einträgen speichern** (standardmäßig für alle an).
- Eine App → ihre **Einstellungen → Veröffentlichen → Andere können sie finden**: Sie kommt ins Verzeichnis ihres Hosts (Suchen → Apps). **Erneut veröffentlichen** sendet spätere Änderungen. Die App eines Servers braucht das Recht, seine Apps hinzuzufügen und zu ändern.
- **Jeder Eintrag** → **⋯ → Teilen → Einen Link teilen**: **Link erstellen**, **Link kopieren**. Wer ihn hat, öffnet die eigene Seite des Eintrags in Vexyline im Web – kein Konto nötig (man kommt als Gast herein) –, bis du den Link **ausschaltest**. Dokumente und Notizen, Bilder, Aufnahmen und Videos, 3D-Modelle, Arbeitsbereiche (ihre Dateien gehen mit dem Link) und Apps funktionieren alle. Eine App wird geteilt, wie sie ist – ohne vorheriges Veröffentlichen; ist sie veröffentlicht, zeigt der Link die veröffentlichte Kopie. Eine 3D-Szene, die andere deiner Einträge platziert, wird beim Erstellen des Links zusammengesetzt. Wer ihn öffnet, kann **Zu meiner Bibliothek hinzufügen**, um eine Kopie zu behalten. Ein Host ohne Web-App zeigt stattdessen eine schlichte Nur-Lesen-Seite.
- **Wer ihn öffnet**: **Jeder mit dem Link** oder **Leute, die du wählst** – deine Kontakte auf diesem Host; nur sie öffnen ihn, dort angemeldet (und du). Dieselbe Wahl steht oben in **⋯ → Wer kann das sehen**, über den Assistenten, die ihn sehen dürfen. Ein Link zu deinem eigenen Eintrag öffnet den Eintrag selbst, und ein Link, den du schon zu deiner Bibliothek hinzugefügt hast, öffnet diese Kopie – nie eine zweite.
- Wähle vor dem Erstellen **Veröffentlicht von** (jeder Host, der deine Bibliothek hält; beim Eintrag eines Servers ist es dessen Host, für dich gewählt). Es gibt keine Dauer zu wählen: Der Link gilt, bis du ihn ausschaltest. Früher erstellte Links mit Ablauf enden weiterhin dann.

## Bilder auf einem Server erstellen

Der Assistent eines Servers kann aus einer Beschreibung und **mehreren Referenzfotos** auf einmal Bilder erstellen – Fotos aus der Bibliothek des Servers (über ihren Eintrag) und Fotos, die im Gespräch gesendet wurden. Sag, in welchen Ordner gespeichert werden soll („leg es in Olivia / Dataset“); die Antwort nennt, wohin es ging. Ist eine Referenz kein Foto (etwa ein Fund oder eine Notiz) oder gibt es einen Ordner nicht, sagt er das und erstellt nichts.

Jedes so erstellte Bild behält die **Beschreibung und das Modell**, mit denen es gemacht wurde – öffne seine Info, um sie zu sehen. Assistenten lesen sie auch, sodass sie wissen, was ein erzeugtes Bild zeigt, ohne es erneut anzusehen.

## Server-Assistenten: ihre Modelle, Ausweichmodelle und Auswahl nach Aufgabe

Aus einem Server geöffnet, zeigen die Einstellungen eines Assistenten **Modelle des Servers**: die Anbieter des Servers, mit denen er antwortet, der Reihe nach. **Modell 1** antwortet; **Ausweichmodell hinzufügen** fügt Modelle hinzu, die antworten, wenn die darüber scheitern – sogar mitten in einer Antwort, nach schon erledigten Schritten. Ist keins gewählt, nutzt er den Standard des Servers (dessen **Routing → Chat**, ein Modell). Ein Modell, das gerade gescheitert ist (kein Guthaben, überlastet), rückt eine Weile nach hinten. Mit zwei oder mehr lässt **Modell nach Aufgabe wählen** jeden Zug selbst wählen: kurze oder einfache Züge gehen an das leichteste Modell, langes Schreiben und Analysen an das stärkste – und ein leichtes Modell, das einen Zug schwerer findet als gedacht, gibt ihn an ein stärkeres ab, bevor es etwas ändert.

## Server-Assistenten: das Handbuch, Skills und Projekte

Server-Assistenten, die auf dem Host antworten, kennen die App wie Telefon-Assistenten: Sie schlagen in diesem Handbuch nach und haben die eingebauten Skills (Apps bauen, Workflows schreiben…) – die stehen nicht in den **Skills**-Einstellungen des Servers, wo nur die eigenen Skills des Servers erscheinen. Sie arbeiten auch an den Projekten des Servers: Sie lesen und durchsuchen die Dateien eines Projekts, ändern sie mit exakten Bearbeitungen (ihre Antwort zeigt den Diff), fügen Dateien hinzu, starten ein neues Projekt und speichern Workflows; das Telefon jedes Mitglieds bekommt die geänderten Dateien. Ein Assistent führt Befehle auf einer Maschine nur aus, wenn **Befehle** in seinen Berechtigungen eingeschaltet ist. Eine Nachricht, die du sendest, während er arbeitet, wartet auf die laufende Antwort, statt eine zweite zu starten; die Nachrichteninfo seiner Antwort zeigt die Raumnachrichten, die er gelesen hat, und was er nachgeschlagen hat.

## Tarife der Vexyline-Cloud

Die Vexyline-Cloud ist ein Host, der für dich betrieben wird. Ihre Tarife (Free, Plus, Pro) legen fest, wie viel du aufbewahren kannst, die größte Datei, Builds, wie lange Teilen-Links gelten können, Downloads pro Monat, Veröffentlichen für andere und welche der eigenen Modelle der Cloud du wie oft nutzen kannst. Ein Host, den du selbst betreibst, hat keine Tarife: Du legst seine Grenzen fest.

**Einstellungen → Vexyline Cloud → Tarif und Credits** (auch in deinem Profil, unter deinem Vexyline-Cloud-Konto) zeigt deinen Tarif und die anderen in einem Fenster: Tippe auf einen Tarif, um alles zu sehen, was er bietet, und seinen Preis pro Monat oder Jahr. Tarife legen auch fest, wie viele Server du besitzen darfst (einen bei Free) und wie viel Cloud-Rechenleistung du für deine Maschinen und Projekte bekommst (Plus und Pro). Ein bezahlter Tarif, der endet, wird von selbst wieder zu Free; nichts wird gelöscht. **Bezahlt wird direkt im Fenster** (die Web-App, die Desktop-App und die Android-App von vexyline.com): Wähle einen Tarif oder ein Credit-Paket, dann die Zahlungsart – per Karte (Flow, das seine Seite in deinem Browser öffnet) oder mit Krypto: USDC oder USDT auf Solana, Ethereum oder BNB Smart Chain, Bitcoin, Litecoin, Monero oder Wownero, direkt an Vexyline gesendet (unser eigener Checkout: kein Zahlungsunternehmen dazwischen). Die Rechnung zeigt die Coin, dann ihr Netzwerk, einen QR-Code und den genauen Betrag zum Kopieren; **Mit meiner Vexyline-Wallet zahlen** öffnet Wallet → Senden schon ausgefüllt. Das Fenster aktualisiert sich von selbst, sobald das Netzwerk die Zahlung bestätigt. **Zahlung abbrechen** schließt die Rechnung – eine schon gesendete Zahlung kommt trotzdem an und zählt. Apps aus dem App Store oder Google Play dürfen Tarife nicht außerhalb der Abrechnung der Stores verkaufen, daher zeigen diese Versionen die Tarife, ohne sie zu verkaufen; vexyline.com/account hat denselben Checkout.

## Etwas melden

**Melden gibt es nur auf Vexyline Cloud.** In einem Raum auf Vexyline Cloud hältst du eine Nachricht von jemand anderem oder von einem Assistenten gedrückt und wählst **Melden**; das Profil einer Person dort hat **Melden** unter ⋯. Wähle den Grund (Spam, Belästigung, sexuelle Inhalte, Gewalt, etwas Illegales, etwas anderes), füg eine Zeile hinzu, wenn du willst, und sende. Es geht an das Team von Vexyline Cloud. Es sieht, was du gemeldet hast, und die zwei Nachrichten davor, nicht den Rest des Raums. Es kann den Inhalt entfernen, verwarnen, ein Konto sperren (es kann lesen, aber nicht senden) oder es bannen.

Dasselbe **Melden** gibt es bei einem Server auf Vexyline Cloud (sein ⋯ in der Raumleiste), beim öffentlichen Assistenten eines Servers (sein ⋯) und bei der App von jemand anderem, die du aus der App-Suche hinzugefügt hast (ihr ⋯ in der Bibliothek). Alles andere – eine Frage, ein Fehler, Abrechnung, Datenschutz – geht über **Einstellungen → Hilfe und Support**: Die Formulare des Hilfe-Centers erreichen dasselbe Team, und die Antwort kommt per E-Mail.

Überall sonst gibt es kein Melden, weil niemand anderes moderiert: ein Raum, der nur auf diesem Telefon ist, was ein Assistent mit deinem eigenen Anbieter oder einem Modell auf dem Telefon geschrieben hat, ein Host, den du oder jemand anderes betreibt. Nichts davon wird je jemandem zur Prüfung geschickt. Auf einem Host, den jemand selbst betreibt, entscheidet sein Eigentümer, wer dort ist (vom Server entfernen, vom Server sperren).

## Cloud-Maschinen

Plus und Pro bringen **Cloud-Rechenleistung** mit: einen Pool aus Prozessor, Speicher und Festplatte auf Vexyline Cloud (Plus: 2 Kerne, 6 GB Speicher, 20 GB Festplatte; Pro: 4 Kerne, 24 GB, 80 GB). Deine Cloud-Maschinen und deine Projekte im Web teilen ihn, und nichts zählt, wie viele du hast – erstelle so viele, wie hineinpassen, und gib jeder die Größe, die sie braucht. Prozessor und Speicher zählen nur, solange eine Maschine oder ein Projekt **läuft**; eine gestoppte kostet nichts. Die Festplatte zählt, solange eine Maschine existiert, weil ihre Dateien bleiben.

**Einstellungen → Maschinen und Projekte** (unter **Intelligenz**) ist der eine Ort für das, was läuft: **Maschinen** – deine Computer mit dem Command Runner und jede Maschine auf Vexyline Cloud mit ihrer Größe –, dann **Projekte** – jedes Projekt mit Containern, das du hostest, mit dem Ort seines Arbeitsbereichs (deine Bibliothek oder welcher Server) – und deine **Websites** – tippe auf eine für **Original öffnen** (ihr Eintrag, nie eine Kopie), **Seite öffnen** und **Offline nehmen**. Tippe auf ein Projekt, um sein Fenster zu öffnen. In den Einstellungen eines Servers zeigt dieselbe Seite nur die Maschinen dieses Servers und die aus seiner Bibliothek gehosteten Projekte. Maschinen sind Computer, auf denen Assistenten arbeiten und Befehle ausführen; Projekte sind Apps mit Containern, online aus einem Arbeitsbereich. Sie laufen nebeneinander und teilen sich deinen Tarif.

Tippe auf eine Cloud-Maschine für ihre Seite: ihr Zustand, **Starten** / **Schlafen legen**, **Größe**, **Auf diesem Telefon nutzen** und **Löschen**. **Maschine hinzufügen** hat zwei Pillen: **Vexyline Cloud** (zuerst) zeigt den Pool – was belegt ist und was übrig – und Name, Prozessor (in Vierteln eines Kerns), Speicher und Festplatte einer neuen Maschine, dann **Erstellen**; sie startet bei der ersten Nutzung. **Dein eigener Computer** richtet einen PC mit dem Command Runner ein. Startet eine Maschine nicht, sagt ihre Zeile warum (Grenzen, die nicht gesetzt werden konnten, die Engine antwortet nicht). Der Dienst erstellt das Maschinen-Image beim ersten Mal selbst – die Seite sagt das, während es erstellt wird. Würde das Starten einer Maschine den Pool überschreiten, sagt Vexyline, welcher Teil ausgegangen ist – stoppe eine andere Maschine oder ein Projekt oder mach diese kleiner.

Eine Maschine ist ein ganzer eigener Computer: Deine Assistenten, die auf dem Dienst antworten, führen dort Befehle aus, bauen, bewahren Dateien auf und kümmern sich um das, was dort läuft, wenn Befehle für sie eingeschaltet ist. Jede Maschine ist abgeschottet: eigene Dateien, eigene Grenzen für Prozessor, Speicher und Prozesse und kein Weg zu den Maschinen anderer oder den Daten des Dienstes. Eine Maschine, die eine Weile niemand nutzt, schläft ein; ihre Dateien bleiben, und sie wacht bei der nächsten Nutzung auf. **Schlafen legen** und **Starten** machen das von Hand.

**Auf diesem Telefon nutzen** fügt sie den Maschinen dieses Telefons hinzu (Einstellungen → Maschinen und Projekte), sodass Assistenten auf dem Telefon sie wie eine Maschine zu Hause nutzen können – über den Dienst, mit dem eigenen Token der Maschine im Schlüsselbund des Telefons. **Löschen** entfernt die Maschine und jede Datei darauf. Endet dein Tarif, stoppen deine Maschinen und warten; sie starten wieder, wenn der Tarif zurück ist.

Ein Host, den du selbst betreibst, hat keine Cloud-Maschinen – füge dort deine eigene Maschine mit dem Command Runner hinzu.

## Apps und Hosting

Assistenten können in anderen Apps und Websites antworten (Schlüssel, eine Chat-Blase, die eigenen Werkzeuge der App), und Projekte aus der Bibliothek eines Servers können auf dem Host unter eigener Adresse laufen – siehe **Assistenten in anderen Apps und das Hosten deiner Projekte**.

## Der Offline-Streifen

Solange kein Host verknüpft ist, zeigt Räume *Nur auf diesem Telefon · Host oder Konto verbinden*. Sein Fenster erklärt die Möglichkeiten: **Host verknüpfen**, **Ich habe eine Einladung**, ein **Vexyline-Cloud-Konto** oder **Auf diesem Gerät bleiben** (alles funktioniert weiter; nichts verlässt das Telefon). Sobald irgendein Host verknüpft ist, verschwindet der Streifen.

## Nur einige Einträge synchronisieren

Das Fenster **Was er behält** eines Hosts hat **Nur Einträge, die ich wähle**: Tippe auf **In der Bibliothek wählen** – die Bibliothek öffnet sich im Auswahlmodus ohne Auswahl (Suche und Filter funktionieren), tippe auf die Einträge, dann **Fertig**. Nur diese werden synchronisiert.

## Was als Nächstes kommt

Berechtigungen Raum für Raum in der App, ein Nutzungsbildschirm für die Assistenten eines Servers und Budgets pro Server.

## Datenschutz

Anmelde-Tokens bleiben im Schlüsselbund deines Telefons. Der Host speichert nur einen Hash davon und Passwörter als Argon2id-Hashes. Anbieterschlüssel auf einem Host werden wie oben beschrieben versiegelt. Dein eigener Host behält deine Daten auf deiner Maschine; nichts geht an Vexyline.
