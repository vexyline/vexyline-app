# Wallet

Der Tab **Wallet** enthält deine Wallets für Solana, Ethereum, BNB Smart Chain, Monero und Wownero sowie Token wie USDC und USDT. Sie alle stammen aus 12 Wörtern – anfangs deiner Wiederherstellungsphrase, denselben Wörtern, die deine verschlüsselten Räume schützen. Du brauchst kein weiteres Konto und kein Passwort. Nur du hältst die Schlüssel: Vexyline sieht sie nie und kann nichts aus deinen Wallets bewegen oder zurückholen.

```figure:cards
key | Ein Satz aus 12 Wörtern | Die Wörter, die du beim Einrichten der Verschlüsselung bekommen hast, öffnen auch deine Wallets. Sie bleiben im Schlüsselbund dieses Telefons.
shield | Deine Schlüssel, nicht unsere | Jeder Schlüssel wird auf dem Telefon aus den Wörtern erzeugt, wenn er gebraucht wird. Nichts davon geht an einen Server.
phone | Dasselbe Guthaben anderswo | Gib die Wörter in Phantom, MetaMask oder Cake Wallet (Monero, als BIP39) ein, und dasselbe Guthaben erscheint.
```

## Deine Wallets öffnen

- **Zuerst eine App-Sperre-PIN**: Die Wallets öffnen sich nur mit einer (Einstellungen → Datenschutz → **App-Sperre**). Ohne sie zeigt der Wallet-Tab **PIN festlegen**; entfernst du die PIN, schließen sich die Wallets, bis wieder eine festgelegt ist.
- **Verschlüsselung hier einrichten** (Einstellungen → Datenschutz und Sicherheit → Verschlüsselung): Deine Wallets sind sofort bereit.
- **Du hast deine Wörter schon**: Wallet → **Meine 12 Wörter verwenden**, dann gib sie ein.
- **Neue Wörter nur für Wallets**: Einstellungen → Datenschutz und Sicherheit → Verschlüsselung → **Schlüsselsätze** → **Neuer Schlüsselsatz**.

Die Wallet öffnet sich sofort: Sie nutzt die auf dem Telefon gespeicherten Adressen und füllt die Guthaben, sobald sie eintreffen.

## Coins und Token

Die Leiste unter dem Titel funktioniert wie die Ordner der Bibliothek. Tippe auf einen Coin, um ihn zu öffnen; tippe auf **+**, um weitere hinzuzufügen:

- **Bitcoin und Litecoin**: von Anfang an da, jeweils mit einer nativen SegWit-Adresse (bc1q…, ltc1q…).
- **Ethereum**: ebenfalls von Anfang an da, direkt nach Bitcoin. **BNB Smart Chain** fügst du mit **+** hinzu; beide teilen sich eine Adresse (die, die MetaMask für deine Wörter zeigt).
- **Token**: USDC und USDT auf Solana, Ethereum und BNB Smart Chain, unter den Adressen, die ihre Herausgeber veröffentlichen.
- **Dein eigener Token**: Wähle das Netzwerk und füge die Adresse des Tokens ein. Seine Dezimalstellen werden aus dem Netzwerk gelesen. Jeder kann einen Token mit beliebigem Namen erstellen, füge also nur Adressen von den Machern des Tokens selbst hinzu.

Das **Such**-Symbol in der Kopfzeile findet einen Coin oder Token nach Name, Symbol oder Netzwerk, auch solche, die du noch hinzufügen kannst. **…** → **Ausblenden** entfernt einen hinzugefügten Coin aus der Leiste; sein Guthaben bleibt, wo es ist.

## Dein Bestand

**Dein Bestand** zeigt, was du hältst, in Dollar und die Veränderung über 24 Stunden (Preise von CoinGecko – nur der Name des Coins wird gesendet, nie deine Adresse). Tippe darauf, um den Preisverlauf über **1T**, **1W**, **1M** oder **1J** zu öffnen; berühre die Linie, um Datum, Uhrzeit und Wert an dieser Stelle zu sehen. Der Preis von Wownero kommt von Neroswap (der volumengewichtete Preis der Märkte, die es zählt).

## Empfangen

Tippe auf **Empfangen**. Es zeigt einen QR-Code mit dem Vexyline-Zeichen und die Adresse, mit **Kopieren** und **Teilen**. Sende nur diesen Coin, in diesem Netzwerk, an diese Adresse. Ein Token kommt an der Adresse seines Netzwerks an (USDC auf Solana an deiner Solana-Adresse).

Für Monero und Wownero gibt **Neue Adresse** jederzeit eine frische Adresse (eine Subadresse), und **Für einen Raum** gibt einem Raum eine eigene, ausgewählt aus deinen Räumen mit einer Suche. Zahlungen an verschiedene Räume lassen sich dann nicht miteinander verknüpfen. Ein Raum behält seine Adresse. Adressen werden der Reihe nach nummeriert, sodass jede Wallet, die deine Wörter wiederherstellt, sie findet.

## Senden

Auf Solana, Ethereum und BNB Smart Chain, für Coins und Token: **Senden** → Adresse einfügen oder scannen → Betrag (**Max** lässt die Netzwerkgebühr übrig) → **Prüfen** → **Jetzt senden** → bestätige, dass du es bist. Eine gesendete Zahlung lässt sich nicht zurückholen.

- **Netzwerkgebühr**: Langsam, Normal oder Schnell, jeweils vor dem Senden in der Coin des Netzwerks beziffert. Schnell zahlt auf Ethereum und BNB höchstens 35 % über dem Netzwerkpreis; auf Solana ist der Aufschlag auf 0,0005 SOL begrenzt.
- Ein Token braucht etwas von der Coin seines Netzwerks für die Gebühr (SOL, ETH oder BNB) – die Gebühr wird immer in dieser Coin bezahlt, nie im Token. Fehlt sie, sagt die Meldung das vollständig.
- Fügst du die eigene Adresse dieser Wallet ein, wird darauf hingewiesen.
- Hat der Empfänger auf Solana diesen Token nie besessen, wird ein Konto dafür angelegt – etwa 0,002 SOL, einmalig.
- Eine Zahlungsanforderung (ein QR-Code eines Shops oder Vexylines eigener Checkout) füllt Adresse, Betrag und Token aus, und ihre Referenz geht mit der Zahlung, damit der Shop sie findet.

## Monero und Wownero

Dein Telefon (oder Browser) findet dein Monero und Wownero selbst: Es liest die Chain mit deinem View-Key – ab dem Moment, in dem der Schlüsselsatz hier erstellt wurde (davor kann nichts angekommen sein), oder 2 Tage davor bei Schlüsselsätzen aus früheren Versionen oder eingetippten (ältere Zahlungen: **Scannen ab**) – und zeigt **Chain wird gelesen… %** unter dem Guthaben, bis **Aktuell · Block …** erscheint. Solange die Wallet offen ist, sucht sie alle 20 Sekunden nach neuen Blöcken, und Guthaben und Aktivität aktualisieren sich von selbst. Hält ein Scan an, sagt die Zeile warum – tippe darauf, um es erneut zu versuchen. Du brauchst keinen eigenen Node: Dein Host nutzt öffentliche Nodes und liest Blöcke zu ein paar hundert auf einmal. Eine Zahlung an dich erscheint, sobald sie im Mempool ist (**im Mempool**, als eingehend gezählt), dann **wird bestätigt (1/10)** und so weiter. Ein neues **Scannen ab** übernimmt sofort – der laufende Scan stoppt. Während des Scans zeigt die Zeile die verbleibenden Blöcke und, sobald die Geschwindigkeit bekannt ist, etwa wie lange noch – und darunter, wo der Scan begann und wie lange der letzte Schritt dauerte. Ist der Node langsam, zählt die Zeile die Sekunden des Wartens, sagt, was dein Host gerade tut (den Node fragen, herunterladen – wie viele MB – oder die Blöcke prüfen) und warum der letzte Versuch scheiterte. Scheint ein Scan festzuhängen, zeigt **… → Scannen ab → Verbindung testen**, wie jeder Node deines Hosts antwortet, fragt jeden Node auf neuen Verbindungen nach seiner Höhe (Server hinter einer Adresse, die nicht im Takt sind, erscheinen als „Höhen weichen ab“ – der übliche Grund, warum ein Scan nahe der Spitze langsamer wird), probiert den echten Scan-Pfad nahe der Spitze aus, misst den eigenen Scan dieses Geräts – und **Bericht kopieren** legt alles in die Zwischenablage zum Weiterschicken. **Zahlung prüfen** (auf dieser Seite): Füge die Transaktions-ID einer Zahlung ein – dein Gerät ermittelt mit deinem View-Key, ob sie dir gehört, wie viel und in welchem Block, und **Ab diesem Block scannen** findet sie. Heißt es, sie gehe nicht an diese Wallet, ging sie an eine Adresse eines anderen Schlüsselsatzes oder an eine andere Wallet. Nichts von deinen Schlüsseln verlässt das Gerät: Die Blöcke kommen von deinem Vexyline-Host (jeder Block, er erfährt also nichts über dich) oder von deinem eigenen Node.

- **Guthaben**: alles, was angekommen ist. Was in den letzten paar Blöcken ankam (10 bei Monero, 4 bei Wownero – jeweils etwa 20 Minuten), wird als eingehend angezeigt: Danach kann es ausgegeben werden.
- **Senden**: dieselben Schritte wie bei anderen Coins. Die Zahlung wird auf deinem Gerät erstellt und signiert, wenn du auf **Prüfen** tippst (der Button sagt, was er gerade tut: die Chain lesen, die Gebühr abfragen, die Outputs zum Mischen auswählen), daher ist die angezeigte Gebühr exakt; sie geht erst nach deiner Bestätigung raus. Scheitert ein Schritt, sagt die rote Zeile welcher und warum. **Max** sendet alles Ausgebbare abzüglich der exakten Gebühr.
- **… → Ab einem Block oder Datum scannen**: für eine Wallet, die Geld erhalten hat, bevor sie hier eingerichtet wurde – der letzte Monat, 6 Monate, ein Jahr, ein Tag, den du eingibst, oder eine Blocknummer (eine „Wiederherstellungshöhe“ aus einer anderen Wallet). Die Seite zeigt die aktuelle Höhe der Chain. Weiter zurück dauert länger (ein Jahr sind etwa 260.000 Monero-Blöcke, 105.000 Wownero-Blöcke).
- Im Browser brauchen sie deinen verbundenen Vexyline-Host (ihre Nodes lehnen Webseiten ab). Browser haben kein Herunterziehen zum Aktualisieren: Nutze den Aktualisieren-Button oben.

Wownero folgt eigenen Regeln – Ringe aus 22, Fünf-Minuten-Blöcke, ein eigener Block-Header und eigene Adresspräfixe –, und Vexylines Engine dafür ist die Monero-Engine, genau an diese Regeln angepasst.

## Bitcoin und Litecoin

Native SegWit-Adressen (bc1q…, ltc1q…) – dieselben, die BlueWallet, Sparrow und Electrum (Bitcoin) sowie Electrum-LTC, Trust und Exodus (Litecoin) für deine 12 Wörter zeigen. Jeder Coin nutzt eine Adresse; das Wechselgeld einer Zahlung kommt dorthin zurück.

- **Guthaben und Aktivität**: gelesen von mempool.space (Bitcoin, dann blockstream.info) und litecoinspace.org. Was noch in keinem Block ist, erscheint als ausstehend. Erreicht die App sie nicht, fragt dein Vexyline-Host.
- **Senden**: Die Zahlung wird auf deinem Gerät erstellt und signiert, wenn du auf **Prüfen** tippst, für jede Geschwindigkeit (Langsam, Normal, Schnell nach den aktuellen Gebührensätzen des Netzwerks), daher ist die angezeigte Gebühr exakt. **Max** sendet alles abzüglich der Gebühr. Nur die signierte Zahlung verlässt das Gerät.
- **Kontoschlüssel (xpub)**: Bei Bitcoin oder Litecoin zeigt **⋯ → Adresse und Schlüssel** die Adresse und den Kontoschlüssel (m/84'/0'/0' für Bitcoin, m/84'/2'/0' für Litecoin) als **zpub** (Sparrow, BlueWallet, Electrum, Electrum-LTC), als **xpub** (derselbe Schlüssel, für Dienste, die danach fragen) und als **Descriptor** (Bitcoin Core, Litecoin Core). Er kann kein Guthaben bewegen, aber wer ihn hat, sieht jede Zahlung des Kontos.
- **Das ganze Konto**: Die Wallet findet jede benutzte Adresse des Kontos – so wie andere Wallets, bis zu 20 unbenutzte in Folge –, sodass Zahlungen an andere Adressen davon im Guthaben und in der Aktivität stehen und gesendet werden können. So kann der Kontoschlüssel anderswo Zahlungen annehmen: Füge ihn in Vexylines Checkout (`PAY_BTC_XPUB` / `PAY_LTC_XPUB`) oder einen Zahlungsdienst ein, und was dort ankommt, erscheint hier. Der Checkout nutzt nie die erste Adresse (die, die diese Wallet zeigt), und eine Zahlung von vor einer Rechnung wird nie für sie gezählt.

## Aktivität

Jeder Coin und Token hat seine Aktivität: empfangen, gesendet, fehlgeschlagen, mit Betrag und Uhrzeit. Tippe auf eine Zeile, um sie zu öffnen – die Transaktions-ID, die Gegenseite und die Netzwerkgebühr, jeweils kopierbar – und **Im Explorer ansehen**. Solana-Coins und -Token kommen aus dem Netzwerk; Ethereum- und BNB-Token werden aus dem Netzwerk gelesen und auf diesem Telefon gespeichert (**Älter** liest weiter zurück); ETH selbst kommt aus dem öffentlichen Index von Blockscout, mit **Älter** für mehr. Für BNB und andere Netzwerke füge unter **… → Netzwerke und Nodes** die API eines Explorers hinzu (jede Etherscan-kompatible Adresse mit deinem Schlüssel, zum Beispiel die von BscScan), dann erscheint alles Empfangene und Gesendete; ohne sie erscheint nur, was du von hier gesendet hast. Monero kommt aus dem eigenen Scan deines Geräts.

## Mehr (…)

- **Öffentliche Schlüssel** (Monero, Wownero): die Adresse, der öffentliche Spend-Key und der öffentliche View-Key – sicher zum Teilen. Der private View-Key lässt, nachdem du bestätigt hast, dass du es bist, eine Nur-Ansehen-Wallet sehen, was ankommt, ohne es auszugeben. Andere Coins zeigen ihre Adressen.
- **Wiederherstellungsphrase anzeigen**: Die 12 Wörter öffnen sich unter Verschlüsselung → Schlüsselsätze. Für Monero und Wownero wählst du: **12 Wörter** (alle Wallets des Schlüsselsatzes) oder **25 Wörter** (der eigene Seed dieses Coins, im Fenster angezeigt).
- **Schlüsselsatz**: welche 12 Wörter die Wallet nutzt. Jeder Schlüsselsatz hat eigene Wallets – andere Adressen, anderes Guthaben.
- **Netzwerke und Nodes**: der Node jedes Netzwerks, ob er antwortet, und **Meinen Node verwenden** für deinen eigenen. Für EVM-Netzwerke außerdem die **Explorer-API**, die die Aktivität füllt.
- **Ab einem Datum scannen** (Monero): siehe oben.
- **Von diesem Telefon entfernen**: löscht die Wörter des Schlüsselsatzes nur von diesem Telefon. Das Guthaben bleibt, wo es ist, und die Wörter holen es zurück.

## Bestätige, dass du es bist

Das Anzeigen von Wörtern oder Schlüsseln und das Senden von Geld fragen zuerst – direkt im Fenster: dein Fingerabdruck oder Gesicht oder deine App-Sperre-PIN auf dem Ziffernblock dort (die Tastatur des Telefons öffnet sich nicht).

## Nodes

Die App fragt standardmäßig öffentliche Nodes: PublicNode für Solana, Ethereum und BNB Smart Chain (der eigene Endpunkt der Solana Foundation lehnt Webbrowser ab, daher ist er nur ein Ausweich), den Node von Cake Wallet für Monero und den des Wownero-Projekts (node.wownero.org). Ein Node sieht deine IP-Adresse und nach welchen Adressen du fragst; dein eigener Node sieht nur dich. Im Browser muss ein Node Webseiten erlauben, ihn zu fragen – Monero-Nodes tun das nicht, daher liest die Web-App Monero über deinen Vexyline-Host. Auf einem Telefon mit eingestelltem eigenem Monero-Node fragt das Telefon ihn direkt.

Dein eigener Monero- oder Wownero-Node: Im Browser fragt dein Host ihn für dich (eine Webseite kann das nicht), und die Zeile unter Netzwerke sagt, ob er geantwortet hat – und wenn nicht, warum (solange wird der Standard genutzt). Ein Node des anderen Netzwerks – ein Wownero-Node, als Monero-Node eingestellt – wird mit diesem Grund abgelehnt (er würde jeden Block unlesbar machen). Wenn die öffentlichen Endpunkte von Solana Token-Guthaben (USDT, USDC) verweigern, fragt dein Host danach. Ist ein Netzwerk nicht erreichbar, erscheint unter dem Guthaben ein Button **Erneut versuchen**.

**Netzwerk hinzufügen** (unter Netzwerke und Nodes) fügt jedes EVM-Netzwerk hinzu, wie in MetaMask: Name, Node-Adresse, Chain-ID, Coin-Symbol und (optional) Explorer. Die App fragt den Node zuerst nach seiner Chain-ID und lehnt einen Node ab, der für eine andere Chain antwortet. Seine Coin erscheint dann unter **+**, und seine Token lassen sich per Adresse hinzufügen.

## Dieselbe Wallet in anderen Apps

```figure:steps
key | Solana | In Phantom, Solflare oder Backpack: mit den 12 Wörtern importieren. Das erste Konto ist deins (m/44'/501'/0'/0').
layers | Ethereum, BNB | In MetaMask, Rabby oder Trust: mit den 12 Wörtern importieren. Das erste Konto ist deins (m/44'/60'/0'/0/0).
lock | Monero | In Cake Wallet: Wiederherstellen → Monero → BIP39 (12 Wörter). In Feather oder Monero GUI: … → Wiederherstellungsphrase anzeigen → 25 Wörter.
words | Wownero | In einer Wownero-Wallet: … → Wiederherstellungsphrase anzeigen → 25 Wörter.
key | Bitcoin | In BlueWallet, Sparrow oder Electrum: die 12 Wörter als native SegWit-Wallet (BIP84) importieren.
key | Litecoin | In Electrum-LTC, Trust oder Exodus: die 12 Wörter importieren (natives SegWit, m/84'/2'/0').
```

Fragt eine Wallet nach einer **Wiederherstellungshöhe**, wähle ein Datum vor deiner ersten Zahlung. Früher ist immer sicher, nur langsamer.

## Halte sie sicher

- Wer deine 12 Wörter hat, kann nehmen, was in deinen Wallets ist. Gib sie nie auf einer Website ein und schicke sie nie an jemanden. Der Vexyline-Support wird nie danach fragen.

## Woher die Schlüssel kommen

Deine Wallet-Schlüssel folgen offenen Standards: BIP-39 macht aus den Wörtern einen Seed; SLIP-10 und BIP-32 erzeugen daraus den Schlüssel jedes Coins.

| Coin | Pfad | Wie in |
| --- | --- | --- |
| Solana | m/44'/501'/0'/0' | Phantom, Solflare, Backpack |
| Ethereum, BNB Smart Chain | m/44'/60'/0'/0/0 | MetaMask, Rabby, Trust |
| Monero | m/44'/128'/0'/0/0, dann sc_reduce32 | Cake Wallet (BIP39), Spice, Unstoppable |
| Wownero | m/44'/417'/0'/0/0, dann sc_reduce32 | sein 25-Wörter-Seed in jeder Wownero-Wallet |
| Bitcoin | m/84'/0'/0'/0/0 (natives SegWit) | BlueWallet, Sparrow, Electrum |
| Litecoin | m/84'/2'/0'/0/0 (natives SegWit) | Electrum-LTC, Trust, Exodus |
