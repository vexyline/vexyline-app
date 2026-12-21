# Hosty i serwery Vexyline

Dwie różne rzeczy dzielą jedno słowo, więc aplikacja je rozróżnia:

- **host** to backend Vexyline – chmura Vexyline albo `vexyline-server` działający na twoim własnym komputerze. To tam synchronizują się twoje urządzenia i tam żyją serwery. Hosty są w **Ustawienia → Połączenia**.
- **serwer** to wspólna przestrzeń z pokojami, ludźmi i rolami (jak serwer Discorda). Serwery żyją na hoście i tworzy się je oraz dołącza do nich w **Pokoje → Dodaj**.

Host utrzymuje twoje rozmowy zsynchronizowane między telefonami, tabletami i komputerami – i gości wspólne przestrzenie z pokojami, wieloma osobami i wieloma asystentami, pracę, która trwa, gdy telefon śpi, powiadomienia i połączenia. Możesz prowadzić **własny** (w domu, na komputerze albo NAS-ie) albo korzystać z hostowanego. Aplikacja w pełni działa i bez niego.

## Urządzenia i Połączenia

Ustawienia mają na to dwa miejsca:

- **Urządzenia** – ten telefon i każde urządzenie zalogowane z tobą na każdym hoście: **Połącz ten telefon**, **Dodaj inne urządzenie** (kod QR do zeskanowania na drugim urządzeniu – udostępnij go jako obraz lub link) i **Wyloguj** urządzenie.
- **Połączenia** – hosty, których używa ten telefon: **chmura Vexyline** (gdy dostępna) oraz twoje własne lub niestandardowe hosty, każdy ze swoim stanem (połączony, offline – ponawianie). Kilka naraz to nie problem. Stuknij jeden, aby **Synchronizować moją Bibliotekę**, ustawić e-mail, **Połączyć ponownie**, **Odłączyć**.

## Połącz host

Ustawienia → **Urządzenia i połączenia** (pod Inteligencją) → **Połączenia** → **Połącz host**. Stuknij **aparat**, aby zeskanować kod QR pokazany przez host, albo wklej jego link. Stuknięcie pola otwiera okno na pełną wysokość.

Ponowne połączenie **tego samego hostu** z tego samego telefonu loguje z powrotem urządzenie tego telefonu – nigdy nie dodaje drugiej kopii telefonu do twoich urządzeń. **Odłącz** wylogowuje urządzenie tego telefonu z hostu. Gdy host jest nieosiągalny, Urządzenia proponują **Spróbuj ponownie** zamiast *Dodaj inne urządzenie*.

Pola QR (zaproszenie, nowe urządzenie) mają trzy okrągłe przyciski: **Kopiuj**, **Udostępnij link** i **Udostępnij obraz**.

- **Link parowania** (zalecany): host wypisuje link zaczynający się od `vexyline://pair?` (i kod QR w swoim oknie). Wklej go. Pierwszy telefon, który go użyje, staje się **właścicielem** serwera; możesz wybrać identyfikator, imię i hasło do późniejszego logowania z innych urządzeń (wszystko opcjonalne). Link działa tylko raz i tylko przez pewien czas.
- **Adres i hasło**: dla konta, które ma już hasło – wpisz adres serwera (na przykład `192.168.1.20:7480`), swój identyfikator i hasło.

Aplikacja sprawdza, czy link prowadzi do serwera, który go utworzył; link wskazujący gdzie indziej jest odrzucany, zanim cokolwiek zostanie wysłane.

## Twoje urządzenia

Ustawienia → **Urządzenia**: dla każdego serwera twoje urządzenia na nim, **Dodaj inne urządzenie** (jednorazowy link ważny 10 minut – otwórz go na drugim urządzeniu) i **Wyloguj** urządzenie (od razu traci dostęp). Vexyline Cloud jest na początku listy. Stuknij urządzenie, aby zobaczyć szczegóły – jego system, przeglądarkę lub aplikację, której używa, ostatni adres i kraj (flaga obok nazwy), kiedy się zalogowało, kiedy było ostatnio widziane, czy docierają do niego powiadomienia – a **Wyloguj wszystkie inne urządzenia** usuwa każde urządzenie poza tym (kółko ładowania kręci się do końca). W aplikacji webowej to urządzenie nazywa się „ta przeglądarka”. Ustawienia → **Połączenia** → serwer: **Połącz ponownie**, **Bieżące sesje** (urządzenia zalogowane tylko do tego hostu) i **Odłącz** (ten telefon się wylogowuje; nic na serwerze nie jest usuwane).

**Wylogowano z hostu** (widać *Wylogowano* albo to urządzenie zostało wylogowane z innego): otwórz go w Ustawienia → Połączenia – jest tam pole hasła i **Zaloguj ponownie**. Ten sam host i konto wracają ze wszystkim, co jest na tym urządzeniu; nie trzeba odłączać i łączyć od nowa.

## Kod QR twojego hostu, w każdej chwili

W oknie, w którym działa `vexyline-server`, wpisz `link` i naciśnij Enter: pokazuje kod QR (i link, ważny 10 minut, jednorazowy), który dodaje urządzenie do konta właściciela; `link <handle>` robi to dla innego konta.

## Własny serwer twojej organizacji

Organizacje mogą uruchamiać Vexyline na własnych serwerach z licencją self-hosted: wszystko zostaje na ich maszynach, a aplikacja działa tak samo. Jeśli twój zespół ma taki serwer, zaloguj się przez **Użyj innego serwera** i wpisz jego adres (na przykład `https://cloud.example.com`) albo zeskanuj kod QR udostępniony przez zespół. Aby uzyskać licencję dla organizacji, użyj formularza **Vexyline dla twojej organizacji** w Centrum pomocy. Serwer bez licencji działa w trybie próbnym dla maksymalnie 5 kont.

## Synchronizuj pokój

W pokoju: **⋮ → Synchronizuj…**. Pokój i jego historia trafiają na twój serwer (od najstarszych), a od tej pory wszystko jest zgodne z twoimi innymi urządzeniami: nowe wiadomości, edycje, usunięcia i nazwa pokoju. Pokój utworzony na innym zsynchronizowanym urządzeniu pojawia się tu sam; usunięcie zsynchronizowanego pokoju usuwa go też na innych urządzeniach. **⋮ → Synchronizowany z … – zatrzymaj** to kończy (serwer zachowuje swoją kopię). Wiadomości napisane offline wychodzą, gdy serwer znów jest osiągalny, po kolei, nigdy dwa razy.

Zdjęcia, filmy i nagrania idą razem ze swoimi wiadomościami: każdy plik jest wysyłany raz i pobierany na innych urządzeniach, gdy wiadomość dotrze.

## Synchronizuj swoją Bibliotekę

Ustawienia → **Połączenia** → host → **Synchronizuj moją Bibliotekę**. Wybierz, co ten host przechowuje: dokumenty i notatki, zdjęcia i nagrania, aplikacje, workflowy, projekty (z plikami), twoich asystentów – oraz wszystkie foldery albo tylko niektóre. Host przechowuje to, co synchronizujesz, a ten, kto go prowadzi, może to czytać, więc synchronizuj tylko to, co możesz tam trzymać. Wysyłanie działa jako zadanie, które możesz śledzić w **Zadaniach**. Twoje elementy, foldery, zdjęcia i nagrania trafiają na serwer i pozostają zgodne na każdym urządzeniu, na którym to włączono: nowe elementy, zmiany, zmiany nazw, usunięcia. Jeśli ten sam element zmieniono na dwóch urządzeniach, zanim zdążyły się zsynchronizować, zachowywane są obie wersje – druga pojawia się jako „… (kopia konfliktu)”, a ty zostawiasz tę, którą chcesz. Projekty (przestrzenie robocze, aplikacje z plików) synchronizują się z plikami: zmieniony plik wysyła się chwilę po zapisaniu i trafia na inne urządzenia.

**Usunięcie jest na zawsze.** Usunięty element znika też z hostu, na każdym urządzeniu, i nic z niego tam nie zostaje. Na hoście usuwane jest tylko to, co ty usuniesz: jeśli wiele elementów naraz samo zniknie z urządzenia (aktualizacja, inna karta zapisująca starszą kopię), host je zachowuje i odsyła. Usunięcie zrobione offline jest wysyłane, gdy host wróci.

**Biblioteka serwera** należy do wszystkich: element znika z niej tylko wtedy, gdy ktoś celowo go tam usunie – nigdy dlatego, że zniknął z jednego urządzenia (wylogowanie, wyczyszczona przeglądarka). Usunięcie elementu z Biblioteki serwera jest **na zawsze**: znika dla każdego członka i nic z niego nie zostaje na hoście, więc aplikacja najpierw pyta i to mówi. Usuwać mogą tylko członkowie, którzy mogą zmieniać Bibliotekę. Usunięcie przestrzeni roboczej działającej w sieci jako projekt zostawia projekt działający z jego danymi, ale nie da się go już zaktualizować ani ponownie uruchomić z tych plików.

## E-mail i zapomniane hasło

Twój profil (stuknij swoje imię w Ustawieniach) → **Ustawienia konta**, strona z twoim e-mailem i hasłem (a dla Vexyline Cloud także twoim kontem na vexyline.com i **Usuń moje konto**). Sam profil pokazuje pod opisem wiersz Cloud (połączono, twoje serwery tam, czy Biblioteka się synchronizuje) i trzy przyciski: **Ustawienia konta**, **Plan i kredyty**, **Synchronizacja i urządzenia**. Adres jest zawsze pokazywany ukryty (`al•••@ex•••.com`) – aplikacja nigdy nie pokazuje go w całości.

- **Zmień hasło**: obecne hasło, potem dwa razy nowe. Twoje inne urządzenia logują się ponownie; to zostaje zalogowane.
- **Dodaj / zmień adres e-mail**: nowy adres i twoje hasło. Kod idzie na nowy adres – a jeśli masz już potwierdzony adres, także na stary. Adres zmienia się dopiero po wpisaniu obu kodów, więc nikt, kto ma w ręku tylko twój telefon, nie może przenieść twojego konta.
- **Potwierdź**: niepotwierdzony jeszcze adres pokazuje **Potwierdź e-mail** w Ustawieniach konta – kod idzie na ten adres (aplikacja wciąż pokazuje go ukryty); wpisz go, a adres zostanie potwierdzony.
- Jeden adres e-mail należy do jednego konta. Możesz logować się swoim @identyfikatorem albo adresem.
- **Nie pamiętasz hasła?** (przy logowaniu) wysyła kod na twój adres – nawet taki, którego nigdy nie potwierdziłeś – aby ustawić nowe; potem każde urządzenie loguje się ponownie.

E-maile przychodzą w języku twojej aplikacji. Serwer prowadzony w domu trzyma e-maile w folderze, chyba że jego właściciel podłączy usługę pocztową.

## Serwery: pokoje z innymi ludźmi

**Serwer** to wspólna przestrzeń – twój zespół, rodzina albo klasa – z własnymi pokojami, członkami i uprawnieniami. Żyje na połączonym hoście (twoim domowym albo hostowanym).

- **Utwórz serwer**: na ekranie Pokoje stuknij **Dodaj** (pierwszy dymek górnego paska) → **Utwórz serwer**. Ma własny ekran: nazwę, przeznaczenie, obraz (opcjonalnie) i – przy więcej niż jednym połączonym hoście – host, na którym żyje. Zaczyna z pokojem o nazwie *general*, a ty jesteś jego **właścicielem** (możesz wszystko).
- **Dołącz**: Pokoje → **Dodaj** → **Dołącz do serwera** otwiera *Dołącz do serwera*: link zaproszenia jest wypełniany ze schowka (albo zeskanuj jego kod QR przyciskiem aparatu). Link parowania hostu nie jest zaproszeniem – aplikacja to mówi. Jeśli jesteś nowy na tym hoście, wybierz identyfikator i hasło: twoje konto tam zostaje utworzone przez zaproszenie. Twój telefon musi mieć dostęp do tego serwera (ta sama sieć Wi-Fi, VPN jak Tailscale albo publiczny adres – zapytaj osobę, która go prowadzi).
- **Jego pokoje** pojawiają się na liście Pokoi; stuknij dymek serwera na górnym pasku, aby zobaczyć tylko je. Wiadomości od innych pokazują ich imiona.
- **Nowy pokój**: z wybranym serwerem stuknij okrągły **+** – ten sam ekran Nowy pokój co zawsze, tworzony na serwerze, z wyborem **przestrzeni** (wymaga prawa zarządzania pokojami).
- **Przestrzenie** grupują pokoje serwera (jak foldery): w serwerze **Dodaj** → **Utwórz przestrzeń** otwiera własny ekran (wymaga prawa zarządzania pokojami). Przestrzenie są na górnym pasku po członkach; stuknij jedną, aby zobaczyć tylko jej pokoje, stuknij ponownie, aby zobaczyć wszystkie. Gdy przestrzeń jest otwarta, nowy pokój trafia do niej.
- **Osoba** – członek, kontakt albo ktoś, kto pisał w pokoju: stuknij ją, aby otworzyć JEDEN arkusz profilu: jej imię, **@identyfikator** (stuknij, aby skopiować), host jej konta, kiedy dołączyła, jej **role** (ci, którzy mogą nadawać role, stukają, aby nadać lub odebrać). **⋮** w nagłówku: dodaj lub usuń z **kontaktów**, **Powiadomienia**, **Zablokuj** (przestajesz widzieć jej wiadomości), a dla uprawnionych **Usuń z serwera** (wyrzuć) albo **Zbanuj** (nie może wrócić, nawet z zaproszeniem).
- **Powiadomienia** dla osoby lub serwera: przełącznik, a potem **Wycisz na…** – suwak od 15 minut przez godziny, dni i tygodnie do **na zawsze**; w miarę upływu czasu suwak cofa się razem z nim.
- **Przestrzenie** mają ikonę **#**. Stuknij jedną, a nagłówek ją pokaże; jej **⋮** ma **Edytuj przestrzeń** (nazwa, opis i **domyślni asystenci**), **Nowy pokój** i **Kopiuj link**.
- **Asystent** na górnym pasku serwera: stuknij go, aby zobaczyć pokoje, w których jest; **+** tworzy nowy pokój, w którym już jest. Dodawanie asystenta do pokoju serwera proponuje tylko asystentów serwera.
- **Informacje o serwerze**: stuknij jego obraz i nazwę w nagłówku – arkusz z własnym nagłówkiem (tam są powiadomienia), opisem, członkami, pokojami i przestrzeniami oraz hostem, na którym żyje. Właściciele edytują tam od razu nazwę, opis, **obraz** (stuknij go), **#identyfikator** serwera i **Każdy z linkiem może dołączyć**; **Kopiuj link dołączenia** kopiuje `vexyline://join?…` dla osób na tym samym hoście.
- **Informacje o pokoju** na serwerze wymieniają **osoby, które tam pisały** (bez asystentów), po dwadzieścia naraz z **Pokaż więcej**.

### Wiadomości na żywo, pisanie i alerty

Wiadomości od innych przychodzą **od razu po wysłaniu** (host je wypycha), a gdy ktoś pisze, wiersz pod rozmową mówi **… pisze**. Gdy aplikacja nie jest w tej rozmowie, **powiadomienie na telefonie** pokazuje wiadomość (stuknij je, aby otworzyć pokój) – chyba że ta osoba lub serwer są wyciszeni albo osoba jest zablokowana.

### Kto może się z tobą skontaktować i zablokowane osoby

**Ustawienia → Dostępność → Kto może się ze mną skontaktować** określa, dla twojego konta na każdym hoście (najpierw Vexyline Cloud), kto może **pisać do ciebie i zapraszać cię do pokoi** (pierwsza wiadomość zaczyna pokój, więc to ta sama zasada) i kto może **do ciebie dzwonić**: Wszyscy, Moje kontakty albo Nikt. Host tego pilnuje; osoba, której nie pozwalasz, dowiaduje się tylko, że nie można się z tobą skontaktować w ten sposób. Twoje **kontakty** i osoby, które **blokujesz**, są przechowywane na twoim koncie, więc każde twoje urządzenie ma tę samą listę – **Ustawienia → Bezpieczeństwo i prywatność → Zablokowane osoby** pokazuje je i odblokowuje.

**Wylogowanie** (Ustawienia → **Wyloguj**) wylogowuje to urządzenie także z twoich hostów: pokoje, elementy Biblioteki i kontakty pochodzące z twojego konta znikają z tego urządzenia, razem z wiadomościami (zalogowanie je przywraca), a pokoje utworzone na tym urządzeniu zostają, już bez synchronizacji. Urządzenie, które wylogujesz z innego urządzenia, robi to samo, gdy tylko dowie się, że zostało wylogowane. **Wyloguj z Vexyline Cloud** albo **Wyloguj się z** własnego serwera (ostatni wiersz Ustawień, jeśli logowałeś się przez **Użyj innego serwera**) i **Odłącz** host (Ustawienia → Połączenia) robią to samo dla tego jednego hostu: to, co z niego przyszło, znika z tego urządzenia, a to, co utworzono tutaj, zostaje.

**Gdy aplikacja jest zamknięta**, twój host sam wysyła powiadomienie (przez usługę push telefonu): każdy połączony host poznaje adres push tego telefonu, gdy się łączy. To, co wyciszyłeś, kogo zablokowałeś, **Tylko gdy ktoś mnie wspomni** i **Pokazuj treść wiadomości** (arkusz Powiadomień serwera) też są przekazywane hostowi, więc nigdy ich nie wypycha. Odpowiedź, którą twój asystent kończy na hoście, gdy cię nie ma, też dzwoni.

### Asystenci odpowiadający na twoim hoście

Asystent może odpowiadać **na twoim hoście** zamiast na tym telefonie – wtedy odpowiada w twoich zsynchronizowanych pokojach i na serwerach, **gdy twój telefon śpi**. Otwórz asystenta → karta **Model** → **Odpowiada na** → **Mój host**. Odpowiada tam tym, co wskazuje **Odpowiada przez** (jego pierwszy dostawca i model) – jego klucz jest pieczętowany dla hostu z tego telefonu; nie trzeba nic więcej wypełniać. Opcjonalnie **tokeny dziennie** – gdy się skończą, zatrzymuje się do jutra i ci o tym mówi. **Dziś: … tokenów** pokazuje, ile zużył. Jego instrukcje same nadążają za jego zmianami.

**Serwery działają przez host**: gdy dodasz jednego ze swoich asystentów do serwera, jego instrukcje i model trafiają na host serwera, więc **każdy tam może go zapytać**, niezależnie od tego, czy twój telefon nie śpi (asystent, którego pierwszy model działa na tym telefonie, dalej odpowiada stąd). W pokojach serwera można pytać tylko asystentów tego serwera, a wpisany @identyfikator zostaje w wiadomości.

Na hoście pracuje z **Biblioteką serwera** tak jak na telefonie: wypisuje i czyta elementy (foldery, których może używać) i zapisuje tam wyniki – w pasującym folderze – zamiast w czyjejś własnej Bibliotece. Na telefonie tak samo: to, co asystent tworzy w pokoju serwera (dokumenty, aplikacje), trafia do Biblioteki serwera i może umieszczać rzeczy w istniejących folderach.

Gdzie odpowiada: w pokoju, w którym jest **jedynym asystentem**, na każdą wiadomość; wszędzie indziej, gdy ktoś go **@wspomni**. Jego odpowiedź rośnie w pokoju w trakcie pisania, a gdy coś wymaga uwagi, może wysłać **powiadomienie** (do wszystkich w pokoju albo tylko do ciebie). Na serwerze ekran Asystenci serwera mówi, gdzie każdy odpowiada.

### Klucze na hoście – jak są przechowywane

Ustawienia → Połączenia → host → **Klucze na hoście** (własne klucze serwera: jego ekran Asystenci → **Klucze na hoście**, dla osób zarządzających asystentami). Klucz:

- trafia na host **raz** i **nigdy więcej nie jest pokazywany** – ani tobie, ani nikomu; lista pokazuje jego nazwę, cztery ostatnie znaki i kiedy był ostatnio użyty;
- jest **szyfrowany** na hoście jego **kluczem głównym**, którego nie ma w bazie danych hostu (plik tworzony przy pierwszym uruchomieniu albo z menedżera sekretów hostu) – skopiowana baza czy kopia zapasowa nie zawiera użytecznego klucza;
- jest otwierany tylko **na to jedno wywołanie modelu**, które go potrzebuje, wewnątrz programu hostu; worker programistyczny i każde uruchamiane przez niego polecenie **nigdy go nie widzą** (host wykonuje za nie wywołania modelu).

Czego nikt nie może uczciwie obiecać: maszyna, która wywołuje dostawcę, trzyma klucz w pamięci podczas wywołania. Na **twoim własnym hoście** ta maszyna jest twoja. Na serwerze, który **prowadzi ktoś inny**, używaj klucza z **limitem wydatków** – albo pozwól asystentowi odpowiadać na twoim telefonie.

### Praca na twoim hoście

**Zadania** to jedna lista: to, co działa na tym telefonie, i to, co działa na twoich hostach, w tych samych wierszach – zadanie hostu ma mały **znak hostu** na swoim pierścieniu i nazwę hostu w wierszu, z **Anuluj**, gdy trwa. Odpowiedzi asystenta, który odpowiada **jak osoba**, nie są wymieniane. Aby nad projektem pracowano, gdy twój telefon śpi, poproś w pokoju asystenta, który odpowiada na twoim hoście – zmienia tam pliki projektu, a one wracają do projektu (host musi mieć włączony worker – `--agent-worker`).

Stuknij zadanie, aby otworzyć je **na żywo**: mały czarny terminal z każdym krokiem, plikiem i zdaniem na bieżąco oraz czerwony przycisk, aby je zatrzymać. Gdy zadanie zatrzymuje się, bo czegoś od ciebie potrzebuje, dostajesz powiadomienie (**Zadanie cię potrzebuje**), zadanie jest oznaczone **Potrzebuje cię**, a jego pytanie jest ostatnim wierszem – wpisz tam odpowiedź, a zadanie będzie kontynuowane.

**Zbuduj grę.** Projekt gry Bevy ma **⋯ → Zbuduj**. Okno wymienia każdy połączony host i każdy podłączony komputer (Command runner) i mówi, dlaczego któryś nie może budować – w usłudze hostowanej, takiej jak chmura Vexyline, budowanie to funkcja **Premium**; na twoim własnym hoście potrzebny jest worker programistyczny. Wybierz **Release** (małe i szybkie) albo **Debug** (szybciej się buduje). Na hoście budowanie działa w tle i dostajesz powiadomienie; na komputerze okno śledzi je krok po kroku, a gra – z dużym plikiem .wasm – wraca do projektu, gotowa do gry. Asystent może zrobić to samo swoim narzędziem **build_game**. Jeśli gra wyszła większa niż to, co synchronizuje się na telefony (limit hostu lub planu), strona gry mówi **Zbudowano – za duża** i co przyciąć; gra nigdy niezbudowana mówi zamiast tego o tym.

### Linki, które otwierają aplikację

`vexyline://pair…` (połącz host), `vexyline://invite…` (zaproszenie) i `vexyline://join…` (otwarty serwer) otwierają aplikację na właściwym oknie, już wypełnionym.

### Identyfikatory i wzmianki

Ludzie mają **@identyfikatory**; serwery i przestrzenie mają **#identyfikatory**. W wiadomości wpisz **@** dla osób albo **#** dla przestrzeni i serwerów – pojawią się podpowiedzi (w serwerze najpierw jego przestrzenie, potem serwery na tym samym hoście). Stuknij wzmiankę w wiadomości, aby otworzyć tę osobę, przestrzeń lub serwer; serwer, w którym nie jesteś, proponuje **dołączenie**, gdy jest otwarty dla wszystkich. Dołączać można też po identyfikatorze: Pokoje → **Dodaj** → **Dołącz do serwera** przyjmuje `#handle`. Każdy serwer ma #identyfikator – nowy dostaje go od nazwy (`Design Team` → `#design-team`), a serwery utworzone wcześniej też go dostały; właściciele mogą go zmienić, ale nie usunąć. Stuknij go w informacjach o serwerze, aby skopiować (pojawi się ✓). Długi opis otwiera się przez **Pokaż więcej**.

Dostawcy serwera (ustawienia serwera → dostawcy asystentów) proponują na serwerze w Cloud najpierw **Vexyline Cloud**: jego modele bez wpisywania czegokolwiek – to, czego używają asystenci serwera, opłaca plan i kredyty członka, który go dodał. Twój asystent odpowiadający przez Vexyline Cloud może też odpowiadać na hoście („Odpowiada na”: najpierw Vexyline Cloud); host używa za ciebie własnego klucza, więc ponowne uruchomienie aplikacji nigdy tego nie psuje.

### Domyślni asystenci

Ustawienia → **Asystenci** (w trybie serwera) wymieniają asystentów serwera z przełącznikiem **Domyślny**: domyślni asystenci są dodawani do każdego nowego pokoju. Przestrzeń ma własnych domyślnych – wybieranych przy **Utwórz przestrzeń**, zmienianych w **Edytuj przestrzeń** (**Zapisz** jest u góry). Stuknij asystenta, aby otworzyć jego arkusz: które **foldery** Biblioteki serwera może czytać (wszystkie albo wybrane) i **Usuń z serwera**.

### Zapraszanie

Wszystko jest w JEDNYM oknie: w serwerze **Dodaj** na górnym pasku (albo **+** w *Członkowie i zaproszenia*), z **‹**, aby wrócić:

- **Zaproś asystenta** – jednego z twoich (przeszukaj listę); pojawia się na górnym pasku serwera i w *Członkowie i zaproszenia*. Odpowiadają za niego urządzenia jego właściciela. Wymaga prawa dodawania asystentów.
- **Zaproś kontakt** – osoby, które znasz **na tym samym hoście** (twoje kontakty tam i osoby z twoich innych serwerów tam); są dodawane od razu.
- **Link zaproszenia** – link ważny **7 dni** z kodem QR (**Nowy link** tworzy kolejny) albo **Stały** link serwera: nigdy nie wygasa, za każdym razem pokazuje ten sam link, a **Zastąp stały link** tworzy nowy, jeśli trafił do niewłaściwych osób. Obok nadal można tworzyć linki 7-dniowe. Widzą je tylko osoby z prawem zapraszania.

### Kontakty

Pokoje → **Dodaj** → **Dodaj kontakt**: z połączonym hostem (chmurą Vexyline albo własnym) wpisz tam czyjś **@identyfikator**. Kontakt należy do tego hostu (konto jest osobne na każdym hoście) i to ktoś, kogo możesz dodać do swoich serwerów na nim.

Arkusz osoby (stuknij jej awatar gdziekolwiek) ma **Wiadomość**, **dzwonek** (jej powiadomienia: wycisz na jakiś czas albo do odwołania) i przycisk **osoba +**, który dodaje ją do kontaktów; po dodaniu pokazuje znaczek, a ponowne stuknięcie ją usuwa (po potwierdzeniu). Wyciszona osoba ma obok imienia mały znak wyciszenia. Każde okno można przeciągnąć w dół za jego górną część, nie tylko za uchwyt.

### Jak wygląda serwer

Serwer ma awatar i **obraz nagłówka** (⋯ w informacjach → **Edytuj serwer** → **Dodaj obraz nagłówka**; przed wysłaniem jest zmniejszany na telefonie). Jego arkusz informacji pokazuje je, jego #identyfikator i opis; **⋯** zawiera edycję, powiadomienia, członków i zaproszenia oraz link dołączenia. Przestrzenie mają **ikonę i kolor** (gotowe zestawy albo ostatnie kółko dla dowolnego koloru). Twój własny obraz i kolor (Ustawienia → pole u góry → **⋯**) trafiają też na twoje hosty, żeby ludzie na twoich serwerach je widzieli; obraz nagłówka i kolor asystenta podróżują z nim na serwery.

### Ustawienia serwera

W trybie serwera Ustawienia pokazują tylko serwer, w tych samych grupach co twoje własne ustawienia:

- **Twój profil** – pole u góry: twoje konto na hoście serwera (chmurze Vexyline albo własnym), twoje role i to, co możesz tam robić. (Poza serwerami to samo pole pokazuje ciebie na tym telefonie i twoje konto na każdym połączonym hoście.) Stuknij swoje imię w profilu, aby je od razu zmienić, a wiersz pod nim, aby napisać kilka słów o sobie (bio, na Vexyline Cloud); inni widzą to na twoim profilu, ze znakiem PRO / PLUS twojego planu.
- **Serwer** – **Informacje o serwerze** (awatar, nazwa i opis, dla zarządzających) i **Powiadomienia** (wycisz cały serwer).
- **Ludzie** – **Członkowie i zaproszenia**: **Wszyscy członkowie** (szukaj, stuknij kogoś, aby otworzyć arkusz; **⋮** w wierszu, aby usunąć lub zbanować), **Zablokowani użytkownicy** (zbanowani, z **Odbanuj**) i aktywne **linki zaproszeń** (**Unieważnij** – podczas unieważniania kręci się kółko). **+** otwiera okno zaproszeń. **Role i uprawnienia**: **@everyone** (co może każdy członek) i **role** – **Nowa rola** (nazwa, kolor, uprawnienia, pogrupowane: pokoje i wiadomości, ludzie, asystenci, Biblioteka i praca, połączenia oraz Administrator – pokazywane są tylko uprawnienia, które coś dziś faktycznie sprawdza), stuknij jedną, aby ją zmienić albo **Usunąć**. Role nadajesz w arkuszu członka. Nikt nie nadaje więcej, niż sam ma; właściciel ma wszystko.
- **Inteligencja** – **Asystenci** (zob. *Domyślni asystenci*; dla zarządzających ich część **Inteligencja** zawiera dostawców, routing i serwery MCP serwera, poniżej) oraz **Umiejętności** dla pokoi tego serwera.
- **Bezpieczeństwo i prywatność** – **Sekrety** (dla zarządzających asystentami) i **Dostępność** (dla kogo jest serwer).
- **Opuść serwer**, a dla właściciela **Usuń serwer**.

Kółko dodawania na pasku i **+** Biblioteki pokazują się tylko wtedy, gdy możesz tam coś dodać.

Strony Inteligencji serwera (Asystenci → Inteligencja):

- **Dostawcy**: czym odpowiadają jego asystenci – nazwa, zgodny z OpenAI albo Anthropic, adres, **klucz** (wpisywany od razu w formularzu: zapisuje się jako jeden z sekretów serwera, powiązany z tym adresem) i modele. **Z tego telefonu** przenosi jednego z twoich dostawców, razem z kluczem.
- **Routing**: kolejność, w jakiej dostawcy odpowiadają dla asystentów ustawionych na „routing serwera” – gdy jeden zawiedzie, zanim napisze choć słowo (awaria, brak środków), odpowiada następny. Oraz czy członkowie mogą domyślnie używać własnego dostawcy.
- **Serwery MCP**: narzędzia innych usług, których asystenci serwera mogą używać na hoście – adres, token (wpisywany w formularzu, zapisywany jako sekret powiązany z tym adresem) i które z jego narzędzi są dozwolone. **Z tego telefonu** przenosi jeden z twoich.

**Sekrety** (Bezpieczeństwo i prywatność): klucze i tokeny serwera. Po zapisaniu nigdy więcej nie są pokazywane – nawet tobie. Każdy jest zapisywany z **Gdzie może być wysyłany** – adresami (jeden w wierszu, np. `https://api.openai.com`), pod które może kiedykolwiek trafić; lista je pokazuje. Dostawca, serwer MCP czy asystent może go użyć tylko pod tymi adresami: nikt inny zarządzający serwerem nie może skierować go na własny. **Z tego telefonu** przenosi twoje klucze dostawców i sekrety (pytając, dokąd mogą być wysyłane). Każdy opuszcza telefon **zapieczętowany kluczem samego hostu**, z zapieczętowanymi adresami: tylko ten host może go otworzyć, a adresów nie da się zmienić po drodze (strona pokazuje odcisk klucza hostu; host wypisuje ten sam przy starcie). Aby użyć klucza gdzie indziej, zapisz go ponownie z nowym adresem.

### Skonfiguruj serwer, prosząc o to

W pokoju swojego serwera napisz, czego potrzebujesz, na przykład „przygotuj ten serwer dla sklepu z przestrzenią wsparcia”. Pomocnik najpierw czyta serwer, potem tworzy przestrzenie, pokoje i role, dodaje twoich własnych pomocników i umieszcza ich w pokojach. Robi tylko to, co mógłbyś zrobić sam, i tylko na twoje własne wiadomości. Nigdy nie tworzy drugiej przestrzeni ani pokoju o tej samej nazwie. Role, które tworzy, nigdy nie zawierają Administratora, Zarządzania serwerem ani Zarządzania rolami: te nadajesz sam.

### Dostawcy, routing i serwery MCP serwera

To **te same ekrany** co w twoich własnych Ustawieniach, dla serwera: **Dostawcy** (dostawcy AI – OpenAI, Anthropic, Groq, Gemini, własny zgodny z OpenAI – **wyszukiwarki**: SearXNG, Brave, Tavily – i **maszyny** z Command runnerem), ten sam formularz **Dodaj dostawcę** (usługa, adres, model, **Pobierz modele**, klucz, test), **Routing** i **Serwery MCP**. Różnice: brak dodatkowych nagłówków; klucz wpisany w formularzu jest pieczętowany dla hostu i wiązany z tym adresem; **Testuj** działa z tego telefonu z kluczem tu wpisanym. **Z tego telefonu** przenosi jednego z twoich.

**Routing** zawiera **ustawienia domyślne** serwera, jak twój własny Routing: **Czat** (kto odpowiada) i **Wyszukiwanie w sieci** (wyszukiwarka, której używają obsługiwani asystenci). W **Inne zadania** po jednym dostawcy dla **Rozpoznawania obrazów**, **Tłumaczenia**, **Tworzenia obrazów**, **Mowy**, **Rozpoznawania mowy**, **Embeddingów** (wyszukiwanie w Bibliotece) i **Wykrywania intencji**. Modeli zapasowych tu nie ma: każdy asystent ma własne kolejne modele, jak na twoim telefonie. Maszyny też nie są zadaniem routingu: to dostawcy, a każdy asystent dostaje te, których może używać, w **Jak tu odpowiada** → **Czego może używać** → **Maszyny**. Asystent może korzystać z ustawień domyślnych albo mieć własne: przy **Własnej** kolejności każde zadanie pokazuje **Serwera: …**, dopóki nie wybierzesz dla niego innego.

### Jak odpowiada asystent serwera

Stuknij asystenta w **Asystenci** → **Jak tu odpowiada** (twój otwiera swój edytor na karcie **Model**, z częścią dla serwera):

- **Odpowiada przez**: ustawienia swojego właściciela (jego telefon albo host), **routing serwera** (jego ustawienia domyślne) albo **własną** kolejność – **Czat** i **Gdy zawiedzie**, wybierane jak w Routingu. Z dostawcami serwera odpowiada na hoście, gdy telefony śpią, a płaci serwer.
- **Instrukcje tutaj**: jak ma pomagać na tym serwerze (puste: instrukcje właściciela).
- **Członkowie mogą używać własnego dostawcy**: wtedy członek może włączyć w jego arkuszu **Pytaj go przez mojego dostawcę** – jego @wzmianki są obsługiwane na jego własnym telefonie, jego modelem i kluczem, a instrukcje stąd są mu udostępniane.
- **Publiczny**: każdy na tym hoście może go znaleźć (**Szukaj → Asystenci**), dodać do swoich asystentów i rozmawiać z nim we własnych pokojach – odpowiedzi przez dostawcę serwera.
- **Czego może używać**: które serwery MCP i sekrety; **Tokeny dziennie**.

O dostawcach, sekretach, narzędziach, publiczności i budżecie serwera decydują ci, którzy zarządzają jego asystentami; właściciel asystenta decyduje o jego instrukcjach i o tym, czy członkowie mogą wnosić własnego dostawcę.

### Profil asystenta serwera

Jego arkusz wygląda jak profile twoich asystentów: w czym **pomaga**, co **pamięta o tobie**, Sieć / Dokumenty, gdzie odpowiada, czyj jest, co czyta z Biblioteki. Telefon właściciela udostępnia ten profil serwerowi (i ponownie, gdy go zmieni). Okrągłe przyciski: **Wiadomość** (jego @identyfikator w pokoju albo nowy pokój z nim) oraz **osoba +** – **dodaj do kontaktów**: pojawia się na twoim pasku Pokoi jak twoi asystenci, a pokój z nim jest pokojem na jego serwerze (gdzie odpowiada). Stuknięcie znaczka znów go usuwa.

Każdy asystent ma **@identyfikator**: swoją nazwę jako jedno słowo (Part Part2 → `@part-part2`). Lista @ w polu wiadomości wstawia go do wiadomości, więc wzmianka jest jednym linkiem; asystent, który jest i twój, i serwera, pojawia się raz. Jeśli @wspomnisz asystenta odpowiadającego z telefonu właściciela, a ten telefon jest offline, od razu się o tym dowiesz.

W pokojach serwera występujesz pod swoim kontem na jego hoście (nie jako gość tego telefonu); twój awatar tam otwiera twój profil. Obraz serwera jest przechowywany na telefonie, więc pokazuje się też offline.

### Znajdź asystentów

Pokoje → **Szukaj** → **Asystenci** (przełącznik nad wynikami): twoi oraz publiczni asystenci serwerów na twoich połączonych hostach, wyszukiwani najpierw po **@identyfikatorze**, potem po nazwie, potem po tym, co robią. **Dodaj** umieszcza publicznego asystenta wśród twoich i na pasku Pokoi; pokój z nim żyje na tym hoście, który odpowiada. Asystent serwera dodany do kontaktów działa tak samo: **+** z nim wybranym tworzy tu pokój, zsynchronizowany z jego hostem, który mu odpowiada.

Wyszukiwanie otwiera się od razu ze swoimi pigułkami: **Czaty**, **Asystenci**, **Serwery** (otwarte serwery na twoich hostach – **Dołącz** albo otwórz ten, w którym jesteś) i **Aplikacje** (aplikacje opublikowane na twoich hostach – albo, bez konta, opublikowane w Vexyline Cloud – stuknij jedną, aby otworzyć jej własny ekran, potem **Dodaj do mojej Biblioteki** u góry i wybierz folder). Asystenci, serwery i aplikacje powyżej poziomu dozwolonego w **Pokazuj treści dla dorosłych** nie są pokazywani.

### Powiadomienia, gdy aplikacja jest zamknięta

Twoje hosty powiadamiają ten telefon, gdy aplikacja jest zamknięta lub w tle – wiadomości od ludzi, odpowiedzi twoich asystentów, powiadomienie asystenta, zakończone zadanie. Ustawienia → **Powiadomienia** sprawdzają każde ogniwo: czy powiadomienia są dozwolone, **adres push** tego telefonu i dla każdego hostu, czy tu wypycha (albo co powiedziała usługa push). Stuknij host, aby **wysłać test** – stuknij, a potem wyjdź z aplikacji, by zobaczyć, jak dociera naprawdę. Stuknięcie powiadomienia otwiera jego pokój, także gdy uruchomiło aplikację.

Na Androidzie wymaga to Firebase w kompilacji (`google-services.json` obok `app.config.js`) i klucza FCM w projekcie Expo (`eas credentials`); bez nich telefon nie dostaje adresu push, a strona to mówi.

### Usuwanie serwera

Właściciel: ustawienia serwera → **Usuń serwer** (z czerwoną obwódką, na dole), potem wpisz jego nazwę. Wszyscy od razu go tracą (pokoje, Bibliotekę, asystentów; jego #identyfikator znów jest wolny). Jego dane zostają na hoście, dopóki ktoś, kto go prowadzi, nie wpisze `purge-servers` (serwery usunięte 30 lub więcej dni temu; `purge-servers 7` dla 7).

### Serwer, którego host zniknął

Jeśli host nie jest już osiągalny (został wyłączony, przeniesiony albo już nie istnieje), jego serwery zostałyby na zawsze na górnym pasku, bo opuszczenie i usunięcie wymagają hostu. Są dwa wyjścia:

- **Opuść** albo **Usuń serwer** proponuje **Usuń z tego telefonu**, gdy host nie odpowiada.
- Ustawienia serwera pokazują **Usuń z tego telefonu**, dopóki host jest nieosiągalny.

Usunięcie serwera z tego telefonu zapomina go, jego pokoje i jego kopie w twojej Bibliotece. Na hoście nic się nie zmienia: jeśli host wróci, połącz go ponownie, a serwery wrócą.

### Treści dla dorosłych

Właściciel serwera ustala, dla kogo jest – **Wszyscy**, **13+**, **16+** albo **18+** (ustawienia serwera → **Bezpieczeństwo i prywatność** → **Dostępność**; zmienia się od razu). Informacje o serwerze i jego asystenci mają wtedy mały neutralny znak z poziomem. W swoich Ustawieniach → **Dostępność** → **Filtry** wybierasz, do którego poziomu widzisz w wyszukiwaniu serwery, ich publicznych asystentów i aplikacje (domyślnie tylko to, co dla wszystkich).

### Jak wygląda odpowiedź z hostu

Asystent odpowiadający na hoście pokazuje swoją pracę jak na twoim telefonie – albo rozmawia jak osoba. Jego edytor → **Model** → **Odpowiada na** → **Mój host** → **Jego odpowiedzi**:

- **Pokazuj jego pracę**: jego dymek pojawia się od razu z kółkiem ładowania, jak na telefonie; kroki, które wykonuje (wyszukiwania, polecenia, pliki, **Ładowanie sieci**, gdy ładuje grupę narzędzi), to, co mówi między nimi, elementy, które tworzy, jako karty w odpowiedzi, i te same **Informacje o wiadomości** co przy odpowiedzi z telefonu – **Odpowiedziano na**, oś czasu (host przygotowuje, dostawca myśli, pisanie, narzędzia), **Jak do tego doszło** krok po kroku, użyte modele i tokeny – do pracy technicznej.
- **Jak osoba**: tylko jego słowa – bez kroków, bez modelu czy dostawcy w informacjach o wiadomości, a jego praca nie jest wymieniana w Zadaniach – dla towarzysza.

Towarzysze i postacie zaczynają jako **Jak osoba**; pozostali jako **Pokazuj jego pracę**. Gdy pracuje, **… pisze** widać przez cały czas. Jeśli połączenie zerwie się w połowie, odpowiedź zostaje taka, jaka była, i jest dokończona, gdy host spróbuje ponownie. Przed kolejnym krokiem czyta wiadomości wysłane **w trakcie jego pracy** („stop”, „zrób też X”) i może zdecydować, że **nic nie wyśle** (gdy ktoś poprosił go o ciszę). Na hoście używa też swoich **kolejnych modeli** z „Odpowiada przez”, gdy pierwszy zawiedzie, zanim napisze choć słowo.

### Polecenia i pliki na hoście

Asystent odpowiadający na hoście może uruchamiać polecenia i tworzyć pliki (zip, przekonwertowany obraz) – na pierwszym, które pasuje:

1. **maszynie swojego właściciela** – **Odpowiada na** → **Jego maszyna** (twój Command runner osiągalny dla hostu; jego token jest pieczętowany dla hostu). Na serwerze działa to dla osób, którym wolno **pozwalać asystentom uruchamiać kod**;
2. **maszynie serwera**, którą mu przydzielono (**Jak tu odpowiada** → **Maszyny**), dla osób, którym wolno pozwalać asystentom uruchamiać kod;
3. **piaskownicy hostu**, gdy host działa z `--sandbox bwrap` (izolacja: bez sieci, zapisywalny tylko folder rozmowy) albo `--sandbox plain` (tylko na twojej własnej maszynie).

Kopiuje tam elementy Biblioteki, pracuje na nich i przynosi wyniki jako nowe elementy (w pokoju serwera: do jego Biblioteki; w twoim: do twojej Biblioteki).

**Hybryda**: odpowiedź, którą ten telefon pisze, gdy na kilka sekund wyjdziesz z aplikacji, zostaje przekazana hostowi pokoju (gdy jest online i może uruchomić ten model) – z krokami, które już wykonano: host kontynuuje od tego miejsca, zamiast zaczynać od nowa, a jego Informacje o wiadomości pokazują **Przeniesiono na host**.

### Połączenia

Przycisk telefonu przed ⋯ w pokoju zaczyna tam **połączenie** – albo dołącza do trwającego (przycisk jest wtedy zielony, a pasek uczestników pokazuje ze zdjęciami, kto w nim jest; stuknij go, aby otworzyć połączenie). Połączenie to sesja, do której się dołącza i którą się opuszcza, jak kanał głosowy: gdy dołączasz, **mikrofon i kamera są wyłączone**. Ekran połączenia pokazuje wszystkich – ich kamerę lub udostępniony ekran, a jeśli nie, ich zdjęcie w kółku, które świeci, gdy mówią – z przyciskami mikrofonu, kamery (i **zmiany kamery**), udostępniania ekranu i wyjścia. **⋯** w prawym górnym rogu otwiera działania połączenia: **Zaproś do połączenia** (wybierz osoby – najpierw z pokoju, potem członków serwera – i zadzwoni do nich; na serwerze wymaga to **Dzwonienia do innych członków**), zmianę kamery, **czat pokoju** (sam pokój – połączenie trwa dalej) i **Napisy na żywo**: włączone dla wszystkich w połączeniu – to, co każdy mówi, pojawia się nad połączeniem w trakcie mówienia (jego wiersz rośnie, a przy pauzie się ustala), a wiersz w innym języku dostaje pod spodem wiersz w twoim (Ustawienia → Pokoje → Tłumacz napisy połączeń). Własne urządzenie każdej osoby zapisuje jej mikrofon swoją Zamianą mowy na tekst (Vexyline Cloud albo tą z Routingu); gdy nikt nie mówi, nic nie jest wysyłane, a host przekazuje wiersze dalej, nie przechowując ich. Na telefonie widzisz napisy wszystkich; twoje własne słowa są napisywane, gdy dzwonisz z aplikacji webowej (połączenie na telefonie zajmuje mikrofon).

W **aplikacji na Linuksa** rozmowy działają na własnym silniku rozmów aplikacji, bo silnik WWW systemu (WebKitGTK) w większości dystrybucji jest budowany bez WebRTC. W aplikacji działa wszystko: głos z usuwaniem echa i tłumieniem szumów, twoja kamera, udostępnianie ekranu (pulpit zapyta, który ekran lub okno — GNOME i KDE robią to przez swój portal udostępniania ekranu) oraz wiadomości głosowe i dyktowanie. Wideo jest w VP8, które pokazuje każda przeglądarka i każdy telefon.

Obraz jest ostry: kamery wysyłają w HD (1280×720, 30 klatek na sekundę), a udostępniane ekrany w Full HD (1920×1080, 15 na sekundę), żeby tekst dało się przeczytać; wolniejszy komputer wysyła mniejszy obraz zamiast się zacinać, obraz uszkodzony po drodze jest naprawiany od razu (oglądający prosi o nową klatkę kluczową), a to, co odbierasz, jest rysowane w rozmiarze, w jakim jest pokazywane — udostępniony ekran na scenie w pełnej rozdzielczości, mały kafelek oszczędnie. Wiadomości głosowe, czytanie na głos i inne dźwięki aplikacja też odtwarza sama (WAV, MP3, AAC, Vorbis, FLAC), więc działają bez wtyczek GStreamera.

**Jak wygląda układ rozmowy**: we dwoje — druga osoba duża, ty w rogu; kilka osób — siatka dopasowana do twojego ekranu (szerokie kafelki na szerokim ekranie); wiele — tyle, ile pozostaje czytelnych, najpierw ci, którzy mówili ostatnio, z **+N** dla reszty; udostępniony ekran albo ktoś, kogo dotkniesz, zajmuje scenę, a reszta jest w pasku obok (pod nią na telefonie). Przycisk układu u góry rozmowy przełącza **Auto**, **Siatkę** (wszyscy tej samej wielkości) i **Mówcę** (kto mówi, ten duży — czeka chwilę przed zmianą, więc kaszel jej nie wywoła). Delikatne dźwięki grają, gdy wyciszasz się i włączasz mikrofon oraz gdy ktoś dołącza lub wychodzi (cicho w dużych rozmowach); Ustawienia → **Rozmowy** je wyłączają.

**Skróty klawiszowe** (wszędzie, gdzie jest klawiatura): **Ctrl+Shift+M** (⌘⇧M na Macu) mikrofon, **Ctrl+Shift+E** kamera, **Ctrl+Shift+S** udostępnij ekran, **Ctrl+Shift+G** układ, **Ctrl+Shift+H** wyjdź, **Ctrl+K** szukaj, **Ctrl+,** Ustawienia, **Ctrl+/** lista. Ustawienia → **Skróty klawiszowe**: dotknij jednego i naciśnij własną kombinację. W aplikacji na komputer skróty mikrofonu i nakładki działają też, gdy aplikacja jest w tle — na przykład w grze; w Wayland, gdzie aplikacje słyszą klawisze tylko we własnych oknach, przypisz `vexyline --action toggleMic` (lub toggleOverlay, toggleCam, toggleScreen, cycleLayout, leaveCall) w ustawieniach klawiatury pulpitu.

**Nakładka rozmowy** (aplikacja na komputer): Ustawienia → Rozmowy → **Nakładka rozmowy** pokazuje podczas rozmowy małe, przezroczyste okno nad grami i innymi aplikacjami — kto jest, kto mówi, kto jest wyciszony. Mysz przez nie przechodzi; **Ctrl+Shift+O** włącza je i wyłącza, także z wnętrza gry; róg wybierasz ty.

**Od rundy 138**: to, co powiedziano w rozmowie, pojawia się we własnym oknie czatu rozmowy wśród wiadomości, oznaczone mikrofonem (z tłumaczeniem pod spodem, gdy to inny język) — bez osobnego okna. Zapisywane jest tylko to, gdzie naprawdę ktoś mówi, w języku ustawionym dla mowy (lub w języku twoich ostatnich zdań), a zdania, które modele mowy wymyślają z ciszy, są pomijane. Nakładka ma dokładnie rozmiar swojej zawartości, jest prawie przezroczysta i ukryta, gdy Vexyline jest na wierzchu; Ustawienia → Rozmowy → **Przenieś** pozwala ją przeciągnąć w dowolne miejsce (tam zostaje). W Linuksie i Windowsie aplikacja na komputer nie ma ramki systemowej: przeciągaj okno za górę, dwuklik maksymalizuje, krawędzie zmieniają rozmiar; przyciski pojawiają się w prawym górnym rogu (Ustawienia → O aplikacji przywraca ramkę systemu).

**Od rundy 139**: możesz udostępniać ekran z włączoną kamerą — inni widzą twój ekran na scenie, a twoją twarz obok (ktoś ze starszą wersją aplikacji widzi podczas udostępniania ekran zamiast kamery). W aplikacji na Linuksa: Ustawienia → Rozmowy → **Mikrofon i głośniki** wybiera, których używają rozmowy, wiadomości głosowe i dyktowanie; trwająca rozmowa od razu się przełącza. Tłumaczenie, które właśnie przyszło, pojawia się w dymku jak rozlewający się atrament, asystent przy pracy pokazuje światło biegnące wzdłuż krawędzi odpowiedzi, a projekt, który ruszył, lub płatność, która przeszła, dostaje krótki wybuch konfetti — nic z tego, gdy system prosi o ograniczenie ruchu. Napisy na żywo zapisują teraz także twoje własne słowa w aplikacji na Linuksa. **Naciśnij i mów**: Ustawienia → Skróty klawiszowe → Naciśnij i mów — wybierz klawisz (z Ctrl, ⌘ lub Alt albo sam klawisz funkcyjny); przytrzymaj, by mówić, puść i znów jesteś wyciszony. W aplikacji na komputer działa też, gdy Vexyline jest w tle, np. w grze (nie w Wayland).

**Od rundy 144**: udostępniony link (Biblioteka → ⋯ → Udostępnij link) po wklejeniu w X, Telegram, Slack, Discord i podobne pokazuje, co zawiera — tytuł i pierwsze słowa, obraz jako sam obraz, aplikację z jej opisem. Link tylko dla wybranych osób lub wyłączony nie pokazuje niczego z treści. Aplikacja webowa otwiera się też bez połączenia, gdy już z niej korzystałeś, a jej pierwszy ekran nie czeka już na silnik rysowania. Aplikacje, dokumenty i modele 3D dostają też własny obrazek, rysowany przez twoje urządzenie przy tworzeniu linku — na telefonie dla tytułów w dowolnym języku, w przeglądarce dla tytułów pisanych alfabetem łacińskim, cyrylicą lub greką.

**Słowa z połączenia w czacie**: gdy napisy są włączone, to, co mówisz, zapisuje się też w pokoju jako twoje wiadomości, oznaczone małym mikrofonem. Informacje o wiadomości (przytrzymaj wiadomość → Informacje) mówią, która Zamiana mowy na tekst je zapisała, a tłumaczenia mówią, co je przetłumaczyło. Wyłącz to w Ustawienia → Pokoje → Zachowuj słowa z połączenia w czacie. W aplikacji webowej słychać innych także wtedy, gdy wszystkie kamery są wyłączone.

Ustawienia → Pokoje → **Wprowadzanie głosowe** (i to samo w ustawieniach pokoju) to wybór jednej z trzech opcji: **Stuknij, aby mówić** (stuknij, aby zacząć i zakończyć; twoje słowa czekają na Wyślij), **Przytrzymaj, aby mówić** (trzymaj mikrofon, gdy mówisz; przesuń w górę, aby anulować) i **Bez rąk** (stuknij raz: każda pauza wysyła to, co powiedziałeś, i słucha dalej, aż stukniesz ponownie). Gdy zamiana mowy na tekst idzie do modelu znającego wiele języków, nie ma przycisku języka – rozpoznaje język, którym mówisz; napisy w połączeniach podają język każdego wiersza. Na telefonie tryb głosowy najpierw słucha przez własne rozpoznawanie mowy telefonu: słowa pojawiają się, gdy mówisz, i są gotowe, gdy tylko zrobisz pauzę; tam, gdzie telefon nie może (brak usługi mowy, niezainstalowany język), przejmuje dostawca lub model w aplikacji. Ustawienia → Pokoje → **Rozpoznawanie mowy telefonu** to wyłącza. Pauza bez słów nie jest błędem: tryb bez rąk po prostu słucha dalej.

W twoim własnym pokoju (jeden na jeden, osoby, które zaprosiłeś) rozpoczęcie połączenia **dzwoni** do innych: ich kółko pokazuje dzwonienie, dopóki nie odbiorą lub nie odrzucą. W pokoju serwera po prostu dołączasz; do nikogo nie dzwoni. Profil osoby ma też przycisk **Zadzwoń**: używa waszego ostatniego pokoju tylko we dwoje albo tworzy nowy.

Gdy ktoś dzwoni, telefon dzwoni: połączenie przychodzące otwiera się z dzwonkiem (odbierz lub odrzuć); gdy aplikacja jest w tle lub zamknięta, powiadomienie o połączeniu dzwoni na kanale **Połączenia** telefonu. Kafelek wideo ma przycisk pełnego ekranu – wideo wypełnia ekran połączenia, dopóki znów go nie stukniesz. Ostatnie wiersze pokoju unoszą się na dole połączenia; przesuń je w górę, aby je powiększyć, a do samej góry, aby przejść do pokoju (połączenie trwa – jego przycisk cię zawróci). Wiadomości głosowe działają podczas połączenia: mikrofon połączenia ustępuje, gdy nagrywasz.

Połączenie trwa, gdy wyjdziesz z aplikacji lub zablokujesz ekran: pokazuje je powiadomienie z **Wycisz** i **Opuść**. Jeśli aplikacja została zamknięta lub telefon uruchomiony ponownie, połączenie, w którym była, zostaje opuszczone przy ponownym starcie – dołącz ponownie, aby mieć dźwięk. Gdy jesteś w połączeniu, logo u góry Pokoi, Notatnika i Ustawień (albo obraz serwera w trybie serwera) zmienia się w zielony telefon – stuknij je, aby wrócić do połączenia. Połączenia idą przez host: pokój musi być z nim zsynchronizowany. Ktoś, kto prowadzi host, ustawia TURN dla połączeń przez `--turn` i `VEXYLINE_TURN_SECRET` (coturn).

**Asystenci mogą do ciebie dzwonić** – w sprawie, która nie może czekać (pytanie blokujące ich pracę, coś, o czym chciałeś usłyszeć od razu). Twój telefon dzwoni; odbierz, a to, co mówi, zostanie przed tobą zapisane.

W połączeniu stuknij kogoś, aby widzieć tylko jego (stuknij ponownie, aby widzieć wszystkich); przycisk pełnego ekranu wideo wypełnia nim środek połączenia, z twoją kamerą w rogu. Przytrzymaj kogoś, aby zobaczyć jego profil – i, jeśli możesz (**Wyciszanie i przenoszenie innych** na serwerze albo we własnym pokoju), wycisz go lub usuń z połączenia. Przycisk kamery pozwala wybrać kamerę. Czat na dole podąża za palcem i zostaje tam, gdzie go zostawisz; pociągnij go do samej góry, aby przejść do pokoju; jego przycisk czatu zamienia przyciski połączenia na pole tekstowe.

Jeśli ktoś dzwoni, gdy aplikacja jest zamknięta, jej otwarcie od razu pokazuje połączenie przychodzące. Przesuń jego nagłówek w dół (albo stuknij ⌄), aby je odłożyć – dzwonienie ustaje. Czerwony przycisk od razu opuszcza połączenie. Gdy host pokoju jest nieosiągalny, połączenie nie jest pokazywane (ekran połączenia mówi **Ponowne łączenie…**). Wyciszony mikrofon jest naprawdę wyłączony: telefon nie ma w ogóle otwartego mikrofonu (systemowy wskaźnik mikrofonu gaśnie), więc nic nie może zostać wysłane, dopóki nie wyłączysz wyciszenia. Naciśnięcie przycisku mikrofonu otwiera go chwilę wcześniej, żeby twoje pierwsze słowo nie zginęło; naciśnięcie, które nie stanie się wyłączeniem wyciszenia, znów go zamyka.

**Biblioteka serwera**: ⋯ elementu (także na liście) i menu zaznaczenia mają **Zapisz w mojej Bibliotece** – kopię w twojej własnej Bibliotece. **Utwórz serwer** ma przełącznik **Serwer prywatny**.

**Połączenia przy zamkniętej aplikacji**: telefon dzwoni jak przy zwykłym połączeniu – na pełnym ekranie nad ekranem blokady, z **Odbierz** i **Odrzuć**. Na Androidzie 14 i nowszym pozwól na to raz: Ustawienia → Powiadomienia → **Połączenia na ekranie blokady**. Odłóż ekran połączenia przychodzącego, a połączenie poczeka cicho w powiadomieniach, aż przestanie dzwonić.

**Dołącz do serwera** przyjmuje też identyfikator serwera: wpisz go, a zapytany zostanie każdy host połączony z twoim telefonem. Serwer prywatny pokazuje **Poproś o dołączenie**.

### Serwery prywatne

Ustawienia serwera → **Bezpieczeństwo i prywatność** → **Dostępność** → **Serwer prywatny**: nie jest pokazywany w wyszukiwaniu. Ktoś, kto wpisze jego dokładny #identyfikator, widzi tylko nazwę i obraz i może **Poprosić o dołączenie**; prośby czekają w **Członkowie i zaproszenia** (akceptują lub odrzucają je osoby zarządzające zaproszeniami).

### Osoby w twoich pokojach i znaczniki przeczytania

**⋯ → Zaproś → Zaproś z kontaktów** w jednym z TWOICH pokoi (zsynchronizowanym z hostem) wymienia osoby, z którymi dzielisz serwer na tym hoście: wybierz kogoś, ✓, a pokój pojawi się na jego liście. Czyta i pisze tam; pokój pozostaje twój (tylko ty zmieniasz nazwę, usuwasz lub zapraszasz). Może **Opuścić ten pokój**.

Twoje wiadomości w zsynchronizowanym pokoju mają znacznik w miejscu ptaszków przeczytania: małe kółko w drodze, jeden ptaszek, gdy jest na hoście, dwa (w kolorze akcentu), gdy ktoś ją **przeczytał**. Żółta chmurka oznacza, że **nie dotarła** – stuknij ją, aby wysłać ponownie (po wysłaniu przesuwa się na dół; jeśli host nadal jest nieosiągalny, zostaje i zostanie wysłana, gdy wrócisz).

Informacje o pokoju serwera wymieniają, kto w nim pisał – ciebie też – i pokazują ostatnią znaną listę, gdy host jest nieosiągalny.

### Wyszukiwanie w serwerze

W trybie serwera wyszukiwanie znajduje pokoje, członków, asystentów i przestrzenie tego serwera – nie twoje inne rozmowy.

### Biblioteka serwera

Na serwerze Biblioteka jest **serwera**: jej elementy i foldery (to samo drzewo folderów co twoje) są przechowywane na jego hoście i udostępniane jego członkom. Członkowie z prawem czytania Biblioteki ją widzą; z prawem edycji **+** dodaje **Dodaj z mojej Biblioteki** (kopie twoich elementów – twoje zostają twoje), **Importuj z plików** i **Nowy folder**. **Informacje** każdego elementu mówią, że należy do serwera, **kto go dodał** i kto ostatnio go zmienił. W twojej własnej Bibliotece zaznacz elementy → **⋯** → **Wyślij na serwer…** robi to samo z drugiej strony. **Aplikacje i projekty podróżują z plikami**: pliki idą na host razem z elementem, a telefon każdego członka dostaje tę samą aplikację, gotową do uruchomienia (zmiana jej plików jest wysyłana ponownie). Wysłanie jednego z twoich elementów daje serwerowi własną kopię – twoja i serwera zmieniają się osobno.

To nie to samo co synchronizowanie twojej Biblioteki z hostem: zsynchronizowany element nadal jest **twój** (widzą go tylko twoje urządzenia); element serwera należy do serwera. Gdy opuścisz serwer lub zostaniesz z niego usunięty, jego Biblioteka też znika z twojego telefonu.

Usunięcie pokoju serwera z telefonu usuwa go tylko tutaj; zostaje na serwerze (wraca przy następnym odświeżeniu). O tym, kto może widzieć pokój, pisać, wysyłać pliki czy zarządzać pokojami, decyduje serwer.

### Zapisz w swojej Bibliotece, opublikuj, udostępnij link

- Element serwera → **⋯ → Zapisz w mojej Bibliotece**: twoje foldery pojawiają się w tym samym oknie (jak przy przenoszeniu elementów); **Zapisz tutaj** albo najpierw utwórz folder tam, gdzie jesteś. Wymaga **Zapisywania kopii elementów** (domyślnie włączone dla wszystkich).
- Aplikacja → jej **Ustawienia → Opublikuj → Inni mogą ją znaleźć**: trafia do katalogu jej hostu (Szukaj → Aplikacje). **Opublikuj ponownie** wysyła późniejsze zmiany. Aplikacja serwera wymaga prawa dodawania i zmieniania jego aplikacji.
- **Dowolny element** → **⋯ → Udostępnij → Udostępnij link**: **Utwórz link**, **Kopiuj link**. Każdy, kto go ma, otwiera własną stronę elementu w Vexyline w przeglądarce – bez konta (wchodzi jako gość) – dopóki nie **wyłączysz** linku. Działają dokumenty i notatki, obrazy, nagrania i filmy, modele 3D, przestrzenie robocze (ich pliki idą z linkiem) i aplikacje. Aplikacja jest udostępniana taka, jaka jest – bez wcześniejszego publikowania; gdy zostanie opublikowana, link pokazuje opublikowaną kopię. Scena 3D, która umieszcza inne twoje elementy, jest składana przy tworzeniu linku. Kto go otworzy, może **Dodać do mojej Biblioteki**, by zachować kopię. Host bez aplikacji webowej pokazuje zamiast tego prostą stronę tylko do odczytu.
- **Kto go otwiera**: **Każdy z linkiem** albo **Wybrane osoby** – twoje kontakty na tym hoście; otwierają go tylko oni, zalogowani tam (i ty). Ten sam wybór jest na górze **⋯ → Kto to widzi**, nad tym, którzy asystenci mogą to widzieć. Otwarcie linku do twojego własnego elementu otwiera sam element, a link już dodany do twojej Biblioteki otwiera tę kopię – nigdy drugą.
- Przed utworzeniem wybierz **Opublikowane przez** (dowolny host, który przechowuje twoją Bibliotekę; dla elementu serwera jest to host tego serwera, wybrany za ciebie). Nie ma okresu do wybrania: link działa, dopóki go nie wyłączysz. Linki utworzone wcześniej z datą końca nadal wtedy wygasają.

## Tworzenie obrazów na serwerze

Asystent serwera może tworzyć obrazy z opisu i **kilku zdjęć referencyjnych** naraz – zdjęć z Biblioteki serwera (przez ich element) i zdjęć wysłanych w rozmowie. Powiedz, do którego folderu zapisać („wrzuć to do Olivia / Dataset”); odpowiedź mówi, gdzie trafiło. Jeśli referencja nie jest zdjęciem (np. ustalenie albo notatka) albo folder nie istnieje, mówi o tym i nic nie tworzy.

Każdy obraz utworzony w ten sposób zachowuje **opis i model**, którymi go zrobiono – otwórz jego informacje, aby je zobaczyć. Asystenci też je czytają, więc wiedzą, co przedstawia wygenerowany obraz, bez ponownego oglądania.

## Asystenci serwera: ich modele, modele zapasowe i wybór według zadania

Otwarte z serwera ustawienia asystenta pokazują **Modele serwera**: dostawców serwera, przez których odpowiada, po kolei. **Model 1** odpowiada; **Dodaj model zapasowy** dodaje modele, które odpowiadają, gdy te powyżej zawiodą – nawet w połowie odpowiedzi, po wykonanych już krokach. Gdy nic nie wybrano, używa ustawienia domyślnego serwera (jego **Routing → Czat**, jeden model). Model, który właśnie zawiódł (brak środków, przeciążenie), na chwilę przechodzi na koniec. Przy dwóch lub więcej **Wybieraj model według zadania** pozwala każdej turze wybrać: krótkie lub proste tury trafiają do najlżejszego modelu, długie pisanie i analizy do najmocniejszego – a lekki model, który uzna turę za trudniejszą, niż wyglądała, przekazuje ją mocniejszemu, zanim cokolwiek zmieni.

## Asystenci serwera: podręcznik, umiejętności i projekty

Asystenci serwera odpowiadający na hoście znają aplikację tak jak asystenci na telefonie: szukają w tym podręczniku i mają wbudowane umiejętności (budowanie aplikacji, pisanie workflowów…) – nie ma ich w ustawieniach **Umiejętności** serwera, gdzie pojawiają się tylko jego własne umiejętności. Pracują też nad projektami serwera: czytają i przeszukują pliki projektu, zmieniają je dokładnymi edycjami (ich odpowiedź pokazuje diff), dodają pliki, zakładają nowy projekt i zapisują workflowy; telefon każdego członka dostaje zmienione pliki. Asystent uruchamia polecenia na maszynie tylko wtedy, gdy w jego uprawnieniach włączone są **Polecenia**. Wiadomość wysłana w trakcie jego pracy czeka na trwającą odpowiedź, zamiast zaczynać drugą; Informacje o wiadomości przy jego odpowiedzi pokazują wiadomości z pokoju, które przeczytał, i to, czego szukał.

## Plany chmury Vexyline

Chmura Vexyline to host prowadzony dla ciebie. Jej plany (free, plus, pro) ustalają, ile możesz przechowywać, największy plik, budowanie, jak długo mogą działać linki udostępniania, pobrania na miesiąc, publikowanie dla innych oraz z których własnych modeli chmury możesz korzystać i jak często. Host, który prowadzisz sam, nie ma planów: to ty ustalasz jego limity.

**Ustawienia → Vexyline Cloud → Plan i kredyty** (także w profilu, pod kontem Vexyline Cloud) pokazuje twój plan i pozostałe w jednym oknie: stuknij plan, aby zobaczyć wszystko, co daje, i jego cenę miesięczną lub roczną. Plany ustalają też, ile serwerów możesz mieć (jeden na Free) i ile mocy obliczeniowej chmury dostajesz dla maszyn i projektów (Plus i Pro). Płatny plan, który się kończy, sam wraca do Free; nic nie jest usuwane. **Płacisz od razu w oknie** (aplikacja webowa, aplikacja desktopowa i aplikacja na Androida z vexyline.com): wybierz plan albo pakiet kredytów, potem sposób płatności – kartą (Flow, który otwiera swoją stronę w przeglądarce) albo kryptowalutą: USDC lub USDT na Solanie, Ethereum lub BNB Smart Chain, Bitcoin, Litecoin, Monero lub Wownero, wysłane prosto do Vexyline (nasza własna kasa: bez firmy płatniczej pośrodku). Faktura pokazuje monetę, potem jej sieć, kod QR i dokładną kwotę do skopiowania; **Zapłać moim portfelem Vexyline** otwiera Portfel → Wyślij już wypełniony. Okno samo się aktualizuje, gdy sieć potwierdzi płatność. **Anuluj płatność** zamyka fakturę – płatność, którą już wysłałeś, i tak dotrze i zostanie zaliczona. Aplikacje zainstalowane z App Store albo Google Play nie mogą sprzedawać planów poza rozliczeniami sklepów, więc te wersje pokazują plany, ale ich nie sprzedają; vexyline.com/account ma tę samą kasę.

## Zgłaszanie

**Zgłaszanie istnieje tylko w Vexyline Cloud.** W pokoju w Vexyline Cloud przytrzymaj wiadomość innej osoby lub asystenta i wybierz **Zgłoś**; profil osoby ma tam **Zgłoś** pod ⋯. Wybierz powód (spam, nękanie, treści seksualne, przemoc, coś nielegalnego, coś innego), dopisz wiersz, jeśli chcesz, i wyślij. Trafia to do zespołu Vexyline Cloud. Widzi to, co zgłosiłeś, i dwie wiadomości wcześniej, a nie resztę pokoju. Może to usunąć, ostrzec, zawiesić konto (może czytać, ale nie wysyłać) albo je zbanować.

To samo **Zgłoś** jest przy serwerze w Vexyline Cloud (jego ⋯ na pasku pokoi), przy publicznym asystencie serwera (jego ⋯) i przy cudzej aplikacji dodanej z wyszukiwania aplikacji (jej ⋯ w Bibliotece). Wszystko inne – pytanie, błąd, rozliczenia, prywatność – idzie przez **Ustawienia → Pomoc i wsparcie**: formularze Centrum pomocy trafiają do tego samego zespołu, a odpowiedź przychodzi e-mailem.

Nigdzie indziej nie ma Zgłaszania, bo nikt inny tego nie moderuje: pokój, który jest tylko na tym telefonie, to, co asystent napisał przez twojego własnego dostawcę albo model na telefonie, host prowadzony przez ciebie lub kogoś innego. Nic z tego nigdy nie jest nikomu wysyłane do sprawdzenia. Na hoście, który ktoś prowadzi sam, jego właściciel decyduje, kto tam jest (usunięcie z serwera, ban na serwerze).

## Maszyny w chmurze

Plus i Pro mają **moc obliczeniową chmury**: jedną pulę procesora, pamięci i dysku w Vexyline Cloud (Plus: 2 rdzenie, 6 GB pamięci, 20 GB dysku; Pro: 4 rdzenie, 24 GB, 80 GB). Twoje maszyny w chmurze i projekty w sieci ją dzielą, a nic nie liczy, ile ich masz – twórz tyle, ile się zmieści, i daj każdej rozmiar, jakiego potrzebuje. Procesor i pamięć liczą się tylko wtedy, gdy maszyna lub projekt **działa**; zatrzymane nic nie kosztują. Dysk liczy się, dopóki maszyna istnieje, bo jej pliki zostają.

**Ustawienia → Maszyny i projekty** (w **Inteligencji**) to jedno miejsce na to, co działa: **Maszyny** – twoje komputery z Command runnerem i każda maszyna w Vexyline Cloud z jej rozmiarem – potem **Projekty** – każdy hostowany przez ciebie projekt z kontenerami, z miejscem jego przestrzeni roboczej (twoja Biblioteka albo który serwer) – oraz twoje **Witryny** – stuknij jedną, aby **Otworzyć oryginał** (jej element, nigdy kopia), **Otworzyć stronę** i **Wycofać z sieci**. Stuknij projekt, aby otworzyć jego okno. W Ustawieniach serwera ta sama strona pokazuje tylko maszyny tego serwera i projekty hostowane z jego Biblioteki. Maszyny to komputery, na których asystenci pracują i uruchamiają polecenia; projekty to aplikacje z kontenerami w sieci z przestrzeni roboczej. Działają obok siebie i dzielą twój plan.

Stuknij maszynę w chmurze, aby zobaczyć jej stronę: jej stan, **Uruchom** / **Uśpij**, **Rozmiar**, **Używaj na tym telefonie** i **Usuń**. **Dodaj maszynę** ma dwie pigułki: **Vexyline Cloud** (pierwsza) pokazuje pulę – co jest używane i co zostało – oraz nazwę, procesor (w ćwiartkach rdzenia), pamięć i dysk nowej maszyny, potem **Utwórz**; uruchamia się przy pierwszym użyciu. **Twój własny komputer** konfiguruje komputer z Command runnerem. Jeśli maszyna się nie uruchamia, jej wiersz mówi dlaczego (limity, których nie dało się ustawić, silnik nie odpowiada). Usługa sama tworzy obraz maszyny za pierwszym razem – strona mówi o tym w trakcie. Jeśli uruchomienie przekroczyłoby pulę, Vexyline mówi, której części zabrakło – zatrzymaj inną maszynę lub projekt albo zmniejsz tę.

Maszyna to cały twój własny komputer: twoi asystenci odpowiadający w usłudze uruchamiają tam polecenia, budują, przechowują pliki i pilnują tego, co tam działa, gdy mają włączone Polecenia. Każda maszyna jest odizolowana: własne pliki, własne limity procesora, pamięci i procesów i żadnej drogi do cudzych maszyn ani danych usługi. Maszyna, której nikt przez jakiś czas nie używa, zasypia; jej pliki zostają, a budzi się przy następnym użyciu. **Uśpij** i **Uruchom** robią to ręcznie.

**Używaj na tym telefonie** dodaje ją do maszyn tego telefonu (Ustawienia → Maszyny i projekty), żeby asystenci na telefonie mogli z niej korzystać jak z maszyny w domu – przez usługę, z własnym tokenem maszyny w pęku kluczy telefonu. **Usuń** usuwa maszynę i każdy plik na niej. Jeśli twój plan się skończy, maszyny się zatrzymują i czekają; uruchamiają się znowu, gdy plan wróci.

Host, który prowadzisz sam, nie ma maszyn w chmurze – dodaj tam własną maszynę z Command runnerem.

## Aplikacje i hosting

Asystenci mogą odpowiadać w innych aplikacjach i witrynach (klucze, dymek czatu, narzędzia samej aplikacji), a projekty z Biblioteki serwera mogą działać na hoście pod własnym adresem – zob. **Asystenci w innych aplikacjach i hosting twoich projektów**.

## Pasek offline

Gdy żaden host nie jest połączony, Pokoje pokazują *Tylko na tym telefonie · Połącz host lub konto*. Jego okno wyjaśnia możliwości: **Połącz host**, **Mam zaproszenie**, **konto w chmurze Vexyline** albo **Zostań na tym urządzeniu** (wszystko działa dalej; nic nie opuszcza telefonu). Gdy tylko jakiś host zostanie połączony, pasek znika.

## Synchronizowanie tylko niektórych elementów

Okno **Co przechowuje** hostu ma **Tylko wybrane przeze mnie elementy**: stuknij **Wybierz w Bibliotece** – Biblioteka otwiera się w trybie zaznaczania bez zaznaczeń (wyszukiwanie i filtry działają), stuknij elementy, potem **Gotowe**. Synchronizowane są tylko one.

## Co dalej

Uprawnienia pokój po pokoju w aplikacji, ekran zużycia dla asystentów serwera i budżety na serwer.

## Prywatność

Tokeny logowania zostają w pęku kluczy twojego telefonu. Host przechowuje tylko ich skrót, a hasła jako skróty Argon2id. Klucze dostawców na hoście są pieczętowane, jak opisano wyżej. Twój własny host trzyma twoje dane na twojej maszynie; nic nie trafia do Vexyline.
