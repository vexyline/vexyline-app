# Asystenci

Asystent to kontakt z własną osobowością, pamięcią i wiedzą. Możesz mieć ich tylu, ilu chcesz.

## Utwórz asystenta

1. Otwórz kartę **Pokoje**.
2. Stuknij **+** w rzędzie zdjęć i wybierz **Nowy asystent**.
3. Najpierw wybierz **Odpowiada przez**: dostawcę, który zaprojektuje asystenta, a potem będzie za niego odpowiadać.
4. Opisz, co asystent ma robić, i stuknij **Utwórz**.
5. Przeczytaj projekt. Każde pole można edytować: nazwę, jednozdaniowy opis, zdjęcie, rodzaj, **Osobowość**, **Pomaga w**, **Jak odpowiada** (ton, długość, język), **Zasady tej roli**, **Pamięta o tobie**, **Ile pamięta**, **Pierwszą wiadomość** i **Sugerowane początki**.
6. Stuknij **Zapisz**.

Projektowanie odbywa się w tle. Możesz opuścić ekran: pojawia się na pasku zadań **Biblioteki**, a stuknięcie go po zakończeniu ponownie otwiera projekt.

## Do przejrzenia

Po zaprojektowaniu karta **Do przejrzenia** wymienia wszystko, czego brakuje lub co warto sprawdzić, na przykład brak osobowości, brak tego, w czym pomaga, albo korepetytora, który nie prowadzi notatek. Na każdej dotkniętej sekcji pojawia się znacznik. Lista aktualizuje się w miarę wypełniania pól.

Jeśli żaden model nie mógł zaprojektować asystenta, zostaje on skonfigurowany na podstawie słów kluczowych z twojego opisu, a ekran mówi dlaczego, na przykład „Klucz API został odrzucony”. Sprawdź każde pole przed zapisaniem.

Jeśli na tym telefonie nie ma modelu, a asystenta zaprojektował dostawca, **Odpowiada przez** zostaje ustawione na tego dostawcę, aby twoja pierwsza wiadomość zadziałała.

## Zobacz lub edytuj asystenta

Stuknij zdjęcie asystenta w rzędzie na górze **Pokojów**. Potem stuknij jego nazwę na górze ekranu, aby otworzyć profil: okrągłe przyciski to **Notatki** i **Wiadomość**, a **⋯** pokazuje jego działania w tym samym arkuszu (**‹** wraca): nowy pokój, notatki, **Ustawienia**, duplikuj, usuń. **Ustawienia** otwierają jego edytor, z kartami przewijanymi w bok: **Profil**, **Zachowanie**, **Pamięć**, **Model**, **Uprawnienia**. Aby zmienić coś zwykłymi słowami, użyj **Zmień coś**, opisz zmianę i stuknij **Zastosuj zmianę**.

Wbudowanych asystentów, jak Vexy, nie można edytować. Ich arkusz informacji oferuje **Zmień dostawcę i notatki** (wybierz, kto za nich odpowiada, i zarządzaj ich notatkami) oraz **Duplikuj i dostosuj** (utwórz własną edytowalną kopię).

## Ile pamięta

**Ile pamięta** decyduje, jaką część pokoju asystent widzi w każdej turze:

- **Bez pamięci** — każda wiadomość zaczyna się od zera.
- **Ten pokój** — pamięta wątek; starsze części są podsumowywane, a nie porzucane.
- **Między pokojami** — sprawdza też swoje wpisy w Bibliotece i dokumenty dołączone do pokoju.

## Notatki o tobie

Asystenci mogą prowadzić krótkie notatki o tobie, na przykład o twoim poziomie lub celach. Zobacz stronę o notatkach.

## Wybierz modele asystenta: Odpowiada przez

Aby użyć innego modelu dla jednego asystenta, ustaw go w jego **Odpowiada przez**. To lista modeli próbowanych po kolei. Odpowiada pierwszy; jeśli zawiedzie, odpowiada drugi i tak dalej. Dodaj ich tyle, ile chcesz. Jest to w ustawieniach asystenta i na ekranie tworzenia przed stuknięciem **Utwórz**.

- Stuknij **Wybierz model** (lub **Dodaj model zapasowy**) i wybierz **Na tym urządzeniu** albo dodanego dostawcę.
- Stuknij kartę modelu, aby zmienić używany model: dla dostawcy **Wybierz inny model** wypisuje modele dostępne dla twojego klucza, możesz też wpisać identyfikator; na urządzeniu wybierz **Model w użyciu** albo konkretny pobrany model.
- Strzałka przesuwa model wyżej na liście; **×** go usuwa.
- Pusta lista oznacza **Jak aplikacja**: ustawienie **Odpowiedzi asystentów** w Ustawienia → Dostawcy.

### Wybieraj model według zadania

Przy dwóch lub więcej modelach na liście **Wybieraj model według zadania** (domyślnie włączone) oszczędza tokeny. Lekkie zadania zaczynają się na najlżejszym modelu: uruchomienie zapisanego przepływu pracy, proste polecenie, „tak”, „kontynuuj” albo „wyślij 10 kolejnych”. Pisanie dokumentu, edycja kodu i długie analizy zaczynają się na najsilniejszym. Pozostałe wiadomości zachowują twoją kolejność. Jeśli lekki model uzna zadanie za trudniejsze, niż wyglądało, przekazuje wiadomość silniejszemu, zanim cokolwiek zmieni.

Każdy model pokazuje swój rozmiar, **Lekki**, **Normalny** lub **Silny**, ustalony z jego nazwy. Stuknij rozmiar, aby ustawić go samodzielnie. **Informacje o wiadomości** pokazują, kiedy model wybrano do zadania i kiedy któryś przekazał pracę.

Gdy model zawiedzie, a odpowie inny, odpowiedź pokazuje ostrzeżenie z powodem.

### Własny routing

Pod modelami **Routing** ustala, kto wykonuje każde z jego pozostałych zadań: **Wyszukiwanie w sieci**, **Rozpoznawanie obrazów**, **Generowanie obrazów**, **Tłumaczenie** (w jego pokojach), **Tekst na mowę** (głos czytający jego odpowiedzi) oraz **Notatki i podsumowania** (jego praca w tle). Każdy wiersz mówi **Domyślne** — kolejność aplikacji z Ustawienia → Routing — albo pokazuje własną. Stuknij zadanie: **Użyj domyślnego** albo **Własna kolejność** — dodaj dostawców po kolei; nr 1 je wykonuje, a gdy zawiedzie lub jest niedostępny, próbowany jest nr 2, potem nr 3. Strzałki zmieniają kolejność, × usuwa. **Sprawdź kolejność** naprawdę próbuje każdy krok i pokazuje, czy odpowiada i jak szybko; krok, którego ostatnie sprawdzenie się nie udało, jest oznaczony ⚠ na liście.

## Czego asystent może używać: Uprawnienia

Karta **Uprawnienia** w edytorze mówi, co może robić i widzieć. Otwarta z serwera (jego ⋯ → Ustawienia) pokazuje foldery Biblioteki **tego serwera**, z **Domyślnie w nowych pokojach** i **Usuń z serwera**; otwarta z twojej własnej listy — twoje foldery:

- **Sieć** — może przeszukiwać Wikipedię oraz, jeśli skonfigurowano wyszukiwarkę, sieć. Zobacz stronę o wyszukiwaniu w sieci.
- **Dokumenty** — może zapisywać długie wyniki, jak raporty czy skrypty, w Bibliotece.
- **Polecenia** — może uruchamiać polecenia na twoich maszynach (i jak często najpierw pyta).
- **Serwery MCP, których może używać** — narzędzia z innych usług.
- **Foldery Biblioteki, które może czytać** — poza tym, co sam stworzył i co pochodzi z jego rozmów, wszystko w wybranych folderach (i folderach w nich).

Sieć i Dokumenty wymagają modelu obsługującego narzędzia, takiego jak Anthropic, OpenAI, Gemini czy Groq.

## Pliki od asystenta

Poproś o plik — „wyślij mi skrypty jako zip”, „zrób z tego dokument Word”, „wyeksportuj tabelę do CSV” — a asystent go utworzy i podlinkuje w odpowiedzi. Plik otwiera się w przeglądarce plików (zip pokazuje swoją zawartość, plik Word swój tekst) z przyciskami **Pobierz** i **Udostępnij**.

Pliki są przechowywane we własnej przestrzeni roboczej asystenta, **<nazwa> — pliki**, która pojawia się w Bibliotece, gdy po raz pierwszy jakiś utworzy. Podlinkowany plik nie jest sam w sobie wpisem Biblioteki, więc Biblioteka nie zapełnia się każdym plikiem.

## Profile

W **Pokojach** stuknij zdjęcie asystenta w rzędzie na górze, a potem jego nazwę na górze ekranu. Profil pokazuje, ile masz z nim pokojów i wiadomości, ile notatek o tobie prowadzi, co stworzył w Bibliotece, jakimi modelami odpowiada i czego może używać. **Wiadomość** zaczyna nowy pokój, a **Notatki** otwierają jego notatki o tobie. Przycisk **⋯** na banerze ma pozostałe działania: edytuj, duplikuj, usuń.

Jeśli wybrany dostawca jest nieosiągalny, zamiast niego odpowiada model na urządzeniu, jeśli jest wczytany.


## Twoi asystenci na każdym urządzeniu

Asystenci, których tworzysz, podróżują z twoją Biblioteką: gdy dla hosta włączone jest **Synchronizuj moją Bibliotekę** (Ustawienia → Połączenia → host — wybrane **Wszystko** lub **Twoi asystenci**), każdy trafia tam ze swoimi instrukcjami, używanymi modelami i zdjęciem, i pojawia się na twoich innych urządzeniach — także na nowym urządzeniu zaraz po zalogowaniu. Klucz dostawcy nigdy nie podróżuje: każde urządzenie używa własnych kluczy, a model, którego drugie urządzenie nie ma, przechodzi na routing tamtego urządzenia. Asystent, który nigdy nie odpowiada na serwerze, podróżuje tak samo. Asystenci dodani z serwera lub z wyszukiwania pozostają asystentami tego serwera.

## Zdjęcie i profil

W ustawieniach asystenta stuknij jego zdjęcie, aby zmienić ikonę i kolor (ostatnie kółko wybiera dowolny kolor), dodać **obraz nagłówka** do jego profilu albo użyć zdjęcia przez **Wybierz zdjęcie** (jest kopiowane do aplikacji, więc usunięcie go z galerii go nie usuwa). Zdjęcie pokoju to tylko ikona i kolor.

Profil asystenta ma dwie karty: **Profil** (kim jest, jak odpowiada, co o tobie wie) i **Wydajność** (ile odpowiedzi, ile zwykle trwa, ile dostawca potrzebuje, by zacząć odpowiadać, tokeny, modele i narzędzia, których używa najczęściej). **Wiadomość** i **Notatki** są obok jego zdjęcia.


## Umiejętności (wiedza)

**Ustawienia → Umiejętności** wymieniają wiedzę, którą asystenci czytają przed danym rodzajem pracy: **wbudowane** przewodniki (tylko do odczytu — **Zrób własną** kopiuje jeden do edycji; przy tym samym tytule wygrywa twoja) i **twoje umiejętności** (wpisy Biblioteki edytowane jak każdy dokument). Umiejętność może być **gałęzią** innej (wiersz `Parent: Building apps`): pokazuje się pod rodzicem i jest czytana tylko wtedy, gdy praca jej wymaga — *Dźwięk w aplikacji* i *Sieć w aplikacji* to gałęzie *Tworzenia aplikacji*. Ustawienia serwera mają własne **Umiejętności**, używane tylko w pokojach tego serwera.

## Umiejętności (zdolności)

Niektóre zdolności mają sens tylko dla niektórych asystentów, więc są **umiejętnościami**: wie o nich tylko asystent, który daną umiejętność ma. Gdy tworzysz asystenta, umiejętności pasujące do jego opisu są włączane za ciebie; zmieniaj je w każdej chwili w **Umiejętnościach** w jego ustawieniach.

- **Wymowa** — obce słowa w jego odpowiedziach są wyróżnione ♪. Stuknij jedno: mały panel pokazuje, jak się je wymawia, i je odtwarza. Panel zostaje otwarty (przeciągnij go gdziekolwiek, zamknij ×); stukaj inne słowa, a się zaktualizuje. Jeśli twój telefon nie ma głosu dla danego języka (np. chińskiego), panel używa twojego dostawcy mowy, jeśli go masz, albo oferuje **Zainstaluj głos dla tego języka**, co otwiera ustawienia głosu telefonu. Głos pobierany przez telefon przy pierwszym użyciu może chwilę potrwać. Polecane dla nauczycieli języków i korepetytorów.
- **Widzenie** — asystent zawsze może obejrzeć zdjęcie narzędziem: takie, które wysłałeś (także wcześniej w rozmowie), lub takie z Biblioteki — nigdy „nie widzę go”. To, co zobaczył, jest przechowywane przy zdjęciu.
- **Tworzenie obrazów** — z przypisanym modelem obrazów (Ustawienia → Routing → **Generowanie obrazów**) może stworzyć obraz; jest zapisywany w Bibliotece i dołączany do jego odpowiedzi. Może zacząć od **obrazów odniesienia** — zdjęcia, które właśnie wysłałeś, lub kilku z Biblioteki (do 8 z modelami obrazów GPT): „niech to zdjęcie wygląda jak w nocy”, „wstaw osobę z pierwszego zdjęcia do drugiego”.
- **Przypomnienia** — może zaplanować powiadomienie na twoim telefonie o uzgodnionej porze. Polecane dla trenerów, planistów i rutyn. (Wymaga wersji aplikacji z powiadomieniami). Do czegoś, co ma sprawdzać sam raz po raz, użyj **celu** (Menu pokoju → Cele).

## Publikowanie w innych pokojach

Asystent, który jest w kilku pokojach, może opublikować coś w innym, gdy o to poprosisz —
„wyślij to podsumowanie do pokoju Zespół”, ze zdjęciami, dokumentami lub linkami.
Domyślnie pokazuje ci tutaj **szkic** (dokąd trafi, treść,
załączniki) i publikuje dopiero, gdy stukniesz Zatwierdź. W ustawieniach asystenta
**Publikowanie w innych pokojach, w których jest** może być **Nigdy**, **Szkic do zatwierdzenia** (domyślnie)
lub **Wyślij, gdy powiem teraz** — wtedy „wyślij to teraz” pomija
szkic. Opublikowana wiadomość mówi, z którego pokoju pochodzi, a informacje każdego pokoju
wymieniają każdy wpis, który asystenci zrobili do niego lub z niego, wraz z tym, kto zdecydował.

## Maszyny i wyszukiwarki, których może używać

W **Uprawnieniach** asystenta: przy włączonych **Poleceniach** **Maszyny, których może używać**
ograniczają, na których twoich maszynach może uruchamiać polecenia (żadna wybrana: wszystkie). Przy
włączonej **Sieci** i więcej niż jednej skonfigurowanej wyszukiwarce **Wyszukiwarki, których może używać**
wybierają je po kolei — nr 1 jest preferowana, następna odpowiada, gdy ta zawiedzie lub nie
odpowie. Możesz też wskazać jedną w wiadomości („szukaj przez NL01”).

## Pisanie w trakcie jego pracy

Wyślij wiadomość, gdy asystent jeszcze pracuje: przeczyta ją w następnym
kroku, a reszta jego odpowiedzi będzie kontynuowana w **nowym dymku pod twoją wiadomością**
— to, co zrobił wcześniej, zostaje powyżej.
