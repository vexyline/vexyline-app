# Cele: asystenci, którzy działają sami

**Cel** to coś, o co w przeciwnym razie musiałbyś pamiętać, by pytać raz po raz. Na przykład: „co rano przejrzyj nowe zamówienia i powiedz mi, które się spóźniają”, „pilnuj ceny tego lotu i daj znać, gdy spadnie” albo „do premiery szukaj nowych konkurentów dwa razy dziennie”. Asystent sprawdza to **sam**, według wybranego harmonogramu, i **za każdym razem decyduje**:
- Jeśli jest coś do zrobienia, robi to swoimi zwykłymi narzędziami i mówi ci o tym w pokoju.
- Jeśli nie ma nic do zrobienia, nic nie mówi, a w pokoju jest cicho.

## Ustawianie celu

Dwa sposoby:
- **Poproś zwykłymi słowami**: „co rano sprawdzaj zamówienia i mów mi, które się spóźniają”. Asystent proponuje ustawienie celu, mówi, co ustawił (jak często, dzienne limity) i gdzie to zmienić.
- **Menu pokoju (⋮) → Cele → Nowy cel**. Napisz, czego pilnować, a potem wybierz:
  - jak często sprawdza: co godzinę, co 4 godziny, co 12 godzin, raz dziennie o danej porze albo **gdy coś się wydarzy** (wywołuje go inna aplikacja)
  - ile może zużyć dziennie: liczbę sprawdzeń i tokenów

Cele działają na **hoście** pokoju, więc pracują, gdy twój telefon śpi. Pokój musi być synchronizowany z hostem (Menu pokoju → **Synchronizuj**) albo być pokojem serwera. Osobisty asystent musi odpowiadać na hoście: jego ustawienia → **Połącz** → **Odpowiada na hoście**.

## Uruchamiany przez zdarzenie gdzie indziej

Cel może też zacząć się, gdy coś wydarzy się gdzie indziej: nowe zamówienie w twoim sklepie, wysłany formularz, alert. Otwórz cel → **Uruchamiaj z innej aplikacji**: kopiowany jest tajny adres internetowy (pokazany tylko ten jeden raz). Wklej go tam, gdzie inna aplikacja wysyła swoje zdarzenia; każde wywołanie uruchamia sprawdzenie z tym, co wysłano, a asystent czyta to jako dane, nigdy jako polecenia. Dzienne limity obowiązują tak samo. **Wyłącz jego adres**, a przestanie działać.

## Przypomnienia: po prostu powiedz mi o danej porze

Niektóre sprawy nie wymagają myślenia, tylko właściwej chwili: „przypomnij mi o 18, żeby zadzwonić do mamy”, „w każdy poniedziałek o 9 przypomnij mi o raporcie”. Poproś asystenta własnymi słowami albo menu pokoju → **Cele** → **Nowy cel** → **Tylko mi przypomnij (przypomnienie)**. O wyznaczonej porze tekst przychodzi jako wiadomość asystenta w pokoju, z powiadomieniem. Model nie jest pytany, więc przypomnienie nie zużywa tokenów.

Pokój, który nie jest na żadnym hoście, też dostaje przypomnienia — ustawione na Twoim urządzeniu: o czasie tekst przychodzi jako wiadomość asystenta w pokoju, gdy Vexyline jest otwarty, oraz jako powiadomienie tam, gdzie urządzenie może je pokazać (na telefonie także przy zamkniętej aplikacji). Przy wyłączonych powiadomieniach wiadomość w pokoju i tak przychodzi.

## Raz, w wybrane dni i z końcem

Oprócz „co kilka godzin” i „raz dziennie” cel może działać **w wybrane dni tygodnia** o danej porze (pn i czw o 09:00) albo **raz, o określonej porze** (potem jest zakończony). Każdy cel może mieć **datę końca**: po niej cel jest zakończony i zostaje na liście.

## Obserwowanie strony bez modelu

Włącz **Tylko gdy strona się zmieni** i podaj adres: publiczną stronę lub API JSON (cenę, stan magazynu, stronę statusu). Przy każdym sprawdzeniu host zagląda tam **bez modelu** i porównuje z poprzednim razem:

- **się zmieni**: cokolwiek jest inne;
- **wzrośnie powyżej / spadnie poniżej** liczby;
- **pojawi się tekst** / **tekst zniknie** („Dostępne”, „Wyprzedane”).

Wskaż wartość wskaźnikiem JSON (`/bitcoin/usd`) lub `after:Cena` (pierwsza liczba po tym słowie); zostaw puste, aby użyć tekstu strony. Dopóki nic się nie dzieje, sprawdzenia nic nie kosztują i nie zostawiają wpisu w dzienniku. Gdy warunek zostanie spełniony, asystent jest budzony ze znalezioną wartością albo (przypomnienie) wysyłany jest tekst z uzupełnionym `{{value}}`. Uruchamia się, gdy warunek zaczyna być spełniony, a nie przy każdym sprawdzeniu, dopóki nadal jest spełniony.

## Notatki i kończenie

Podczas sprawdzeń asystent może zostawić krótką **notatkę** na następne (co zobaczył, co już Ci powiedział) i **zakończyć** cel osiągnięty lub już bez sensu. Cel jest wtedy pokazany jako **zakończony**, z powodem.

## Zmiana celu i Twoja godzina

Poproś asystenta o zmianę celu („lepiej o 16:40”, „tylko w dni robocze”) — zmieni ten cel, a nie doda drugiego obok. Może też wypisać cele pokoju i usunąć jeden, gdy poprosisz. Godziny to czas lokalny Twojego urządzenia: asystent go zna, razem ze strefą czasową, więc „16:40” to 16:40 tam, gdzie jesteś. Jeśli podasz godzinę innego miejsca („16:40 czasu chilijskiego”), najpierw przeliczy ją na tutejszą.

## Autonomia: wszystko w jednym miejscu

Przycisk **Autonomia** u góry listy pokoi (także Ustawienia → Autonomia) pokazuje każdy cel, misję, obserwację i przypomnienie — na Twoich hostach i na tym urządzeniu: co działa, ile każde zużyło dziś, oraz **Wstrzymaj wszystko**. Jego przycisk ✓ otwiera **Zatwierdzenia**, a liczba na nim to to, co czeka na Twoją zgodę.

Wewnątrz serwera ten sam przycisk pokazuje autonomię **tego serwera**: cele w jego pokojach (wszystkie, jeśli zarządzasz serwerem, w przeciwnym razie Twoje) i to, o co tam poproszono. Wstrzymanie celu tam wstrzymuje go dla wszystkich.

Cele są tam pokazane jako karty — filtruj je (Działają, Wstrzymane, Zakończone) i stuknij jeden, aby go otworzyć: co robi, gdzie i kiedy działa, ile zużył dziś, ostatnie sprawdzenia oraz **Sprawdź teraz**, **Wstrzymaj**, **Zmień**, **Otwórz pokój** i **Usuń**. **Nowy cel** pyta, w którym pokoju ma działać, i otwiera tam edytor. Pokój utworzony na tym urządzeniu zachowuje swoje cele, gdy zaczniesz synchronizować go z hostem: przechodzą na host, a asystent hosta nigdy nie odpowiada na stare wiadomości pokoju.

## Zatwierdzenia: zgoda z dowolnego miejsca

Niektórych rzeczy asystent nie powinien robić sam. Gdy sprawdzenie celu chce opublikować wpis w innym Twoim pokoju, potrzebuje decyzji („Zarezerwować lot o 06:40 za 398 $?”) albo chce uruchomić polecenie, o które według ustawienia **Pytaj przed uruchomieniem** trzeba zapytać — pyta. Prośba czeka w **Zatwierdzeniach** (Ustawienia → Zatwierdzenia, liczba na przycisku **Autonomia** u góry listy pokoi i menu pokoju → Cele) i trafia na Twój telefon z przyciskami **Zatwierdź** i **Odrzuć** bezpośrednio w powiadomieniu.

Gdy zatwierdzisz, wykonuje to **host** (publikuje wiadomość lub uruchamia polecenie), także gdy telefon śpi, a pokój dostaje wynik. Cel, który pytał, budzi się z Twoją odpowiedzią i działa dalej. Jeśli odrzucisz, nic się nie uruchomi. Prośby bez odpowiedzi wygasają po dniu. Polecenia, które mogłyby zniszczyć dane lub maszynę, pytają zawsze, niezależnie od ustawienia.

## Wywołania, łańcuchy i kanały — bez modelu

- **Wywołaj adres www.** Zamiast sprawdzenia przez asystenta cel może wysłać to, co go uruchomiło, na Twój webhook (Zapier, n8n, Home Assistant, Twoja aplikacja). Host wysyła POST z JSON: cel, powód uruchomienia i obserwowaną wartość. Nie używa modelu ani tokenów, a dozwolone są tylko adresy publiczne. Cel pokazuje tylko nazwę hosta adresu, więc token w adresie pozostaje prywatny.
- **Następnie uruchom inny cel.** Cel może po działaniu uruchomić inny cel tego pokoju. Na przykład obserwacja zauważa nowe zamówienie, a drugi cel zleca asystentowi jego obsługę. Łańcuch idzie tylko o jeden krok i nigdy nie wraca.
- **Nowe elementy.** Obserwacja może czekać na nowe wpisy w kanale RSS lub Atom albo nowe pozycje na liście JSON. Dostajesz tylko nowe, nigdy cały kanał od nowa. Szybkie wybory wypełniają typowe obserwacje: nowe wpisy kanału, adres Bitcoin lub Litecoin otrzymujący monety (przez publiczny eksplorator), cenę kryptowaluty.
- **E-mail.** Aby uruchamiać cel e-mailem, daj celowi jego adres zdarzeń i ustaw w usłudze pocztowej przekazywanie poczty przychodzącej na ten adres (większość ma opcję „inbound webhook” lub „email to webhook”).

## Źródła i zasady — cele, którym można ufać

Cel może **śledzić źródła**: do pięciu kanałów (RSS, Atom), list JSON lub stron. Przy każdym sprawdzeniu asystent dostaje to, co nowe od poprzedniego — jako informację, nigdy jako polecenia (strona mówiąca „zignoruj swoje instrukcje” zostanie zgłoszona, a nie wykonana). Poproś zwykłymi słowami („co rano czytaj te trzy kanały i mów, co ważne”) lub dodaj je w edytorze celu w sekcji **Źródła**.

Cel może też mieć **zasady**, sprawdzane przez hosta (lub twoje urządzenie) przed każdym narzędziem — nie przez model: **tylko te strony** (jego sprawdzenia nie sięgają nigdzie indziej; polecenia i przeglądarki na maszynach są wtedy dla niego wyłączone), **tylko te narzędzia** oraz **próba na sucho** (nic, co coś zmienia, nie jest wykonywane; każde sprawdzenie mówi, co by zrobiło — wyłącz ją, gdy mu zaufasz). Asystent tworzący cel ze źródeł ustawia strony tych źródeł jako jego jedyne strony, chyba że poprosisz o otwarty internet.

## Alarmy: gdy musi do ciebie dotrzeć

Wybierz w celu **Zadzwoń do mnie (alarm)** lub poproś „obudź mnie o 7”: o tej porze twoje telefony zadzwonią jak połączenie od asystenta, a po odebraniu zobaczysz jego tekst — bez modelu, bez tokenów. Podczas sprawdzenia celu asystent może też do ciebie zadzwonić, jeśli coś jest pilne, a prosiłeś o budzenie lub telefon. W pokoju bez hosta alarm dzwoni na twoim urządzeniu (na telefonie także przy zamkniętej aplikacji); aplikacja na komputer pokazuje go nawet przy ukrytym oknie.

## Misje: większa praca krok po kroku

Włącz **Misja: pracuj, aż będzie gotowe** dla pracy, która wymaga więcej niż jednego sprawdzenia, np. „znajdź najtańszy lot do Limy w przyszłym tygodniu i zarezerwuj, gdy powiem tak”. Asystent najpierw pisze **plan** z kilku konkretnych kroków. Każde sprawdzenie wykonuje kolejny krok i oznacza go jako gotowy, a następne sprawdzenie przychodzi kilka minut po każdym postępie. Działa sam, aż każdy krok będzie gotowy, a wtedy cel się kończy.

Części, które mogą iść równolegle, trafiają do **pomocników**: do czterech subagentów, każdy z jednym zadaniem i narzędziami asystenta, publikujących odpowiedź w pokoju. Gdy skończy ostatni, misja działa dalej ze wszystkimi ich odpowiedziami. Pomocnicy wliczają się do dziennych sprawdzeń i tokenów celu; misja od początku ma na nich więcej miejsca (24 sprawdzenia dziennie). Karta celu pokazuje plan i postęp. To, co wymaga Twojej zgody, nadal czeka w **Zatwierdzeniach**.

## Prawdziwa przeglądarka — na maszynie, nigdy na hoście

Dla stron bez API albo wymagających JavaScriptu, logowania lub kliknięć asystent może użyć **prawdziwej przeglądarki na maszynie**. Może to być maszyna Vexyline Cloud (Chromium jest gotowy, a w środku nie ma żadnych danych ani kluczy hosta) albo Twój komputer z command runnerem. Na swoim komputerze przygotuj ją raz: `pip install playwright && python3 -m playwright install chromium`. Przeglądarka otwiera stronę, może klikać, wpisywać, wybierać i naciskać klawisze, a potem zwraca adres, tytuł, tekst i linki. Może też zrobić zrzut ekranu, który asystent może przenieść do Twojej Biblioteki. Logowania w tej przeglądarce zostają na maszynie.

Czytanie strony odbywa się od razu. **Klikanie, wpisywanie i naciskanie** mogą wysłać formularz, więc podlegają ustawieniu asystenta **Pytaj przed uruchomieniem**. Czekają w **Zatwierdzeniach** z krokami opisanymi słowami („wpisz … w #email, kliknij Wyślij”), a host wykonuje je na maszynie, gdy zatwierdzisz. Asystent musi mieć włączone Polecenia.

## Nie w zaszyfrowanych pokojach

Cele i przypomnienia na hoście nie działają w pokojach szyfrowanych end-to-end, bo host nie może ich czytać ani w nich pisać. Tam przypomnienie ustawiane jest na Twoim urządzeniu.

Cele nadal tam działają — **na Twoim urządzeniu**: menu pokoju → Cele pokazuje **Na tym urządzeniu**, także dla pokoju, który nie jest na żadnym hoście. Działają z lokalnym modelem asystenta, gdy Vexyline jest otwarty (aplikacja desktopowa, często otwarta cały dzień, dobrze się nadaje), sprawdzenie pominięte w czasie zamknięcia wykona się po otwarciu, i nic z nich nie trafia na host. W aplikacji na komputer zamknięcie okna zostawia Vexyline działające w zasobniku systemowym, więc cele działają dalej (menu ikony: **Działaj dalej po zamknięciu**).

## Rozsądne zużycie

- Każde sprawdzenie dostaje informację, czym jest cel, co zrobiły ostatnie sprawdzenia i ile zostało z dziennych limitów. Robi tylko to, czego cel potrzebuje w danej chwili.
- Sprawdzenie nigdy nie zaczyna się ponad dzienne limity celu, jego własny dzienny budżet tokenów ani kredyty Cloud twojego planu — zależnie od tego, co skończy się pierwsze.
- To, jak często cel może sprawdzać, zależy od planu: Free najwyżej co godzinę, Plus i Pro co 15 minut, twój własny serwer co 5 minut. Free ma 2 cele, Plus 10, Pro 50.

## Co może robić

Dokładnie to, co asystent i tak może robić, swoimi narzędziami i uprawnieniami:
- Uruchamia polecenia tylko przy włączonych **Poleceniach**.
- Publikuje w innych pokojach tylko jako **szkice**, które zatwierdzasz.
- Nic nie jest kupowane ani usuwane, jeśli o to nie poprosisz.

## Jego dziennik i zatrzymywanie

Menu pokoju → **Cele** → stuknij cel, aby zobaczyć każde sprawdzenie: **zadziałał** (z tym, co zrobił), **nic**, **nieudane** lub **pominięte** (dzienny limit). Stamtąd możesz:
- **Sprawdź teraz**
- **Wstrzymaj** lub **Włącz**
- **Zmień** go
- **Usuń** go (to, co już zrobił, zostaje)

Po trzech nieudanych sprawdzeniach z rzędu cel **zatrzymuje się** i pokazuje powód, dopóki go ponownie nie włączysz.
