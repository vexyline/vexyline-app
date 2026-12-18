# Portfel

Karta **Portfel** zawiera twoje portfele Solana, Ethereum, BNB Smart Chain, Monero i Wownero oraz tokeny takie jak USDC i USDT. Wszystkie pochodzą z 12 słów – na początku twojej frazy odzyskiwania, tych samych słów, które chronią twoje szyfrowane pokoje. Nie potrzebujesz innego konta ani hasła. Klucze masz tylko ty: Vexyline nigdy ich nie widzi i nie może przenieść ani odzyskać tego, co jest w twoich portfelach.

```figure:cards
key | Jeden zestaw 12 słów | Słowa otrzymane przy konfiguracji szyfrowania otwierają też twoje portfele. Zostają w pęku kluczy tego telefonu.
shield | Twoje klucze, nie nasze | Każdy klucz powstaje na telefonie ze słów, kiedy jest potrzebny. Nic o nich nie trafia na serwer.
phone | Te same środki gdzie indziej | Wpisz słowa w Phantom, MetaMask lub Cake Wallet (Monero, jako BIP39), a pojawią się te same środki.
```

## Otwórz swoje portfele

- **Najpierw PIN blokady aplikacji**: portfele otwierają się tylko z nim (Ustawienia → Prywatność → **Blokada aplikacji**). Bez niego karta Portfel pokazuje **Ustaw PIN**; usunięcie PIN-u zamyka portfele, dopóki znów go nie ustawisz.
- **Skonfiguruj szyfrowanie tutaj** (Ustawienia → Prywatność i bezpieczeństwo → Szyfrowanie): portfele są gotowe od razu.
- **Masz już swoje słowa**: Portfel → **Użyj moich 12 słów**, potem je wpisz.
- **Nowe słowa tylko dla portfeli**: Ustawienia → Prywatność i bezpieczeństwo → Szyfrowanie → **Zestawy kluczy** → **Nowy zestaw kluczy**.

Portfel otwiera się od razu: korzysta z adresów zapisanych na telefonie i uzupełnia salda, gdy napływają.

## Monety i tokeny

Pasek pod tytułem działa jak foldery Biblioteki. Stuknij monetę, aby ją otworzyć; stuknij **+**, aby dodać więcej:

- **Bitcoin i Litecoin**: są od początku, każdy z jednym natywnym adresem SegWit (bc1q…, ltc1q…).
- **Ethereum**: też jest od początku, zaraz po Bitcoinie. **BNB Smart Chain** dodajesz przez **+**; oba dzielą jeden adres (ten, który MetaMask pokazuje dla twoich słów).
- **Tokeny**: USDC i USDT na Solanie, Ethereum i BNB Smart Chain, pod adresami publikowanymi przez ich emitentów.
- **Twój własny token**: wybierz sieć i wklej adres tokena. Jego miejsca dziesiętne są odczytywane z sieci. Każdy może stworzyć token o dowolnej nazwie, więc dodawaj tylko adresy od samych twórców tokena.

Ikona **wyszukiwania** w nagłówku znajduje monetę lub token po nazwie, symbolu lub sieci, także te, które możesz dopiero dodać. **…** → **Ukryj** usuwa dodaną monetę z paska; jej środki zostają tam, gdzie są.

## Twoje aktywa

**Twoje aktywa** pokazują, co posiadasz, w dolarach i zmianę w ciągu 24 godzin (ceny z CoinGecko – wysyłana jest tylko nazwa monety, nigdy twój adres). Stuknij, aby otworzyć wykres ceny dla **1D**, **1T**, **1M** lub **1R**; dotknij linii, aby zobaczyć datę, godzinę i wartość w tym punkcie. Cena Wownero pochodzi z Neroswap (cena ważona wolumenem z rynków, które uwzględnia).

## Odbierz

Stuknij **Odbierz**. Pokazuje kod QR ze znakiem Vexyline i adres, z opcjami **Kopiuj** i **Udostępnij**. Wysyłaj na ten adres tylko tę monetę, w tej sieci. Token trafia na adres swojej sieci (USDC na Solanie na twój adres Solana).

Dla Monero i Wownero **Nowy adres** w każdej chwili daje świeży adres (podadres), a **Dla pokoju** daje pokojowi własny, wybrany z twoich pokoi przez wyszukiwanie. Płatności do różnych pokoi nie da się wtedy ze sobą powiązać. Pokój zachowuje swój adres. Adresy są numerowane po kolei, więc każdy portfel, który przywraca twoje słowa, je znajdzie.

## Wyślij

Na Solanie, Ethereum i BNB Smart Chain, dla monet i tokenów: **Wyślij** → wklej lub zeskanuj adres → kwota (**Maks.** zostawia opłatę sieciową) → **Sprawdź** → **Wyślij teraz** → potwierdź, że to ty. Wysłanej płatności nie da się cofnąć.

- **Opłata sieciowa**: Wolno, Normalnie lub Szybko, każda wyceniona w monecie sieci przed wysłaniem. Szybko płaci najwyżej 35% ponad cenę sieci na Ethereum i BNB; na Solanie dopłata jest ograniczona do 0,0005 SOL.
- Token potrzebuje odrobiny monety swojej sieci na opłatę (SOL, ETH lub BNB) – opłata jest zawsze płacona w tej monecie, nigdy w tokenie. Jeśli jej brakuje, komunikat mówi o tym w całości.
- Wklejenie własnego adresu tego portfela zostanie zasygnalizowane.
- Na Solanie, jeśli odbiorca nigdy nie miał tego tokena, tworzone jest dla niego konto – około 0,002 SOL, jednorazowo.
- Żądanie płatności (kod QR ze sklepu albo własna kasa Vexyline) wypełnia adres, kwotę i token, a jego odnośnik idzie razem z płatnością, aby sklep ją znalazł.

## Monero i Wownero

Twój telefon (lub przeglądarka) sam znajduje twoje Monero i Wownero: czyta łańcuch twoim kluczem widoku – od chwili utworzenia zestawu kluczy tutaj (wcześniej nic nie mogło przyjść) albo od 2 dni wcześniej dla zestawów kluczy z wcześniejszych wersji lub wpisanych ręcznie (starsze płatności: **Skanuj od**) – i pokazuje **Czytanie łańcucha… %** pod saldem, aż pojawi się **Aktualne · blok …**. Gdy Portfel jest otwarty, co 20 sekund szuka nowych bloków, a saldo i Aktywność aktualizują się same. Jeśli skan się zatrzyma, wiersz mówi dlaczego – stuknij go, aby spróbować ponownie. Nie potrzebujesz własnego węzła: twój host używa publicznych węzłów i czyta bloki po kilkaset naraz. Płatność do ciebie pojawia się, gdy tylko trafi do mempoola (**w mempoolu**, liczona jako przychodząca), potem **potwierdzanie (1/10)** i tak dalej. Nowe **Skanuj od** przejmuje od razu – trwający skan się zatrzymuje. Podczas skanu wiersz pokazuje pozostałe bloki i, gdy zna już prędkość, mniej więcej ile to potrwa – a pod nim, gdzie skan się zaczął i ile trwał ostatni krok. Jeśli węzeł jest wolny, wiersz liczy sekundy oczekiwania, mówi, co robi twój host (pyta węzeł, pobiera – ile MB – albo sprawdza bloki) i dlaczego ostatnia próba się nie udała. Jeśli skan wydaje się zablokowany, **… → Skanuj od → Testuj połączenie** pokazuje, jak odpowiada każdy węzeł używany przez twojego hosta, pyta każdy węzeł o wysokość na nowych połączeniach (serwery za jednym adresem, które się rozjechały, pokazują się jako „wysokości się różnią” – zwykły powód, dla którego skan zwalnia blisko szczytu), próbuje prawdziwej ścieżki skanu blisko szczytu, mierzy czas skanu tego urządzenia – a **Kopiuj raport** wkłada wszystko do schowka, żeby to przesłać dalej. **Sprawdź płatność** (na tej stronie): wklej identyfikator transakcji płatności – twoje urządzenie ustala kluczem widoku, czy jest twoja, ile i w którym bloku, a **Skanuj od tego bloku** ją znajduje. Jeśli mówi, że nie jest do tego portfela, trafiła na adres innego zestawu kluczy albo do innego portfela. Nic z twoich kluczy nie opuszcza urządzenia: bloki pochodzą od twojego hosta Vexyline (każdy blok, więc nic się o tobie nie dowiaduje) albo z twojego własnego węzła.

- **Saldo**: wszystko, co przyszło. To, co przyszło w ostatnich kilku blokach (10 w Monero, 4 w Wownero – w obu przypadkach około 20 minut), jest pokazane jako przychodzące: potem można to wydać.
- **Wyślij**: te same kroki co przy innych monetach. Płatność jest budowana i podpisywana na twoim urządzeniu, gdy stukniesz **Sprawdź** (przycisk mówi, co robi: czyta łańcuch, pyta o opłatę, wybiera wyjścia do mieszania), więc widoczna opłata jest dokładna; płatność wychodzi dopiero po twoim potwierdzeniu. Jeśli któryś krok się nie uda, czerwony wiersz mówi który i dlaczego. **Maks.** wysyła wszystko, co można wydać, minus dokładna opłata.
- **… → Skanuj od bloku lub daty**: dla portfela, który dostał pieniądze, zanim został tu skonfigurowany – ostatni miesiąc, 6 miesięcy, rok, dzień, który wpiszesz, albo numer bloku („wysokość przywracania” z innego portfela). Strona pokazuje obecną wysokość łańcucha. Dalej wstecz trwa dłużej (rok to około 260 000 bloków Monero, 105 000 bloków Wownero).
- W przeglądarce potrzebują połączonego hosta Vexyline (ich węzły odrzucają strony WWW). Przeglądarki nie mają przeciągania w dół: użyj przycisku odświeżania u góry.

Wownero ma własne zasady – pierścienie po 22, bloki co pięć minut, własny nagłówek bloku i prefiksy adresów – a silnik Vexyline dla niego to silnik Monero dostosowany dokładnie do tych zasad.

## Bitcoin i Litecoin

Natywne adresy SegWit (bc1q…, ltc1q…) – te same, które BlueWallet, Sparrow i Electrum (Bitcoin) oraz Electrum-LTC, Trust i Exodus (Litecoin) pokazują dla twoich 12 słów. Każda moneta używa jednego adresu; reszta z płatności wraca na niego.

- **Saldo i aktywność**: odczytywane z mempool.space (Bitcoin, potem blockstream.info) i litecoinspace.org. To, czego jeszcze nie ma w bloku, jest pokazane jako oczekujące. Jeśli aplikacja nie może się z nimi połączyć, pyta twój host Vexyline.
- **Wyślij**: płatność jest budowana i podpisywana na twoim urządzeniu, gdy stukniesz **Sprawdź**, dla każdej prędkości (Wolno, Normalnie, Szybko według bieżących stawek sieci), więc widoczna opłata jest dokładna. **Maks.** wysyła wszystko minus opłata. Urządzenie opuszcza tylko podpisana płatność.
- **Klucz konta (xpub)**: na Bitcoinie lub Litecoinie **⋯ → Adres i klucze** pokazuje adres i klucz konta (m/84'/0'/0' dla Bitcoina, m/84'/2'/0' dla Litecoina) jako **zpub** (Sparrow, BlueWallet, Electrum, Electrum-LTC), **xpub** (ten sam klucz, dla usług, które o niego proszą) i **deskryptor** (Bitcoin Core, Litecoin Core). Nie może przenosić środków, ale kto go ma, widzi każdą płatność konta.
- **Całe konto**: portfel znajduje każdy użyty adres konta – tak jak inne portfele, do 20 nieużytych z rzędu – więc płatności na inne jego adresy są w saldzie i aktywności i można je wysłać. Dzięki temu klucz konta może przyjmować płatności gdzie indziej: wklej go do kasy Vexyline (`PAY_BTC_XPUB` / `PAY_LTC_XPUB`) lub do usługi płatniczej, a to, co tam przyjdzie, pojawi się tutaj. Kasa nigdy nie używa pierwszego adresu (tego, który pokazuje ten portfel), a płatność sprzed faktury nigdy nie jest do niej liczona.

## Aktywność

Każda moneta i token ma swoją aktywność: odebrane, wysłane, nieudane, z kwotą i godziną. Stuknij wiersz, aby go otworzyć – identyfikator transakcji, druga strona i opłata sieciowa, każde do skopiowania – oraz **Zobacz w eksploratorze**. Monety i tokeny Solany pochodzą z sieci; tokeny Ethereum i BNB są odczytywane z sieci i przechowywane na tym telefonie (**Starsze** czyta dalej wstecz); samo ETH pochodzi z publicznego indeksu Blockscout, z **Starsze** po więcej. Dla BNB i innych sieci dodaj API eksploratora w **… → Sieci i węzły** (dowolny adres zgodny z Etherscan z twoim kluczem, na przykład BscScan), a pokaże się wszystko odebrane i wysłane; bez niego widać tylko to, co wysłałeś stąd. Monero pochodzi z własnego skanu twojego urządzenia.

## Więcej (…)

- **Klucze publiczne** (Monero, Wownero): adres, publiczny klucz wydawania i publiczny klucz widoku – można je bezpiecznie udostępniać. Prywatny klucz widoku, po potwierdzeniu, że to ty, pozwala portfelowi tylko do odczytu widzieć, co przychodzi, bez możliwości wydania. Inne monety pokazują swoje adresy.
- **Pokaż frazę odzyskiwania**: 12 słów otwiera się w Szyfrowanie → Zestawy kluczy. Dla Monero i Wownero wybierasz: **12 słów** (wszystkie portfele zestawu kluczy) lub **25 słów** (własny seed tej monety, pokazany w oknie).
- **Zestaw kluczy**: których 12 słów używa portfel. Każdy zestaw kluczy to osobne portfele – inne adresy, inne środki.
- **Sieci i węzły**: węzeł każdej sieci, czy odpowiada, oraz **Użyj mojego węzła** dla własnego. Dla sieci EVM także **API eksploratora**, które wypełnia aktywność.
- **Skanuj od daty** (Monero): patrz wyżej.
- **Usuń z tego telefonu**: usuwa słowa zestawu kluczy tylko z tego telefonu. Środki zostają tam, gdzie są, a słowa je przywrócą.

## Potwierdź, że to ty

Pokazanie słów lub kluczy i wysłanie pieniędzy najpierw pytają – od razu w oknie: odcisk palca lub twarz albo PIN blokady aplikacji na klawiaturze numerycznej w oknie (klawiatura telefonu się nie otwiera).

## Węzły

Aplikacja domyślnie pyta publiczne węzły: PublicNode dla Solany, Ethereum i BNB Smart Chain (własny punkt dostępu Solana Foundation odrzuca przeglądarki, więc jest tylko zapasowy), węzeł Cake Wallet dla Monero i węzeł projektu Wownero (node.wownero.org). Węzeł widzi twój adres IP i o które adresy pytasz; twój własny węzeł widzi tylko ciebie. W przeglądarce węzeł musi pozwalać stronom WWW na zapytania – węzły Monero tego nie robią, więc aplikacja webowa czyta Monero przez twojego hosta Vexyline. Na telefonie z ustawionym własnym węzłem Monero telefon pyta go bezpośrednio.

Twój własny węzeł Monero lub Wownero: w przeglądarce pyta go za ciebie twój host (strona WWW tego nie potrafi), a wiersz w Sieciach mówi, czy odpowiedział – a jeśli nie, to dlaczego (w międzyczasie używany jest domyślny). Węzeł drugiej sieci – węzeł Wownero ustawiony jako węzeł Monero – jest odrzucany z tym powodem (uczyniłby każdy blok nieczytelnym). Gdy publiczne punkty dostępu Solany odmawiają podania sald tokenów (USDT, USDC), pyta o nie twój host. Gdy sieć jest nieosiągalna, pod saldem pojawia się przycisk **Spróbuj ponownie**.

**Dodaj sieć** (w Sieciach i węzłach) dodaje dowolną sieć EVM, jak w MetaMask: jej nazwę, adres węzła, chain ID, symbol monety i (opcjonalnie) eksplorator. Aplikacja najpierw pyta węzeł o chain ID i odrzuca węzeł, który odpowiada dla innego łańcucha. Jego moneta pojawia się potem pod **+**, a jego tokeny można dodać po adresie.

## Ten sam portfel w innych aplikacjach

```figure:steps
key | Solana | W Phantom, Solflare lub Backpack: zaimportuj 12 słowami. Pierwsze konto jest twoje (m/44'/501'/0'/0').
layers | Ethereum, BNB | W MetaMask, Rabby lub Trust: zaimportuj 12 słowami. Pierwsze konto jest twoje (m/44'/60'/0'/0/0).
lock | Monero | W Cake Wallet: Przywróć → Monero → BIP39 (12 słów). W Feather lub Monero GUI: … → Pokaż frazę odzyskiwania → 25 słów.
words | Wownero | W portfelu Wownero: … → Pokaż frazę odzyskiwania → 25 słów.
key | Bitcoin | W BlueWallet, Sparrow lub Electrum: zaimportuj 12 słów jako natywny portfel SegWit (BIP84).
key | Litecoin | W Electrum-LTC, Trust lub Exodus: zaimportuj 12 słów (natywny SegWit, m/84'/2'/0').
```

Gdy portfel pyta o **wysokość przywracania**, wybierz datę sprzed pierwszej płatności. Wcześniej jest zawsze bezpiecznie, tylko wolniej.

## Chroń je

- Każdy, kto ma twoje 12 słów, może zabrać to, co jest w twoich portfelach. Nigdy nie wpisuj ich na stronie internetowej i nigdy nikomu ich nie wysyłaj. Wsparcie Vexyline nigdy o nie nie poprosi.

## Skąd się biorą klucze

Klucze twoich portfeli opierają się na otwartych standardach: BIP-39 zamienia słowa w seed; SLIP-10 i BIP-32 tworzą z niego klucz każdej monety.

| Moneta | Ścieżka | Tak samo jak |
| --- | --- | --- |
| Solana | m/44'/501'/0'/0' | Phantom, Solflare, Backpack |
| Ethereum, BNB Smart Chain | m/44'/60'/0'/0/0 | MetaMask, Rabby, Trust |
| Monero | m/44'/128'/0'/0/0, potem sc_reduce32 | Cake Wallet (BIP39), Spice, Unstoppable |
| Wownero | m/44'/417'/0'/0/0, potem sc_reduce32 | jego 25-wyrazowy seed w dowolnym portfelu Wownero |
| Bitcoin | m/84'/0'/0'/0/0 (natywny SegWit) | BlueWallet, Sparrow, Electrum |
| Litecoin | m/84'/2'/0'/0/0 (natywny SegWit) | Electrum-LTC, Trust, Exodus |
