# Assistenten in anderen Apps und das Hosten deiner Projekte

## Einen Assistenten in einer anderen App nutzen

Ein Assistent, der auf einem Host antwortet, kann auch in jeder App oder Website antworten, mit seinen eigenen
Anweisungen, Modellen, seiner Bibliothek und seinen Werkzeugen. Öffne den Editor des Assistenten → den Tab **Verbinden** (er erscheint
bei einem Assistenten, der auf einem Host antwortet, sobald er gespeichert ist). Hat der Host den Assistenten noch nicht, bekommt er beim Erstellen eines Schlüssels zuerst die Einstellungen des Assistenten (wie bei **Antwortet auf dem Host**); ein Assistent, dessen Modell nur auf deinem Telefon läuft, braucht zuerst das Modell eines Anbieters.

**Neuer Schlüssel** erstellt eine von drei Arten:

- **Website** – für die Chat-Blase auf einer Webseite. Trage die Sites ein, auf denen er antwortet (`velora.example`,
  `www.velora.example`); jede andere Site lehnt er ab. Kopiere den angezeigten Code und füge ihn vor
  `</body>` ein:
  `<script src="https://YOUR-HOST/v1/widget.js" data-key="vxw_…" data-title="Help" async></script>`.
  Jeder Besucher bekommt ein eigenes privates Gespräch.
- **App-Server** – für den eigenen Server deiner App (ein geheimer Schlüssel, `vxa_…`; nie in eine Webseite oder
  eine Handy-App einbauen). Dein Server startet ein Gespräch (`POST /v1/api/conversations`), sendet Nachrichten
  (`POST /v1/api/conversations/ID/messages` mit `"wait": 60` für die Antwort oder `"stream": true`, um
  sie zu empfangen, während sie geschrieben wird) und liest sie (`GET …/messages?after=SEQ`).
**Wo seine Gespräche erscheinen.** Jedes Gespräch ist ein Raum: standardmäßig unter deinen eigenen Räumen.
Ein Website- oder App-Server-Schlüssel kann sie stattdessen in einen **Server** legen, den du verwaltest, in den **Bereich**, den du
wählst – etwa einen „Support“-Bereich mit Tickets, den die Leute des Servers mit Zugriff auf diesen Bereich sehen
und beantworten. Der Assistent muss einer der Assistenten dieses Servers sein.

- **Agent (MCP)**: lässt einen KI-Agenten den Assistenten nutzen, so wie ein Bot-Token ein Programm einen
  Telegram-Bot nutzen lässt. Claude Code, Cursor, Claude Desktop oder dein eigener Agent verbindet sich über das Model
  Context Protocol (`https://YOUR-HOST/v1/mcp`, Schlüssel `vxm_…`). Wähle, was er darf:
  - **Fragen**: mit dem Assistenten sprechen und diese Gespräche lesen.
  - **Seine Werkzeuge**: die App-Werkzeuge des Assistenten direkt aufrufen.
  - **In einem Server bauen**: Der Agent wird in EINEM Server deiner Wahl zum Modell dieses Assistenten
    (der Assistent muss einer der Assistenten dieses Servers sein, und du musst seine Bibliothek ändern dürfen).
    Er ordnet die Bibliothek in Ordnern, schreibt und verschiebt Projektdateien, stellt gehostete Projekte
    bereit und liest ihre Logs, speichert Workflows und führt bei eingeschalteten **Befehlen** Befehle aus –
    als du, mit deinen Berechtigungen. Alle im Server sehen jeden Schritt live oben in seiner Bibliothek.
    Die Connectors von claude.ai nehmen eine Adresse statt eines Headers: Der Tab gibt auch
    `https://YOUR-HOST/v1/mcp/k/vxm_…` aus – sie enthält den Schlüssel, also bewahre sie wie den Schlüssel auf.
    Es gibt dem Server auch seine Form: Bereiche, Räume (mit Assistenten darin), Rollen, **neue Assistenten**, die wie dieser auf dem Host antworten, mit eigenem Namen und eigenen Anweisungen – nie mit seiner Maschine oder seinen Befehlen – und ihre Ziele. Jedes braucht dieselbe Berechtigung wie in der App („Assistenten hinzufügen“ für einen neuen Assistenten; ein Agent legt höchstens 24 pro Server an); es ändert nur deine eigenen Assistenten.
    Es kann einen deiner Assistenten mit einer gehosteten App verbinden (dem Chat eines Shops mit seinen Werkzeugen): Schlüssel und Geheimnisse der Werkzeuge gehen direkt in die Variablen des Projekts und werden niemandem gezeigt. Es löscht nur, was ein Agent desselben Assistenten angelegt hat, und leere Ordner.

  Die ausgeschalteten Gruppen und das Limit pro Minute gelten wie für jeden Schlüssel. Nachdem du den Schlüssel erstellt hast,
  zeigt der Tab den Befehl zum Einfügen (`claude mcp add --transport http … --header "Authorization:
  Bearer vxm_…"`) und das JSON für andere Clients. Agenten-Gespräche sind auch Räume: Lies mit oder
  greif ein.

Ein Schlüssel wird **einmal** angezeigt – kopiere ihn dann. **Widerrufen** stoppt ihn sofort. Für jeden Schlüssel kannst du wählen,
was der Assistent in diesen Gesprächen **nicht** nutzen darf (Websuche, Befehle auf Maschinen,
Bilder, Dokumente, Projekte, verbundene Werkzeuge, die eigenen Werkzeuge der App…), und ob der Assistent
zuerst antwortet oder **Menschen zuerst antworten** (dann antwortet er nur, wenn man ihn beim Namen ruft).

### Menschen und Assistent zusammen

Jedes Gespräch aus einer App ist auch einer deiner Räume, benannt nach dem Besucher und dem Schlüssel. Lies
mit; wenn du dort schreibst, sieht der Besucher deine Nachricht, und der Assistent schweigt 30
Minuten (danach antwortet er wieder, oder sofort, wenn der Schlüssel sagt, dass Menschen zuerst antworten, und der Besucher
danach fragt). So funktioniert ein Support-Chat: Der Assistent beantwortet, was er kann, ein Mensch springt ein.

### Die eigenen Werkzeuge der App

**Werkzeug hinzufügen** gibt dem Assistenten eine Aktion auf dem Server deiner App: einen Namen (`search_products`), was es
tut, seine Adresse und seine Parameter (JSON Schema). Braucht der Assistent es, sendet der Host
`{ tool, arguments, conversation }` an die Adresse mit `X-Vexyline-Timestamp` und
`X-Vexyline-Signature: sha256=HMAC(secret, "timestamp.body")` – prüfe die Signatur mit dem Geheimnis,
das beim Hinzufügen des Werkzeugs angezeigt wurde. Was dein Server antwortet, liest der Assistent. Auf Vexyline
Cloud muss die Adresse https und öffentlich sein.

## Apps, die etwas für dich tun

Eine App in deiner Bibliothek kann Aktionen anbieten: ein Kartenmacher zeichnet eine Karte, ein Umrechner rechnet um. Bitte im Gespräch darum, zum Beispiel „mach eine Karte mit dem Text Wir haben veröffentlicht“: Die App läuft unsichtbar, und das Bild erscheint in der Antwort und in deiner Bibliothek. Die App sieht nur, worum gebeten wurde, sonst nichts von dir. Bitte zum Start um eine Kartenmacher-App. Ihre Infos zeigen, was sie kann. Um das für eine App abzuschalten, öffne ihre Einstellungen und schalte **Assistenten können geteilte Daten lesen** aus.

## Jede Änderung eines Projekts bleibt erhalten

Auf einem Host bleibt jede Änderung eines Projekts in der Bibliothek eines Servers erhalten – ein Schritt
pro Antwort eines Assistenten oder Bearbeitungssitzung einer Person. Frag einen Assistenten:

- „Was hat sich heute im Shop geändert?“ – jede Änderung, wer sie gemacht hat und welche Dateien.
- „Zeig, was sich in cart.js geändert hat“ – Zeile für Zeile.
- „Setz cart.js auf den Stand von heute Morgen zurück“ – oder das ganze Projekt. Das Zurücksetzen ist
  selbst eine Änderung: Nichts geht verloren.
- „Probier ein neues Design in einem Branch“ – ein Branch ist eine Kopie, die getrennt vom Projekt
  geändert wird; die laufende App bleibt, wie sie ist. „Führ den Branch zusammen“ übernimmt seine
  Änderungen Datei für Datei und Zeile für Zeile und behält, was sich inzwischen geändert hat. Haben beide
  dieselben Zeilen geändert, sagt der Assistent wo und fragt, was bleiben soll.

In der App zeigt das ⋯-Menü des Projekts → **Verlauf** dieselbe Zeitleiste: Tippe auf eine Änderung, um ihre Zeilen zu sehen und diese Version zurückzuholen, oder führe einen Branch über seinen Tab zusammen. Eine missglückte Änderung lässt sich einzeln zurücknehmen: Tippe sie an → **Diese Änderung rückgängig machen**. Was sie getan hat, wird zurückgenommen, alles seitdem Geänderte bleibt; hat eine spätere Änderung dieselben Zeilen berührt, ändert sich nichts und die App nennt die Dateien. Ein Assistent macht das auch auf Bitte: „Mach rückgängig, was du an der Kasse geändert hast“. Bei einem Branch zeigt **Ansehen, was er ändert**, was das Zusammenführen bringen würde; bei jeder Änderung zeigt **Mit jetzt vergleichen** alles, was sich seit dieser Version geändert hat; und eine Datei, die eine Änderung gelöscht hat, lässt sich von dieser Änderung aus einzeln zurückholen.

Wird ein Projekt gelöscht, wird auch sein Verlauf gelöscht.

## Online gehen

Eine App, ein Website-Projekt oder eine importierte Webseite (`.html`) kann in einer Minute im Web sein, unter
einer eigenen Adresse. Kein Server und keine Container: Vexyline liefert ihre Dateien so aus, wie sie sind.

1. Am Eintrag in der Bibliothek (oder wenn er geöffnet ist): **⋯ → Online gehen**. Das Fenster sieht sich die Dateien an und
   bietet nur an, was passt: eine Seite oder Website aus ihren Dateien, ein gebautes Spiel als Seite, ein Projekt
   mit einer `docker-compose.yml` mit Containern. Ein noch nicht gebautes Spiel sagt, dass es zuerst gebaut werden muss;
   Dateien, die nicht online gehen können, sagen das, statt eine Seite anzubieten. Was schon online ist, zeigt
   stattdessen **Online – wo es läuft**.
2. Wähle, wo, wenn du mehr als einen Host hast (Vexyline Cloud steht zuerst), und einen **Adressnamen**,
   oder lass ihn leer, dann wird einer aus dem Namen gebildet: `https://NAME.vexy.online` auf Vexyline
   Cloud, `https://NAME.<apps domain>` auf einem deiner Hosts.
3. **Online stellen**. Das Fenster zeigt dann die Adresse mit **Öffnen** und **Link kopieren**.

Was online geht, ist eine Kopie. Nachdem du die App geändert hast, öffne dasselbe Fenster und tippe auf **Aktualisieren**. Ein neuer
Adressname im Feld verschiebt sie dorthin (der alte antwortet nicht mehr). **Offline nehmen** entfernt sie.

- **Eine App** geht als ihre Seite. Jeder mit dem Link öffnet sie im Browser, ohne Konto. Was
  sie speichert, bleibt im Browser dieser Person, und sie kann deine Vexyline-Daten nicht nutzen.
- **Ein Projekt** geht aus dem Ordner, der seine `index.html` enthält: das Projekt selbst oder sein Ordner `dist/`,
  `build/`, `out/` oder `public/` (zuerst bauen). Adressen ohne Datei (`/about`) öffnen seine
  `index.html`, sodass Single-Page-Apps funktionieren. Seine `.env`-Dateien, Schlüssel, Abhängigkeiten und `.git` gehen nie mit.
- Auf Vexyline Cloud hat jeder Tarif **eine** Site mit bis zu 10 MB; **Plus** und **Pro** haben 25 mit
  je bis zu 100 MB. Ein Host, den du selbst betreibst, setzt keine Anzahl; er braucht eine Apps-Domain
  (`VEXYLINE_APPS_DOMAIN`).

Für das, was weiterlaufen muss (ein Serverprozess, eine Datenbank), führt dasselbe Fenster weiter: **Mit Containern ausführen**
für ein Projekt in deiner Bibliothek oder der eines Servers (unten), und **Cloud-Maschinen** auf Vexyline Cloud.

Sobald es online ist, zeigt das **⋯** des Eintrags **Online – wo es läuft**: Es öffnet **Vexyline Cloud**
mit deinen Maschinen und allem, was du dort online hast – Websites und Projekte –, jeweils mit seiner
Adresse (Einstellungen → **Maschinen und Projekte** zeigt dasselbe, von jedem Host). Ein gestopptes Projekt
wird nicht mehr als online angezeigt. Ein Assistent kann eine App auch für dich online stellen
(wenn du ihn darum bittest).

## Deine Projekte hosten

Ein Projekt, das irgendwo entstanden ist – in Claude Code, in einem anderen Editor, von einem Assistenten in einem Arbeitsbereich –, kann
auf deinem Host oder auf Vexyline Cloud laufen, aus **deiner eigenen Bibliothek** oder aus der eines Servers. Aus deiner eigenen
Bibliothek läuft es auf dem Host, mit dem sich deine Bibliothek synchronisiert, aus den Dateien, die die Bibliothek dorthin synchronisiert hat (schalte zuerst
die Bibliotheks-Synchronisierung ein; das Fenster sagt es, wenn seine Dateien noch nicht synchronisiert sind).

1. **Importiere** das Projekt als Arbeitsbereich in deine Bibliothek oder die Bibliothek eines **Servers**: ein `.zip` seines Ordners
   (Abhängigkeiten, Build-Ausgabe, `.git` und `.env`-Dateien werden ausgelassen – Geheimnisse gehören in die
   Variablen des Projekts). Um eine neuere Version zu bringen: am Projekt in der Bibliothek **⋯ → Aus einem neueren .zip aktualisieren**
   – es listet, was hinzugefügt, geändert und entfernt wurde. Ein Projekt deiner eigenen Bibliothek: Importiere das
   neuere `.zip` mit demselben Dateinamen in denselben Ordner – das Projekt wird an Ort und Stelle aktualisiert
   (Dateien, die im `.zip` fehlen, werden entfernt), nie eine zweite Kopie.
2. Am Projekt in der Bibliothek: **⋯ → Online gehen → Mit Containern ausführen → Host „…“**. Es braucht eine `docker-compose.yml`. Vexyline findet den
   Dienst, der das Web beantwortet (einen namens `web`, `app` oder `frontend` mit einem Port), oder du gibst ihn in
   `vexyline.json` an: `{ "expose": { "service": "web", "port": 3000 } }`.
3. Setze seine **Variablen** (was seine `.env` enthielt): einzeln, **Liste einfügen** (`NAME=value` pro Zeile;
   `export`, Anführungszeichen und `#`-Kommentare werden verstanden; nicht verstandene Zeilen werden aufgelistet) oder **Aus einer .env-Datei**.
   Sie werden auf dem Host versiegelt; nur die Namen werden angezeigt.
4. **Bereitstellen** im Fenster des Projekts (**Erneut bereitstellen** nach einem Update). **Letzte Zeilen anzeigen**
   zeigt sein Log; **Stoppen** und **Löschen** sind auch dort. Das Projekt läuft isoliert: keine privilegierten Container, kein Host-Netzwerk, keine Ordner
   des Hosts, keine zusätzlichen Capabilities; nur sein Webdienst ist erreichbar, über Vexyline; Speicher und
   CPU sind durch den Tarif begrenzt.

**In einer deiner Cloud-Maschinen** (Vexyline Cloud). Auf Vexyline Cloud läuft ein Projekt in einer deiner
Cloud-Maschinen – derselben Maschine, in der deine Assistenten Befehle ausführen. Ein neues Projekt kommt in deine erste
Maschine; die Zeile **Maschine** im Fenster verschiebt es in eine andere (noch ohne Maschine: **Neue Cloud-Maschine**). Ein
Projekt, das schon in eigenen Containern läuft, läuft dort weiter, bis du eine Maschine wählst. In
der Maschine startet **Bereitstellen** sie, legt die Dateien des Projekts hinein und startet die App, und die Adresse des Projekts
antwortet von dort:

- es startet mit `"start"` in `vexyline.json` (`{ "start": "node server.js" }`); sonst mit dem `start`-Skript
  aus `package.json` (zuerst installiert – und gebaut, wenn es ein `build`-Skript hat); sonst mit seinem **Dockerfile**:
  was sein Ordner installiert braucht (`package.json`, `requirements.txt`), dann sein `CMD` – eine Site, die
  in einer Stufe gebaut und in der letzten von nginx ausgeliefert wird, wird gebaut und ihr Ausgabeordner ausgeliefert; sonst wird ein Ordner
  mit `index.html` als Site ausgeliefert;
- die App muss auf `$PORT` (8080) lauschen, auf allen Adressen (`0.0.0.0`); ihre Variablen stehen in ihrer
  Umgebung;
- eine Maschine führt **eine** App aus: Die anderen Dienste einer `docker-compose.yml` (eine Datenbank) starten dort
  nicht – trage die Adresse einer Datenbank in die Variablen ein;
- es nutzt die Größe der Maschine; die Maschine wird nicht schlafen gelegt, solange sie ein laufendes Projekt hostet;
  **Letzte Zeilen anzeigen** zeigt, was die App geschrieben hat;
- ein Deploy hat 30 Minuten; einer, der durch einen Neustart des Hosts abgebrochen wurde, sagt das, und **Bereitstellen** funktioniert wieder;
- **sein Build**: `"build"` in `vexyline.json` (`{ "build": "npm ci && npm run build", "start": "npm start" }`) läuft zuerst, mit bis zu 25 Minuten; der Start startet danach nur noch. Ein fehlgeschlagener Build zeigt, was er ausgegeben hat;
- **eine Datenbank in der Maschine**: PostgreSQL und Redis sind installiert (dazu Node 22 und Python 3). Der Startbefehl startet, was er braucht — `vexy-service postgres --port 5432 --user store --password "$DB_PASSWORD" --db store`, `vexy-service redis --port 6379` — nur auf 127.0.0.1, Postgres auch dort mit Passwort;
- **seine Daten**: `$VEXY_DATA` ist der eigene Ordner des Projekts in der Maschine, außerhalb seiner Dateien — Datenbanken, Uploads, alles, was es behält. Er bleibt bei **Erneut deployen** und **Stoppen**; **Löschen** entfernt ihn;
- **in Vexyline**: **In Vexyline öffnen** in seinem Blatt fügt es deiner Bibliothek als App hinzu; ein Agent, der in einem Server baut, fügt es der Bibliothek des Servers hinzu — für alle dort (`hosting_app`).

Auf einem Host, den du selbst betreibst (ohne Cloud-Maschinen), läuft ein Projekt in eigenen Containern, aus seiner
`docker-compose.yml`, wie oben beschrieben.

**Seine Daten.** Ein Projekt hält seine Daten in den benannten Volumes seiner `docker-compose.yml` (die
`volumes:` einer Datenbank). Sie bleiben bei **Erneut bereitstellen**, **Stoppen** und Updates des Hosts erhalten; nur **Löschen**
entfernt sie (die Bestätigung sagt das). Dateien, die in einem Container ohne Volume geschrieben werden, gehen verloren,
wenn er neu erstellt wird. Das Fenster des Projekts listet seine Volumes unter **Daten**:

- **Daten herunterladen** – alle Volumes in einer `.tar.gz`, ein Ordner pro Volume (`db_data/…`).
- **Daten einspielen** – so ein Archiv in dieses oder ein anderes Projekt (eine Migration oder eine Kopie, um
  etwas auszuprobieren): Jeder Ordner, der wie eines der Volumes des Projekts heißt, ersetzt den Inhalt dieses Volumes;
  andere Ordner werden übersprungen und aufgelistet. Das Projekt stoppt dafür und startet danach neu. Starte das Projekt
  einmal vorher, damit seine Volumes existieren.

Ein Projekt kann nur seine eigenen Volumes nutzen, nie die eines anderen Projekts oder des Hosts.

Es antwortet unter `https://NAME.<apps domain>` – auf Vexyline Cloud `https://NAME.vexy.online`. NAME ist
der **Adressname** des Projekts: aus seinem Namen gebildet oder im Fenster gewählt (**Adressnamen ändern**:
3–40 Kleinbuchstaben, Ziffern und Bindestriche; manche Namen behält der Dienst ein). Der alte
Name antwortet sofort nicht mehr.

**Live-Verbindungen (WebSockets)** – Chats, Live-Updates, socket.io – erreichen das Projekt, wenn du sie
in seinem Fenster einschaltest oder mit `"websockets": true` in `vexyline.json` (bei jedem Deploy gelesen). Sie sind
standardmäßig aus. Jedes Projekt hat ein Limit offener Verbindungen, und eine Verbindung, über die 10 Minuten lang in keine
Richtung etwas gesendet wird, wird geschlossen (die Bibliothek deiner App verbindet sich neu). Um deine eigene Domain zu nutzen, füge sie dem Projekt hinzu und lege
die aufgelisteten Einträge bei deinem DNS-Anbieter an:

- einen **TXT**-Eintrag `_vexyline-challenge.yourdomain.com` mit dem angezeigten Wert (beweist, dass sie dir gehört);
- für eine Subdomain (`shop.yourdomain.com`) einen **CNAME** auf `NAME.<apps domain>`;
- für die nackte Domain (`yourdomain.com`) **A / AAAA**-Einträge auf die angezeigten Adressen (oder ein ALIAS /
  ANAME / geflachtes CNAME, wo dein DNS-Anbieter so etwas anbietet).

Dann **Prüfen**. Das Zertifikat (https) wird beim ersten Besuch automatisch erstellt.

**In Vexyline öffnen** (bei einem laufenden Projekt) fügt es deiner Bibliothek als **App** hinzu: Es öffnet sich in
Vexyline wie deine anderen Apps, als Webseite (eine Site bekommt keinen Zugriff auf Vexylines eigene Daten, anders als
in der Bibliothek gebaute Apps).

Auf Vexyline Cloud gehört Hosting zu **Plus** und **Pro**, ohne Begrenzung der Projektanzahl: Während sie
laufen, teilen sie sich die Cloud-Rechenleistung deines Tarifs mit deinen Cloud-Maschinen (siehe „Cloud-Maschinen“ unter
Server). Jedes Projekt hat in seinem Fenster eine **Größe** (Prozessor und Speicher); eine neue Größe gilt ab dem
nächsten **Bereitstellen**, und ein Deploy, der den Pool überschreiten würde, sagt, was ausgegangen ist. Auf einem Host, den du
selbst betreibst, laufen so viele, wie seine Maschine trägt.

## Vexyline Cloud: dein Konto

**Konto erstellen** (auf dem ersten Bildschirm oder in Räume unter „Host oder Konto verbinden“) legt
ein Konto auf Vexyline Cloud an: ein Handle (wie Leute dich finden und erwähnen), deinen Namen, eine E-Mail (für
Codes und Passwort-Zurücksetzungen – nie anderen gezeigt) und ein Passwort. **Anmelden** nimmt dein Handle oder
deine bestätigte E-Mail. **Passwort vergessen?** schickt einen Code an diese E-Mail. **Anderen Server verwenden**
meldet dich stattdessen bei einem Host an, den du oder dein Team betreibt.

**Dein Konto auf vexyline.com** (Einstellungen → oben auf dein Profil tippen → **Kontoeinstellungen**) öffnet die Website bereits
angemeldet, mit einem Einmal-Link, der zwei Minuten gilt. Dort siehst du deinen Tarif und deine Credits,
kannst sie im Web kaufen und eine Lizenz kaufen, um Vexyline auf den eigenen Servern deiner Organisation zu betreiben.

**Wenn ein Tarif endet**, verschwindet an diesem Tag nichts. Du bekommst eine Woche vorher und einen Tag vorher eine E-Mail (bei
einem auf der Website gekauften Tarif; Google Play verlängert von selbst), dann **7 Tage Kulanz**, in denen
alles weiter funktioniert. Danach hat dein Konto die Grenzen des Free-Tarifs: Cloud-Maschinen schlafen und
Projekte stoppen, aber ihre Dateien werden **60 Tage aufbewahrt**; eine Woche vor Ablauf bekommst du eine
Erinnerung, und erst dann werden die Cloud-Maschinen gelöscht (deine Bibliothek und die Dateien der Projekte bleiben). Kann
Google Play dein Abo nicht abbuchen, bittet dich eine E-Mail, die Zahlungsmethode zu aktualisieren.

Alles auf deinem Telefon funktioniert ohne die Cloud weiter; die Anmeldung verknüpft sie wie jeden Host, sodass deine
Räume, Server und Bibliothek synchronisieren können.

Um **dein Konto zu löschen**: Einstellungen → auf dein Profil tippen → **Kontoeinstellungen** → **Mein Konto löschen**, dann dein
Passwort. Deine Projekte und Maschinen stoppen, deine Schlüssel werden gelöscht, du verlässt jeden Server, und jedes
Gerät wird abgemeldet. Das Abmelden von einem Gerät (der App, der Website oder dem Team-Panel) entfernt es auch aus deiner
Geräteliste. Server, die dir gehören, müssen vorher gelöscht (oder abgegeben) werden. Nachrichten, die du in
Räumen mit anderen geschrieben hast, bleiben dort als „Gelöschtes Konto“.

## Vexyline auf deinem Computer

Die **Desktop-App** für Windows, macOS und Linux ist dieselbe App wie im Web, in einem eigenen Fenster,
plus was ein Browser-Tab nicht kann: **GGUF-Modelle auf deinem Computer** mit llama.cpp (Einstellungen → Modelle auf
diesem Gerät – sie antworten als „Auf diesem Gerät“, privat und offline), Downloads direkt in deinen
Downloads-Ordner, Links in deinem eigenen Browser, die Benachrichtigungen des Systems, ein Fenster (erneutes Öffnen
zeigt es). Lade sie von vexyline.com herunter: Windows (.msi oder .exe), macOS (.dmg – Apple Silicon oder Intel),
Linux (.deb, .rpm, .AppImage; auf Arch Linux `yay -S vexyline-desktop-bin`). Sie meldet sich bei Vexyline
Cloud oder jedem Host an wie die Handy-App.

Links, die mit **vexyline://** beginnen, öffnen sich in der Desktop-App – Einladungen, Kopplung, ein Raum
(`vexyline://rooms/<id>`), ein geteilter Eintrag, jede Seite (`vexyline://settings/gguf`); ist die App offen, geht der
Link in ihr Fenster. Auf dem Telefon öffnen dieselben Links die App, ebenso app.vexyline.com-Adressen
von Räumen, der Bibliothek und geteilten Einträgen, sobald die App installiert ist.

**Updates:** Auf Windows, macOS und beim AppImage sucht die App selbst nach einer neuen Version und bietet
**Neu starten und aktualisieren** an (jedes Update ist signiert; die App prüft es). Die Pakete .deb, .rpm und AUR werden
von deinem Paketmanager aktualisiert – die App sagt, wenn eine Version erschienen ist. **Einstellungen → Über → Nach Updates suchen**
sucht sofort. „Über“ verlinkt auch den **Quellcode** der App: Die Apps sind Open Source (AGPL-3.0).

## Vexyline im Web

Öffne **app.vexyline.com** in einem beliebigen Browser und melde dich mit demselben Konto an: Räume, Server,
Assistenten, die Bibliothek, Anrufe und Sprachnachrichten funktionieren dort (der Browser fragt beim ersten Mal nach dem Mikrofon).
Solange ein Vexyline-Tab offen ist – auch im Hintergrund –, erscheinen neue Nachrichten als
Benachrichtigungen des Browsers, wenn du sie erlaubst. Dateien (Bilder, Aufnahmen, Projekte) werden zwischen Besuchen in diesem
Browser aufbewahrt, im Rahmen des Speichers, den der Browser einer Site gibt; das Löschen der Site-Daten entfernt
sie. Anmelde-Tokens bleiben im Speicher dieser Site. **Einstellungen → Daten und Speicher → Meine Daten behalten** bittet
den Browser, sie nicht zu löschen, wenn die Festplatte fast voll ist.

Ohne Konto, mit „Ohne Konto ausprobieren“, antwortet Vexy trotzdem mit dem kostenlosen Modell von Vexyline Cloud.

Vexyline läuft in **einem Tab gleichzeitig**. Öffne es in einem zweiten Tab, und dieser Tab sagt das, mit **Hier verwenden**:
Tippe darauf, und die App wechselt in diesen Tab (der andere tritt zurück). Im Web beginnt **Enter** eine neue Zeile,
und **Umschalt+Enter** (oder Strg/⌘+Enter) sendet die Nachricht. Tarife und Credits, die in der Web-App gekauft werden, öffnen den Checkout auf
vexyline.com, bereits angemeldet.

Dateien funktionieren wie in jedem Browser: **Herunterladen** speichert über den Browser, und **Teilen** öffnet das Teilen-Menü des Telefons (auf einem Computer wird heruntergeladen). Im Bibliotheksgraphen zoomt das Mausrad. In der Web-App angemeldet? vexyline.com/account meldet dich auch an, ohne Passwort. Was die Web-App speichert (Räume, Einstellungen, wie weit jeder Raum gelesen wurde), liegt im Speicher dieses Browsers für die Site; löscht der Browser ihn, kommen Räume auf einem Host vom Host zurück. Wenn eine neue Version der Web-App erscheint, bietet ein Hinweis **Neu laden** an – nichts geht verloren.

Was das Telefon selbst braucht, wird im Web nicht angeboten: Modelle auf dem Gerät, Übersetzung
und Spracherkennung auf dem Gerät, Benachrichtigungen bei geschlossenem Browser, Entsperren per Fingerabdruck und Maschinen
in deinem lokalen Netzwerk.

## Hilfe-Center

**help.vexyline.com** antwortet aus genau diesem Handbuch – such im großen Feld – und hat Formulare für
den Rest: Anmelden klappt nicht, Tarife und Zahlungen, Inhalte auf Vexyline Cloud melden, deine Daten, etwas,
das nicht funktioniert, Hosting und Domains. Jedes Formular gibt einen Link, um deine Anfrage zu verfolgen und zu antworten;
Antworten kommen auch per E-Mail.

**Mehrere Projekte auf einer Cloud-Maschine**: Jedes hat seinen eigenen Port in der Maschine (bis zu acht gleichzeitig), also öffnet jede Adresse ihre eigene App. In einem Server sieht jedes Mitglied, das seine Bibliothek sehen darf, die Projekte des Servers — wer jedes hostet, seine Adresse und seinen Zustand; nur sein Besitzer stellt es bereit, stoppt oder löscht es (es läuft auf dessen Maschinen und Tarif).

## Vexyline Chess

Vexyline Chess ist eine vollständige Schach-App, von der App selbst gezeichnet, die als eigene Datei kommt: Tippe in der Bibliothek auf **+** → **Aus Dateien importieren** und wähle `vexyline-chess.zip` — sie kommt als App herein. Ein neueres `.zip` mit demselben Namen zu importieren aktualisiert sie. Spiele online mit Leuten aus einem Gespräch deines Hosts (jeder Zug wird auf beiden Seiten geprüft: der richtige Spieler, der nächste Zug, dieselbe Stellung, ein regelkonformer Zug), gegen den Computer in drei Stufen oder zu zweit auf einem Gerät. Öffne Partien aus Lichess, Chess.com oder jeder App (PGN), speichere deine eigenen und sieh deine Bilanz und Wertung. Der Balken neben dem Brett zeigt, wie die Partie steht: Stockfishs Bewertung aus der Lichess-Cloud, wenn sie die Stellung kennt, sonst die eigene Schätzung der App (das steht dabei). **Analysieren** fragt einen Assistenten nach deiner Partie, und der Assistent kann auf dein Brett zeichnen: Pfeile, Felder, Wärme und kurze Zeichen. Unter **Aussehen** wählst du Brett und Figurensatz. Wie jede App kannst du sie ändern oder mit einem Assistenten erweitern.
