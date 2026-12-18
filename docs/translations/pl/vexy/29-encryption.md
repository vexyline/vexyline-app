# Szyfrowane pokoje

Pokój **szyfrowany end-to-end** można czytać tylko na urządzeniach osób, które w nim są. Jego wiadomości, zdjęcia, pliki i wiadomości głosowe są zamykane na twoim urządzeniu, zanim go opuszczą. Host przechowuje je jako szum, zarówno w Vexyline Cloud, jak i na serwerze, który prowadzisz sam. Nikt, kto prowadzi host, nie może ich odczytać, łącznie z Vexyline.

```figure:flow
phone | Twój telefon | Umowa podpisana — do zobaczenia o dziewiątej.
host | Host | 9fQxL2vT+aB0kz7WcR1nHq3sYp8uE5mJ4dGt6oVyXi
phone | Ich telefon | Umowa podpisana — do zobaczenia o dziewiątej.
```

## Twoje klucze to twoje zestawy kluczy

Szyfrowane pokoje otwierają się tymi samymi **12 słowami** co portfele — twoimi **zestawami kluczy** w Ustawienia → Prywatność i bezpieczeństwo → **Szyfrowanie**. Nie trzeba niczego więcej konfigurować:

```figure:steps
key | Zestaw kluczy tworzy twoje klucze | Na twoim urządzeniu, z jego 12 słów: klucz X25519 i klucz ML-KEM-768 (postkwantowy). Host dostaje tylko połówki publiczne.
lock | Twój pierwszy szyfrowany pokój używa Main | Jeśli nie masz jeszcze zestawu kluczy, wtedy powstaje Main — jego 12 słów jest w Zestawach kluczy, do zapisania.
words | Każdy zestaw kluczy otwiera swoje pokoje | Na każdym hoście, sam — nic nie trzeba wpisywać ponownie.
```

Tworzenie kluczy za pierwszym razem celowo trwa sekundę: ta powolność sprawia, że zgadywanie słów jest beznadziejne.

## Utwórz szyfrowany pokój

Nowy pokój → wybierz host (lub otwórz serwer) → włącz **Szyfrowanie end-to-end**. Decydujesz przy tworzeniu pokoju; później nie da się tego zmienić.

- **Twój własny pokój**: jego nazwa też jest szyfrowana. Udostępnij go przez Menu pokoju → **Kod pokoju**.
- **Pokój na serwerze**: jego członkami są wszyscy, którzy mogą widzieć pokój. Jego nazwa pozostaje widoczna na serwerze, jak nazwy innych pokojów; wiadomości i pliki są szyfrowane.

Szyfrowany pokój ma na liście małą **kłódkę** obok nazwy.

Przy kilku zestawach kluczy wybierz w polu **Klucze z**, którego używa (Main, jeśli nie wybierzesz innego).

## Inne urządzenie

Na nowym telefonie lub w aplikacji webowej zaloguj się, a potem dodaj swoje 12 słów w **Zestawy kluczy** → **Wprowadź 12 słów**. Szyfrowane pokoje na każdym hoście otworzą się same. Część każdego hosta na stronie Szyfrowanie mówi, który zestaw kluczy otwiera jego pokoje; jeśli używają słów, które nie są żadnym zestawem kluczy na urządzeniu, mówi to i proponuje **Wprowadź 12 słów**.

## Zgubione słowa?

Jeśli żadne urządzenie nie ma słów, których używają pokoje hosta, wybierz tam **Zacznij od nowa z nowymi kluczami**: twój główny zestaw kluczy stanie się ich kluczami.

```figure:cards
users | Pokoje z innymi ludźmi wrócą | Gdy tylko ktoś z nich otworzy pokój, jego urządzenie przekaże twoim nowym kluczom każdy klucz pokoju od twojego dołączenia.
lock | Pokój, w którym byłeś tylko ty, pozostanie zamknięty | Nikt inny nie ma jego klucza, więc nie da się go znowu otworzyć.
phone | Twoje inne urządzenia potrzebują zestawu kluczy | Wpisz tam raz 12 słów Main.
```

## Gdy ktoś odchodzi

Gdy ktoś, kto mógł czytać pokój, opuszcza go lub zostaje usunięty z serwera, następna wiadomość czeka, aż urządzenie któregoś członka utworzy **nowy klucz pokoju** dla pozostałych. Dzieje się to samo. Osoba, która odeszła, zachowuje to, co mogła przeczytać wcześniej, i nigdy nie dostaje nowego klucza.

## Co się zmienia w szyfrowanym pokoju

Nic, co zostanie napisane lub powiedziane w pokoju, nie trafia do dostawcy:

- tłumaczenie i zamiana mowy na tekst działają tylko na urządzeniu;
- rozmowy nie mają napisów;
- asystenci odpowiadają tylko modelem na urządzeniu; pozostali o tym informują;
- asystent, którego pytasz prywatnie, widzi tylko twoje pytanie, nie rozmowę;
- powiadomienia mówią tylko „Nowa zaszyfrowana wiadomość”.

## Dokumenty i wpisy Biblioteki

Wpis wysłany w zaszyfrowanym pokoju (dokument, notatka, obraz lub plik z Twojej Biblioteki) idzie w całości, zapieczętowany jak zdjęcie. Jego klucz podróżuje wewnątrz zaszyfrowanej wiadomości. Pozostali widzą tytuł i pierwsze linijki; dotknięcie otwiera go w ich Bibliotece. Projekty i aplikacje idą tylko jako tekst.

Wpisy z zaszyfrowanego pokoju zostają na urządzeniu: napisane tam przez asystenta, wklejone tam albo otwarte z wiadomości. Synchronizacja Biblioteki nigdy nie wysyła ich na host, a pokój nie proponuje Biblioteki serwera. Link do udostępnienia to jedyny sposób, by umieścić czytelną kopię na hoście, i panel linku o tym mówi.

## Co host nadal widzi

Host nie może przeczytać wiadomości, plików ani nazwy Twojego własnego pokoju. Widzi jednak, kto jest w pokoju, kiedy wysyłane są wiadomości i jaki jest rozmiar wiadomości i plików. Rozmowy są szyfrowane między urządzeniami przez WebRTC; ich klucze są uzgadniane przez host i nie są jeszcze sprawdzane z kodami bezpieczeństwa. Na Twoich urządzeniach otwarte wiadomości i pliki są przechowywane jak inne, więc zablokuj aplikację (Blokada aplikacji), jeśli inni korzystają z Twojego telefonu.

## Kod bezpieczeństwa

**Twój kod bezpieczeństwa** (Ustawienia → Szyfrowanie) to krótki kod utworzony z twoich kluczy publicznych. W szyfrowanym pokoju **⋯ → Kody bezpieczeństwa** pokazuje kod każdego członka tak, jak TWOJE urządzenie przechowuje jego klucze — klucze, dla których pieczętuje klucz pokoju. Poproś tę osobę, by przeczytała ci swój własny kod, osobiście lub w rozmowie: te same cyfry oznaczają, że to jej prawdziwe klucze i nikt, łącznie z hostem, nie podmienił ich po drodze. Inne cyfry: jej klucze zostały zastąpione (albo utworzyła nowe) — nie udostępniaj tam sekretów, dopóki nie poznasz powodu.

## Zestawy kluczy

Ustawienia → Bezpieczeństwo i prywatność → Szyfrowanie zaczyna się od **Twoje zestawy kluczy — pokoje i portfele**: zestawów 12 słów przechowywanych na tym telefonie. Każdy mówi, co otwiera: **Pokoje i portfele**, tylko pokoje, tylko portfele lub **Nieużywany**. **Nowy zestaw kluczy** tworzy 12 nowych słów (pokazanych raz; zobaczysz je ponownie po PIN-ie lub odcisku palca), a **Dodaj 12 słów** dodaje słowa z innego portfela. Stuknij zestaw, aby pokazać jego słowa, **Używaj dla pokojów i portfeli**, **Zmień nazwę** lub **Usuń z tego telefonu**. **Używaj dla pokojów i portfeli** przełącza portfel na ten zestaw i przenosi twoje szyfrowane pokoje na każdym hoście na klucze utworzone z jego słów — każdy klucz pokoju, który to urządzenie potrafi odczytać, jest przenoszony najpierw; stare słowa przestają otwierać twoje pokoje, a twoje inne urządzenia raz potrzebują nowych słów. Każdy zestaw kluczy sam otwiera swoje pokoje; w Nowym pokoju pole **Klucze z** wybiera zestaw dla nowego szyfrowanego pokoju. Poniżej **Szyfrowane pokoje** każdego hosta mówią, które zestawy kluczy otwierają je na tym urządzeniu (jeśli żaden: **Wprowadź 12 słów**).

## Część techniczna

```figure:cards
key | X25519 + ML-KEM-768 | Klucz pokoju trafia do każdego członka opakowany obydwoma. Pozostaje bezpieczny, dopóki trzyma się którykolwiek, także wobec przyszłych komputerów kwantowych.
shield | XChaCha20-Poly1305 | Każda wiadomość i plik są nim pieczętowane. Zmieniony bajt jest odrzucany.
words | scrypt | Zamienia twoje 12 słów w klucz, który zamyka twoje klucze (N = 2^15, r = 8, p = 1).
```

Klucze korzystają z audytowanych bibliotek noble. Fraza używa angielskiej listy słów BIP-39: 128 losowych bitów plus suma kontrolna. W aplikacji webowej klucze są przechowywane w pamięci tej przeglądarki, nie w pęku kluczy telefonu.
