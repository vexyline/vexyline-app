# Asystenci w innych aplikacjach i hosting twoich projektów

## Używaj asystenta w innej aplikacji

Asystent, który odpowiada na hoście, może też odpowiadać w dowolnej aplikacji lub witrynie, z własnymi
instrukcjami, modelami, Biblioteką i narzędziami. Otwórz edytor asystenta → kartę **Połącz** (pojawia się
dla asystenta, który odpowiada na hoście, gdy zostanie zapisany). Jeśli host nie ma jeszcze asystenta, utworzenie klucza najpierw przekazuje mu ustawienia asystenta (tak jak **Odpowiada na hoście**); asystent, którego model działa tylko na twoim telefonie, musi najpierw dostać model od dostawcy.

**Nowy klucz** tworzy jeden z trzech rodzajów:

- **Witryna** – dla dymka czatu na stronie internetowej. Wpisz witryny, na których odpowiada (`velora.example`,
  `www.velora.example`); każdą inną odrzuca. Skopiuj pokazany kod i wklej go przed
  `</body>`:
  `<script src="https://YOUR-HOST/v1/widget.js" data-key="vxw_…" data-title="Help" async></script>`.
  Każdy odwiedzający dostaje własną prywatną rozmowę.
- **Serwer aplikacji** – dla własnego serwera twojej aplikacji (tajny klucz, `vxa_…`; nigdy nie umieszczaj go na stronie WWW ani
  w aplikacji mobilnej). Twój serwer rozpoczyna rozmowę (`POST /v1/api/conversations`), wysyła wiadomości
  (`POST /v1/api/conversations/ID/messages` z `"wait": 60`, aby dostać odpowiedź, albo `"stream": true`, aby
  otrzymywać ją w trakcie pisania) i je odczytuje (`GET …/messages?after=SEQ`).
**Gdzie pojawiają się jego rozmowy.** Każda rozmowa to pokój: domyślnie wśród twoich pokoi.
Klucz Witryny lub Serwera aplikacji może zamiast tego umieszczać je na **serwerze**, którym zarządzasz, w **przestrzeni**, którą
wybierzesz – np. w przestrzeni „Wsparcie” ze zgłoszeniami, którą widzą i obsługują osoby z serwera mające do niej dostęp.
Asystent musi być jednym z asystentów tego serwera.

- **Agent (MCP)**: pozwala agentowi AI używać asystenta, tak jak token bota pozwala programowi używać
  bota Telegram. Claude Code, Cursor, Claude Desktop albo twój własny agent łączy się przez Model
  Context Protocol (`https://YOUR-HOST/v1/mcp`, klucz `vxm_…`). Wybierz, co może robić:
  - **Pytaj**: rozmawiać z asystentem i czytać te rozmowy.
  - **Jego narzędzia**: bezpośrednio wywoływać narzędzia aplikacji asystenta.
  - **Budować wewnątrz serwera**: agent staje się modelem tego asystenta na JEDNYM wybranym serwerze
    (asystent musi być jednym z asystentów tego serwera, a ty musisz móc zmieniać jego Bibliotekę).
    Porządkuje Bibliotekę w folderach, pisze i przenosi pliki projektów, wdraża hostowane projekty
    i czyta ich logi, zapisuje workflow, a przy włączonych **Poleceniach** uruchamia polecenia —
    jako ty, z twoimi uprawnieniami. Wszyscy na serwerze widzą każdy krok na żywo na górze jego Biblioteki.
    Konektory claude.ai przyjmują adres zamiast nagłówka: karta podaje też
    `https://YOUR-HOST/v1/mcp/k/vxm_…` — zawiera klucz, więc chroń go jak klucz.
    Nadaje też serwerowi kształt: przestrzenie, pokoje (z asystentami w nich), role, **nowych asystentów**, którzy odpowiadają na hoście jak ten, z własną nazwą i instrukcjami — nigdy z jego maszyną ani Poleceniami — oraz ich cele. Każda rzecz wymaga tego samego uprawnienia co w aplikacji (Dodawanie asystentów dla nowego asystenta; agent tworzy najwyżej 24 na serwer); zmienia tylko twoich własnych asystentów.
    Może podłączyć jednego z twoich asystentów do hostowanej aplikacji (czat sklepu z jego narzędziami): klucz i sekrety narzędzi trafiają prosto do zmiennych projektu i nikt ich nie widzi. Usuwa tylko to, co zrobił agent tego samego asystenta, oraz puste foldery.

  Wyłączone grupy i limit na minutę obowiązują jak dla każdego klucza. Po utworzeniu klucza
  karta pokazuje polecenie do wklejenia (`claude mcp add --transport http … --header "Authorization:
  Bearer vxm_…"`) i JSON dla innych klientów. Rozmowy agentów też są pokojami: czytaj na bieżąco albo
  włącz się.

Klucz jest pokazywany **raz** – skopiuj go wtedy. **Unieważnij** zatrzymuje go od razu. Dla każdego klucza możesz wybrać,
czego asystent **nie** może używać w tych rozmowach (wyszukiwanie w sieci, polecenia na maszynach,
obrazy, dokumenty, projekty, połączone narzędzia, narzędzia samej aplikacji…), oraz czy asystent
odpowiada pierwszy, czy **pierwsi odpowiadają ludzie** (wtedy odpowiada tylko zawołany po imieniu).

### Ludzie i asystent razem

Każda rozmowa z aplikacji jest też jednym z twoich pokoi, nazwanym od odwiedzającego i klucza. Czytaj
na bieżąco; gdy tam napiszesz, odwiedzający widzi twoją wiadomość, a asystent milknie na 30
minut (potem znów odpowiada, albo od razu, jeśli klucz mówi, że pierwsi odpowiadają ludzie, a odwiedzający
o to poprosi). Tak działa czat wsparcia: asystent odpowiada, na co potrafi, a człowiek się włącza.

### Narzędzia samej aplikacji

**Dodaj narzędzie** daje asystentowi akcję na serwerze twojej aplikacji: nazwę (`search_products`), co
robi, jej adres i parametry (JSON Schema). Gdy asystent jej potrzebuje, host wysyła
`{ tool, arguments, conversation }` na ten adres z `X-Vexyline-Timestamp` i
`X-Vexyline-Signature: sha256=HMAC(secret, "timestamp.body")` – sprawdź podpis sekretem
pokazanym przy dodawaniu narzędzia. To, co odpowie twój serwer, czyta asystent. Na Vexyline
Cloud adres musi być https i publiczny.

## Aplikacje, które robią coś za ciebie

Aplikacja w twojej Bibliotece może oferować akcje: kreator kart rysuje kartę, konwerter konwertuje. Poproś w rozmowie, na przykład „zrób kartę z napisem Wydaliśmy”: aplikacja działa w tle, a obraz pojawia się w odpowiedzi i w Bibliotece. Aplikacja widzi tylko to, o co poproszono, nic więcej twojego. Na początek poproś o aplikację do tworzenia kart. Jej informacje pokazują, co potrafi. Aby to wyłączyć dla aplikacji, otwórz jej ustawienia i wyłącz **Asystenci mogą czytać udostępnione dane**.

## Każda zmiana projektu jest zachowywana

Na hoście zachowywana jest każda zmiana projektu w Bibliotece serwera — jeden krok na każdą odpowiedź
asystenta lub sesję edycji osoby. Poproś asystenta:

- „Co się dziś zmieniło w sklepie?” — każda zmiana, kto ją zrobił i jakie pliki.
- „Pokaż, co się zmieniło w cart.js” — wiersz po wierszu.
- „Przywróć cart.js do stanu z rana” — albo cały projekt. Przywrócenie to też zmiana: nic nie ginie.
- „Wypróbuj nowy wygląd na gałęzi” — gałąź to kopia zmieniana osobno od projektu; działająca aplikacja
  zostaje bez zmian. „Scal gałąź” przenosi jej zmiany, plik po pliku i wiersz po wierszu, zachowując to,
  co zmieniło się w międzyczasie. Jeśli obie strony zmieniły te same wiersze, asystent powie gdzie i
  zapyta, co zostawić.

W aplikacji menu ⋯ projektu → **Historia** pokazuje tę samą oś czasu: stuknij zmianę, by zobaczyć jej wiersze i przywrócić tę wersję, albo scal gałąź z jej karty. Nieudaną zmianę można cofnąć osobno: stuknij ją → **Cofnij tę zmianę**. To, co zrobiła, zostaje cofnięte, a wszystko zmienione później zostaje; jeśli późniejsza zmiana dotknęła tych samych wierszy, nic się nie zmienia, a aplikacja podaje pliki. Asystent zrobi to samo na prośbę: „Cofnij to, co zmieniłeś w kasie”. Przy gałęzi **Zobacz, co zmienia** pokazuje, co wniesie scalenie; przy każdej zmianie **Porównaj z obecnym** pokazuje wszystko, co zmieniło się od tamtej wersji; a plik usunięty przez zmianę można przywrócić osobno — ze strony tej zmiany.

Usunięcie projektu usuwa też jego historię.

## Opublikuj w sieci

Aplikacja, projekt witryny albo zaimportowana strona (`.html`) może być w sieci w minutę, pod
własnym adresem. Bez serwera i bez kontenerów: Vexyline serwuje jej pliki takie, jakie są.

1. Na elemencie w Bibliotece (albo gdy jest otwarty): **⋯ → Opublikuj w sieci**. Okno sprawdza pliki i
   proponuje tylko to, co do nich pasuje: stronę lub witrynę z jej plików, zbudowaną grę jako stronę, projekt
   z `docker-compose.yml` z kontenerami. Gra jeszcze niezbudowana mówi, żeby najpierw ją zbudować;
   pliki, które nie mogą trafić do sieci, mówią to zamiast proponować stronę. To, co już jest w sieci, pokazuje
   zamiast tego **W sieci – gdzie działa**.
2. Wybierz gdzie, jeśli masz więcej niż jeden host (Vexyline Cloud jest pierwsza), oraz **nazwę adresu**,
   albo zostaw puste, a zostanie utworzona z nazwy: `https://NAME.vexy.online` na Vexyline
   Cloud, `https://NAME.<apps domain>` na twoim hoście.
3. **Opublikuj**. Okno pokaże adres z **Otwórz** i **Kopiuj link**.

To, co trafia do sieci, jest kopią. Po zmianie aplikacji otwórz to samo okno i stuknij **Aktualizuj**. Nowa
nazwa adresu w polu przenosi ją tam (stara przestaje odpowiadać). **Wycofaj z sieci** ją usuwa.

- **Aplikacja** idzie jako swoja strona. Każdy z linkiem otwiera ją w przeglądarce, bez konta. To,
  co zapisuje, zostaje w przeglądarce tej osoby, i nie może korzystać z twoich danych Vexyline.
- **Projekt** idzie z folderu, który ma jego `index.html`: sam projekt albo jego folder `dist/`,
  `build/`, `out/` lub `public/` (najpierw go zbuduj). Adresy bez pliku (`/about`) otwierają jego
  `index.html`, więc aplikacje jednostronicowe działają. Jego pliki `.env`, klucze, zależności i `.git` nigdy nie idą.
- Na Vexyline Cloud każdy plan ma **jedną** witrynę do 10 MB; **Plus** i **Pro** mają 25 po
  maks. 100 MB każda. Host, który prowadzisz sam, nie ustala limitu; potrzebuje domeny aplikacji
  (`VEXYLINE_APPS_DOMAIN`).

Dla tego, co musi działać bez przerwy (proces serwera, baza danych), to samo okno prowadzi dalej: **Uruchom w kontenerach**
dla projektu z twojej Biblioteki lub Biblioteki serwera (poniżej), oraz **Maszyny w chmurze** na Vexyline Cloud.

Gdy jest w sieci, **⋯** elementu mówi **W sieci – gdzie działa**: otwiera **Vexyline Cloud**
z twoimi maszynami i wszystkim, co tam masz w sieci – witrynami i projektami – każde ze swoim
adresem (Ustawienia → **Maszyny i projekty** pokazuje to samo, ze wszystkich hostów). Zatrzymany projekt
nie jest już pokazywany jako w sieci. Asystent też może opublikować aplikację za ciebie
(gdy go o to poprosisz).

## Hostuj swoje projekty

Projekt zrobiony gdziekolwiek – w Claude Code, w innym edytorze, przez asystenta w przestrzeni roboczej – może działać
na twoim hoście lub na Vexyline Cloud, z **twojej własnej Biblioteki** albo z Biblioteki serwera. Z twojej własnej
Biblioteki działa na hoście, z którym synchronizuje się twoja Biblioteka, z plików, które Biblioteka tam zsynchronizowała (najpierw włącz
synchronizację Biblioteki; okno to powie, jeśli jego pliki jeszcze się nie zsynchronizowały).

1. **Zaimportuj** projekt jako przestrzeń roboczą do swojej Biblioteki lub Biblioteki **serwera**: `.zip` jego folderu
   (zależności, wyniki budowania, `.git` i pliki `.env` są pomijane – sekrety idą do
   zmiennych projektu). Aby wgrać nowszą wersję: na projekcie w Bibliotece **⋯ → Aktualizuj z nowszego .zip**
   – wymienia, co dodano, zmieniono i usunięto. Projekt z twojej własnej Biblioteki: zaimportuj
   nowszy `.zip` o tej samej nazwie pliku do tego samego folderu – projekt zostanie zaktualizowany na miejscu
   (pliki, których nie ma w `.zip`, są usuwane), nigdy jako druga kopia.
2. Na projekcie w Bibliotece: **⋯ → Opublikuj w sieci → Uruchom w kontenerach → Host „…”**. Potrzebuje `docker-compose.yml`. Vexyline znajduje
   usługę, która odpowiada w sieci (o nazwie `web`, `app` lub `frontend` z portem), albo wskazujesz ją w
   `vexyline.json`: `{ "expose": { "service": "web", "port": 3000 } }`.
3. Ustaw jego **zmienne** (to, co zawierał jego `.env`): pojedynczo, **Wklej listę** (`NAME=value` w każdym wierszu;
   `export`, cudzysłowy i komentarze `#` są rozumiane; niezrozumiane wiersze są wymienione) albo **Z pliku .env**.
   Są zapieczętowane na hoście; pokazywane są tylko nazwy.
4. **Wdróż** w oknie projektu (**Wdróż ponownie** po aktualizacji). **Pokaż ostatnie wiersze**
   pokazuje jego log; **Zatrzymaj** i **Usuń** też tam są. Projekt działa w izolacji: bez uprzywilejowanych kontenerów, bez sieci hosta, bez folderów
   hosta, bez dodatkowych uprawnień; osiągalna jest tylko jego usługa WWW, przez Vexyline; pamięć i
   CPU są ograniczone przez plan.

**W jednej z twoich maszyn w chmurze** (Vexyline Cloud). Na Vexyline Cloud projekt działa w jednej z twoich
maszyn w chmurze – tej samej, w której twoi asystenci uruchamiają polecenia. Nowy projekt trafia do pierwszej
maszyny; wiersz **Maszyna** w oknie przenosi go do innej (gdy nie masz jeszcze maszyny: **Nowa maszyna w chmurze**). Projekt,
który już działa we własnych kontenerach, działa tam dalej, dopóki nie wybierzesz maszyny. W
maszynie **Wdróż** ją uruchamia, umieszcza w niej pliki projektu i startuje aplikację, a adres projektu
odpowiada stamtąd:

- startuje przez `"start"` w `vexyline.json` (`{ "start": "node server.js" }`); w przeciwnym razie przez skrypt `start`
  z `package.json` (najpierw instalowany – i budowany, jeśli ma skrypt `build`); w przeciwnym razie przez swój **Dockerfile**:
  to, czego jego folder potrzebuje do instalacji (`package.json`, `requirements.txt`), potem jego `CMD` – witryna budowana
  w jednym etapie i serwowana przez nginx w ostatnim jest budowana, a potem serwowany jest jej folder wyjściowy; w przeciwnym razie folder
  z `index.html` jest serwowany jako witryna;
- aplikacja musi nasłuchiwać na `$PORT` (8080), na wszystkich adresach (`0.0.0.0`); jej zmienne są w jej
  środowisku;
- maszyna uruchamia **jedną** aplikację: pozostałe usługi z `docker-compose.yml` (baza danych) tam nie
  startują – wpisz adres bazy danych do zmiennych;
- używa rozmiaru maszyny; maszyna nie jest usypiana, dopóki hostuje działający projekt;
  **Pokaż ostatnie wiersze** pokazuje, co napisała aplikacja;
- wdrożenie ma 30 minut; przerwane przez restart hosta mówi o tym, a **Wdróż** znów działa;
- **jego budowanie**: `"build"` w `vexyline.json` (`{ "build": "npm ci && npm run build", "start": "npm start" }`) uruchamia się najpierw, do 25 minut; start potem tylko startuje. Nieudane budowanie pokazuje, co wypisało;
- **baza danych w maszynie**: zainstalowane są PostgreSQL i Redis (oraz Node 22 i Python 3). Polecenie startu uruchamia to, czego potrzebuje — `vexy-service postgres --port 5432 --user store --password "$DB_PASSWORD" --db store`, `vexy-service redis --port 6379` — tylko na 127.0.0.1, Postgres z hasłem nawet tam;
- **jego dane**: `$VEXY_DATA` to własny folder projektu w maszynie, poza jego plikami — bazy danych, przesłane pliki, wszystko, co przechowuje. Zostaje przy **Wdróż ponownie** i **Zatrzymaj**; **Usuń** go kasuje;
- **w Vexyline**: **Otwórz w Vexyline** na jego karcie dodaje go do twojej Biblioteki jako aplikację; agent budujący na serwerze dodaje go do Biblioteki serwera, dla wszystkich tam (`hosting_app`).

Na hoście, który prowadzisz sam (bez maszyn w chmurze), projekt działa we własnych kontenerach, ze swojego
`docker-compose.yml`, jak opisano wyżej.

**Jego dane.** Projekt przechowuje dane w nazwanych wolumenach swojego `docker-compose.yml` (w
`volumes:` bazy danych). Przetrwają **Wdróż ponownie**, **Zatrzymaj** i aktualizacje hosta; usuwa je tylko **Usuń**
(potwierdzenie to mówi). Pliki zapisane w kontenerze bez wolumenu giną,
gdy kontener jest tworzony od nowa. Okno projektu wymienia jego wolumeny w sekcji **Dane**:

- **Pobierz dane** – wszystkie wolumeny w jednym `.tar.gz`, folder na wolumen (`db_data/…`).
- **Wgraj dane** – takie archiwum do tego lub innego projektu (migracja albo kopia, żeby coś
  wypróbować): każdy folder nazwany jak jeden z wolumenów projektu zastępuje zawartość tego wolumenu;
  inne foldery są pomijane i wymienione. Projekt się na to zatrzymuje i potem startuje ponownie. Uruchom projekt
  najpierw raz, żeby jego wolumeny istniały.

Projekt może używać tylko własnych wolumenów, nigdy wolumenów innego projektu ani hosta.

Odpowiada pod `https://NAME.<apps domain>` – na Vexyline Cloud `https://NAME.vexy.online`. NAME to
**nazwa adresu** projektu: utworzona z jego nazwy albo wybrana w oknie (**Zmień nazwę adresu**:
3–40 małych liter, cyfr i myślników; niektóre nazwy są zarezerwowane przez usługę). Stara
nazwa od razu przestaje odpowiadać.

**Połączenia na żywo (WebSockets)** – czaty, aktualizacje na żywo, socket.io – docierają do projektu, gdy je
włączysz w jego oknie albo przez `"websockets": true` w `vexyline.json` (odczytywane przy każdym wdrożeniu). Są
domyślnie wyłączone. Każdy projekt ma limit otwartych połączeń, a połączenie, przez które przez 10 minut nic nie
płynie w żadną stronę, jest zamykane (biblioteka twojej aplikacji połączy się ponownie). Aby użyć własnej domeny, dodaj ją do projektu i utwórz
wymienione rekordy u swojego dostawcy DNS:

- rekord **TXT** `_vexyline-challenge.yourdomain.com` z pokazaną wartością (dowodzi, że jest twoja);
- dla subdomeny (`shop.yourdomain.com`) **CNAME** na `NAME.<apps domain>`;
- dla gołej domeny (`yourdomain.com`) rekordy **A / AAAA** na pokazane adresy (albo ALIAS /
  ANAME / spłaszczony CNAME, jeśli twój dostawca DNS go oferuje).

Potem **Sprawdź**. Certyfikat (https) tworzy się automatycznie przy pierwszej wizycie.

**Otwórz w Vexyline** (na działającym projekcie) dodaje go do twojej Biblioteki jako **aplikację**: otwiera się w
Vexyline jak twoje inne aplikacje, jako strona WWW (witryna nie ma dostępu do własnych danych Vexyline, w przeciwieństwie
do aplikacji zbudowanych w Bibliotece).

Na Vexyline Cloud hosting jest częścią **Plus** i **Pro**, bez limitu liczby projektów: gdy
działają, dzielą moc obliczeniową chmury twojego planu z twoimi maszynami w chmurze (zob. „Maszyny w chmurze” w
Serwerach). Każdy projekt ma w swoim oknie **Rozmiar** (procesor i pamięć); nowy rozmiar obowiązuje od
następnego **Wdróż**, a wdrożenie, które przekroczyłoby pulę, mówi, czego zabrakło. Na hoście, który prowadzisz
sam, działa ich tyle, ile zmieści jego maszyna.

## Vexyline Cloud: twoje konto

**Utwórz konto** (na pierwszym ekranie albo w Pokojach przez „Połącz host lub konto”) tworzy
konto w Vexyline Cloud: identyfikator (po którym ludzie cię znajdują i wspominają), twoje imię, e-mail (na
kody i resetowanie hasła – nigdy niepokazywany innym) i hasło. **Zaloguj się** przyjmuje twój identyfikator albo
potwierdzony e-mail. **Nie pamiętasz hasła?** wysyła kod na ten e-mail. **Użyj innego serwera**
loguje cię zamiast tego do hosta, który prowadzisz ty lub twój zespół.

**Twoje konto na vexyline.com** (Ustawienia → stuknij swój profil u góry → **Ustawienia konta**) otwiera witrynę już
zalogowaną, jednorazowym linkiem ważnym dwie minuty. Tam widzisz swój plan i kredyty,
możesz je kupić w sieci oraz kupić licencję na uruchamianie Vexyline na własnych serwerach twojej organizacji.

**Gdy plan się kończy**, tego dnia nic nie znika. Dostajesz e-mail tydzień wcześniej i dzień wcześniej (dla
planu kupionego na stronie; Google Play odnawia sam), potem **7 dni karencji**, w czasie których
wszystko działa dalej. Potem twoje konto ma limity planu Free: maszyny w chmurze usypiają, a
projekty się zatrzymują, ale ich pliki są **przechowywane 60 dni**; tydzień przed końcem tego okresu dostajesz
przypomnienie, i dopiero wtedy maszyny w chmurze są usuwane (twoja Biblioteka i pliki projektów zostają). Jeśli
Google Play nie może obciążyć twojej subskrypcji, e-mail prosi o aktualizację metody płatności.

Wszystko na twoim telefonie działa bez Cloud; zalogowanie łączy ją jak każdy host, żeby twoje
pokoje, serwery i Biblioteka mogły się synchronizować.

Aby **usunąć konto**: Ustawienia → stuknij swój profil → **Ustawienia konta** → **Usuń moje konto**, potem twoje
hasło. Twoje projekty i maszyny się zatrzymują, klucze są wymazywane, opuszczasz każdy serwer, a każde
urządzenie zostaje wylogowane. Wylogowanie się z urządzenia (aplikacji, strony albo panelu zespołu) usuwa je też z twojej
listy Urządzeń. Serwery, których jesteś właścicielem, trzeba najpierw usunąć (albo przekazać). Wiadomości, które napisałeś w
pokojach z innymi, zostają tam jako „Usunięte konto”.

## Vexyline na twoim komputerze

**Aplikacja desktopowa** dla Windows, macOS i Linuksa to ta sama aplikacja co w sieci, we własnym oknie,
plus to, czego karta przeglądarki nie potrafi: **modele GGUF na twoim komputerze** przez llama.cpp (Ustawienia → Modele na
tym urządzeniu – odpowiadają jako „Na tym urządzeniu”, prywatnie i offline), pobieranie prosto do twojego
folderu Pobrane, linki w twojej własnej przeglądarce, powiadomienia systemu, jedno okno (ponowne otwarcie
je pokazuje). Pobierz ją z vexyline.com: Windows (.msi lub .exe), macOS (.dmg – Apple silicon lub Intel),
Linux (.deb, .rpm, .AppImage; na Arch Linux `yay -S vexyline-desktop-bin`). Loguje się do Vexyline
Cloud lub dowolnego hosta jak aplikacja na telefon.

Linki zaczynające się od **vexyline://** otwierają się w aplikacji desktopowej – zaproszenia, parowanie, pokój
(`vexyline://rooms/<id>`), udostępniony element, dowolna strona (`vexyline://settings/gguf`); gdy aplikacja jest otwarta,
link trafia do jej okna. Na telefonie te same linki otwierają aplikację, podobnie adresy app.vexyline.com
pokoi, Biblioteki i udostępnionych elementów, gdy aplikacja jest zainstalowana.

**Aktualizacje:** na Windows, macOS i w AppImage aplikacja sama szuka nowej wersji i proponuje
**Uruchom ponownie i zaktualizuj** (każda aktualizacja jest podpisana; aplikacja to sprawdza). Pakiety .deb, .rpm i AUR są
aktualizowane przez twój menedżer pakietów – aplikacja mówi, kiedy wyszła nowa wersja. **Ustawienia → O aplikacji → Sprawdź aktualizacje**
sprawdza od razu. O aplikacji linkuje też **kod źródłowy**: aplikacje są open source (AGPL-3.0).

## Vexyline w przeglądarce

Otwórz **app.vexyline.com** w dowolnej przeglądarce i zaloguj się tym samym kontem: pokoje, serwery,
asystenci, Biblioteka, połączenia i wiadomości głosowe tam działają (przeglądarka za pierwszym razem pyta o mikrofon).
Dopóki karta Vexyline jest otwarta – nawet w tle – nowe wiadomości pojawiają się jako
powiadomienia przeglądarki, jeśli na nie pozwolisz. Pliki (zdjęcia, nagrania, projekty) są przechowywane w tej
przeglądarce między wizytami, w ramach miejsca, jakie przeglądarka daje witrynie; wyczyszczenie danych witryny je
usuwa. Tokeny logowania zostają w pamięci tej witryny. **Ustawienia → Dane i pamięć → Zachowaj moje dane** prosi
przeglądarkę, by ich nie czyściła, gdy dysk jest prawie pełny.

Bez konta, przez „Wypróbuj bez konta”, Vexy i tak odpowiada darmowym modelem Vexyline Cloud.

Vexyline działa **w jednej karcie naraz**. Otwórz ją w drugiej karcie, a ta karta to powie, z **Użyj tutaj**:
stuknij, a aplikacja przeniesie się do tej karty (druga ustępuje). W przeglądarce **Enter** zaczyna nowy wiersz,
a **Shift+Enter** (lub Ctrl/⌘+Enter) wysyła wiadomość. Plany i kredyty kupowane w aplikacji webowej otwierają kasę na
vexyline.com, już zalogowaną.

Pliki działają jak w każdej przeglądarce: **Pobierz** zapisuje przez przeglądarkę, a **Udostępnij** otwiera arkusz udostępniania telefonu (na komputerze pobiera). W grafie Biblioteki kółko myszy przybliża. Zalogowany w aplikacji webowej? vexyline.com/account też cię zaloguje, bez hasła. To, co przechowuje aplikacja webowa (pokoje, ustawienia, jak daleko przeczytano każdy pokój), jest w pamięci tej przeglądarki dla witryny; jeśli przeglądarka ją wyczyści, pokoje na hoście wrócą z hosta. Gdy pojawi się nowa wersja aplikacji webowej, powiadomienie zaproponuje **Przeładuj** — nic nie zginie.

To, co wymaga samego telefonu, nie jest oferowane w przeglądarce: modele na urządzeniu, tłumaczenie
i rozpoznawanie mowy na urządzeniu, powiadomienia przy zamkniętej przeglądarce, odblokowanie odciskiem palca i maszyny
w twojej sieci lokalnej.

## Centrum pomocy

**help.vexyline.com** odpowiada na podstawie tego samego podręcznika – szukaj w dużym polu – i ma formularze na
resztę: nie mogę się zalogować, plany i płatności, zgłaszanie treści na Vexyline Cloud, twoje dane, coś,
co nie działa, hosting i domeny. Każdy formularz daje link do śledzenia zgłoszenia i odpowiadania;
odpowiedzi przychodzą też e-mailem.

**Kilka projektów na jednej maszynie Cloud**: każdy ma własny port w maszynie (do ośmiu naraz), więc każdy adres otwiera własną aplikację. Na serwerze każdy członek, który może widzieć jego Bibliotekę, widzi projekty serwera — kto hostuje każdy, jego adres i stan; tylko właściciel go wdraża, zatrzymuje lub usuwa (działa na jego maszynach i w jego planie).

## Vexyline Chess

Vexyline Chess to pełna aplikacja szachowa, rysowana przez samą aplikację, dostarczana jako osobny plik: w Bibliotece stuknij **+** → **Importuj z plików** i wybierz `vexyline-chess.zip` — trafi tam jako aplikacja. Zaimportowanie nowszego `.zip` o tej samej nazwie ją aktualizuje. Graj online z osobami z rozmowy na Twoim hoście (każdy ruch jest sprawdzany po obu stronach: właściwy gracz, następny ruch, ta sama pozycja, ruch zgodny z zasadami), z komputerem na trzech poziomach albo we dwoje na jednym urządzeniu. Otwieraj partie z Lichess, Chess.com lub dowolnej aplikacji (PGN), zapisuj swoje i sprawdzaj swój bilans oraz ranking. Pasek obok szachownicy pokazuje, jak wygląda partia: ocena Stockfisha z chmury Lichess, gdy zna pozycję, a w przeciwnym razie szacunek samej aplikacji (to jest zaznaczone). **Analizuj** pyta asystenta o Twoją partię, a asystent może rysować na szachownicy: strzałki, pola, mapę ciepła i krótkie znaki. W sekcji **Wygląd** wybierz szachownicę i zestaw figur. Jak każdą aplikację możesz ją zmieniać lub rozwijać z asystentem.
