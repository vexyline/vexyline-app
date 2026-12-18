# Projekty i mapy

Asystenci odnajdują się w dużych rzeczach — projekcie z kodem, twojej Bibliotece, długim pokoju — dzięki **mapom**: co tam jest, jak łączą się części i krótkie podsumowanie każdej z nich, tak by czytać tylko to, co ważne.

## Prześlij projekt

1. W pokoju stuknij **+** → **Plik** i wybierz **.zip** projektu.
2. Aplikacja rozpakowuje go do własnej przestrzeni roboczej (oryginalne archiwum zostaje), pomija zależności, wyniki budowania i pliki binarne, i tworzy jego mapę: foldery, pliki, funkcje i klasy, sekcje dokumentów, skrypty projektu, który plik importuje który i jakich pakietów używa.
3. W Bibliotece pojawia się wpis **przestrzeni roboczej** z podsumowaniem i tym, czego nie udało się zmapować.
4. Pytaj o kod projektu w pokoju („gdzie obsługiwane jest logowanie?”, „co robi ten zip?”): asystent odpowiada na podstawie mapy projektu i plików, które czyta.

Potem po prostu pytaj: „jak zbudowany jest sklep?”, „gdzie obsługiwane jest logowanie?”, „zmień nazwę tej funkcji wszędzie, gdzie jest używana”.

## Jak asystent z nią pracuje

Zaczyna od przeglądu, znajduje właściwą część, otwiera ją, by zobaczyć, co zawiera i z czym się łączy, a potem czyta tylko potrzebne wiersze. Możesz to śledzić w krokach pod jego odpowiedzią i w **Informacje o wiadomości → Jak do tego doszło**.

Przy dużej pracy (aplikacja z wielu plików, długi refaktoring) asystent dzieli ją na **zadania**. Każdy krok wymienia potrzebne pliki i notatki, a w każdej turze asystent wczytuje tylko kontekst tego kroku — pliki w bieżącej wersji, to, co zrobiły wcześniejsze kroki — zamiast całego projektu. Duże różnice w historii liczy szybki natywny rdzeń aplikacji.

## Jak rzeczy się łączą

Wszystko na mapie — funkcja, sekcja wpisu Biblioteki, pytanie w pokoju — łączy się z **nazwami**, które definiuje, wywołuje lub wspomina. Dzięki temu asystent może odpowiedzieć:

- „kto wywołuje tę funkcję?” i „gdzie jest zdefiniowana?”;
- „które notatki to omawiają?” — sekcja Biblioteki wspominająca `makeStore` spotyka funkcję, która ją definiuje;
- „jak moje pytanie ma się do tego pliku?” — podąża łańcuchem od pytania, przez nazwę, do kodu.

Wywołania w kodzie są dopasowywane po nazwie, więc wywołanie nazwy zdefiniowanej w kilku miejscach łączy się ze wszystkimi. Asystenci o tym wiedzą i sprawdzają źródło.

## Zapisywanie relacji we własnych notatkach

Każdy wpis Biblioteki lub wiadomość może określać relacje, za którymi asystent podąży:

- `[[Humboldt Current]]` oznacza pojęcie; każde miejsce, w którym się pojawia, jest połączone.
- Wiersz taki jak `Humboldt Current --cools--> Chilean coast` określa relację. Każdy taki wiersz staje się połączeniem, po którym asystent może przejść: „na co wpływa Prąd Humboldta dwa kroki dalej?”, „jak El Niño wiąże się z Valparaíso?”.
- Nazwy w odwrotnych apostrofach (`fetchTideTable`) dołączają do map kodu.

## Jak asystent pracuje z kodem

- **Nigdy nie czyta dwa razy tych samych wierszy.** Wszystko, co przeczytał w zadaniu, zostaje w zasięgu wzroku — jego **zestaw roboczy** — aktualizowane podczas edycji (widzi każdy plik takim, jaki jest teraz). Gdy później powiesz *kontynuuj*, zadanie zaczyna z tymi samymi plikami pod ręką.
- **Instrukcje projektu.** `VEXYLINE.md` (lub `AGENTS.md` / `CLAUDE.md`) w projekcie jest czytany na początku każdego zadania: konwencje, polecenia do budowania i testowania, czego nie ruszać. Poproś asystenta, by coś *zanotował* („zanotuj, że testy uruchamia się przez cargo test -p core”), a doda tam wiersz.
- **Szerokie pytania trafiają do pomocnika.** „Jak podpięte jest logowanie?” — asystent wysyła *eksploratora*, który szuka we własnym kontekście i wraca z odpowiedzią i dokładnymi miejscami, by główne zadanie zachowało skupienie.
- Tury programistyczne mają wiele małych kroków (szukaj → czytaj → edytuj → sprawdź) i trwają, dopóki wciąż edytują i sprawdzają.

## Znajdowanie kodu

Asystent szuka najpierw najtańszą drogą: **grep** (wyrażenie regularne w przestrzeni roboczej, z wierszami wokół każdego trafienia) → czytanie tylko potrzebnych wierszy → edycja po numerach wierszy. Mapa służy do dużych projektów i śledzenia zależności: kto wywołuje funkcję, co się zepsuje, jeśli się zmieni, jak łączą się dwie części.

W krokach odpowiedzi stuknij krok, aby go rozwinąć: krok **zapisu** kończy się przyciskiem **Pokaż zmiany** (różnica pliku, jak w historii przestrzeni roboczej), a krok **odczytu** przyciskiem **Pokaż wiersze a–b** (tylko przeczytane wiersze).

## Edycje

Asystent zmienia pliki po numerach wierszy z tego, co przeczytał: nigdy nie przepisuje całego pliku, by zmienić kilka wierszy. Po edycji aktualizowana jest tylko część mapy tego pliku — reszta projektu pozostaje nietknięta, więc duże projekty działają szybko, a mapa jest spójna. Jeśli plik zmienił się od chwili odczytu, edycja jest odrzucana i asystent czyta go ponownie, więc zmiana nigdy nie trafia w złe miejsce. Każdą edycję można dokładnie cofnąć — poproś o cofnięcie, a przywróci ostatnią zmianę w tym pliku.

Każdy odczyt i zapis podaje **przestrzeń roboczą**, w której się odbywa, **wersję** pliku
(krótki kod jego zawartości), a przy zapisie także **zestaw zmian**, do którego trafił,
i ile wierszy dodał i usunął. Edycja oparta na starszej wersji jest
odrzucana bez żadnych zmian, a ponowione zapytanie nie jest stosowane dwa razy.

## Historia przestrzeni roboczej

Historia przestrzeni roboczej wymienia jej zestawy zmian, najnowsze najpierw; każdy plik jest oznaczony
**+** dodany, **~** zmieniony lub **−** usunięty, z liczbą wierszy. Asystent może
otworzyć różnicę jednego pliku w jednym zestawie zmian, a przed cofnięciem zestawu zmian może
podejrzeć, co zostałoby przywrócone, co zostaje nietknięte, bo zmieniło się od tamtej pory,
i których plików dotknęły późniejsze zmiany.

## Czy mapa jest aktualna?

Mapa mówi, kiedy jest **w tyle** za swoją przestrzenią roboczą: ile zmian wprowadzono
od jej zbudowania. Wtedy numery wierszy i nazwy z mapy mogą się nie zgadzać, a
asystent czyta plik przed edycją (Diagnostyka → **Aktualizuj mapy teraz**
odbudowuje mapy).

Dwie przestrzenie robocze mogą mieć tę samą nazwę (kopia do porównania jest w porządku): lista pokazuje,
jak stara jest każda, a asystent tworzący przestrzeń o nazwie już używanej najpierw dostaje informację
o istniejącej.

## Czego mapy nie wiedzą

Mapy powstają przez czytanie plików w poszukiwaniu wzorców, a nie przez ich uruchamianie czy pełną kompilację. Wywołania między funkcjami są dopasowywane po nazwie, a wywołania przez obiekt (`store.dispatch(…)`) nie są śledzone. Wpis przestrzeni roboczej wymienia, co pominięto i co nie jest zmapowane; asystent dostaje te same informacje, więc sprawdza źródło, zamiast zgadywać.

## Biblioteka i pokoje

Twoja Biblioteka też jest mapą: wpisy pogrupowane według rodzaju i podzielone na sekcje, połączone z pokojem, z którego pochodzą, asystentem, który je stworzył, i nazwami, które wspominają — więc wpisy na ten sam temat i kod, o którym mówią, są połączone. Gdy wpis się zmienia, mapowany jest ponownie tylko ten wpis. Mapa pokoju to jego prośby, odpowiedzi na nie, powstałe dokumenty i to, o czym wspominają. Nowe wiadomości są dodawane w miarę trwania pokoju. Prywatne rozmowy na boku z asystentem nigdy nie trafiają na mapę.

## Przeglądanie przestrzeni roboczej

Otwórz przestrzeń roboczą w Bibliotece: **Pliki** pokazuje jej foldery jako drzewo. Stuknij
plik, aby zobaczyć jego **strukturę** — funkcje, klasy i metody z zakresami
wierszy, z mapy projektu — i jego ponumerowaną zawartość.

**Ukryte** (oko obok **Plików**) pokazuje też ukryte foldery — `.vexyline`, z
kartami projektu asystenta w `.vexyline/cards/`, oraz `.git`. Stuknij ponownie, aby je ukryć.

Asystenci pracują z kodem tak samo: `code_context` daje im źródło jednej funkcji,
to, czego używa (śledzone między plikami), i kto ją wywołuje, więc edycja
wychodzi od kodu, którego dotyczy, a nie od całych plików. Po edycji dostają
informację, którzy wywołujący mogą wymagać zmiany.

## Jak asystenci pracują nad projektem

Asystent zmieniający projekt przechodzi jedną pętlę: **bada** (mapę,
kod wokół tego, co zmieni, kształt danych), **planuje** kroki,
z których każdy wymienia potrzebne pliki i notatki oraz sposób sprawdzenia,
zmienia trochę, **sprawdza** i mówi ci, co jest **zweryfikowane**, a co
**nieprzetestowane**. Każda wprowadzona zmiana jest zapisywana (i można ją cofnąć), a
mapa od razu podąża za każdą zmianą.

Prowadzi własne krótkie **karty projektu** — architekturę,
konwencje, gdzie są dane, jak testować — jako pliki w projekcie
(`.vexyline/cards/`), aby późniejsza rozmowa zaczynała od nich, zamiast
czytać wszystko od nowa. Możesz je otwierać i edytować jak każdy plik.

Dane, które rosną (słowa, poziomy, pytania), są trzymane we własnym pliku jako
lista elementów o tym samym kształcie; asystent widzi ten kształt i dodaje nowe
elementy tam, gdzie należą, zamiast przepisywać plik.
