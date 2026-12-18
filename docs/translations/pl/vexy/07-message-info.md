# Informacje o wiadomości: jak powstała odpowiedź

Każda odpowiedź asystenta przechowuje zapis tego, jak powstała. Przytrzymaj odpowiedź i stuknij **Informacje o wiadomości**.

## Co pokazują

- **Odpowiedział** — połączenie, które odpowiedziało: **Na tym urządzeniu** albo nazwa dodanego przez ciebie dostawcy.
- **Model** — dokładny identyfikator modelu.
- **Czas** — ile trwała odpowiedź.
- **Tokeny** — ile tekstu weszło i wyszło. Oznaczone jako **szacunkowe**, gdy silnik nie podaje dokładnych liczb (modele na urządzeniu).
- **Ile pamięta** — ustawienie pamięci użyte w tej turze.
- **Instrukcje** — pełne instrukcje, które dostał asystent, dokładnie tak, jak je wysłano.
- **Budżet kontekstu** — jak wykorzystano przestrzeń czytania modelu: instrukcje, pokój, wyszukane fragmenty, podsumowania.
- **Widziany pokój** — które wcześniejsze wiadomości uwzględniono, a które **podsumowano**.
- **Co sprawdził** — fragmenty z instrukcji, Biblioteki lub dołączonych dokumentów przekazane asystentowi.
- **Użyte notatki o tobie** — notatki, które uwzględniono.

## Przejdź do wiadomości

Gdy otwierasz **Informacje o wiadomości** poza pokojem, na przykład z ⓘ notatki, **Przejdź do wiadomości** zabiera cię do pokoju i wyróżnia tę odpowiedź.

## Tłumaczenie

Gdy wiadomość została przetłumaczona, Informacje o wiadomości mówią, co ją przetłumaczyło dla każdego języka: twój dostawca, ML Kit na tym telefonie, model na urządzeniu czy wbudowane rozmówki — i czy użyto ponownie wcześniejszego tłumaczenia.

## Oś czasu: gdzie poszedł czas

**Oś czasu** (stuknij, aby otworzyć) pokazuje pasek, na co poszedł czas odpowiedzi — ten telefon, myślenie dostawcy, pisanie i narzędzia pomiędzy:

- **Przygotowanie (ten telefon)** — zbieranie historii, notatek, faktów i wszystkiego, co wyszukano; w tym ile czekało na pracę w tle (np. mapowanie lub indeksowanie) i co to była za praca.
- **Dla każdego wywołania modelu**: czas do odpowiedzi, czas do pojawienia się pierwszych słów i jak długo odpowiedź spływała strumieniem, z liczbą kawałków.

Poniżej krótki werdykt mówi, co się wyróżniało, na przykład że dostawca długo startował albo że odpowiedź przyszła naraz, bo strumień został po drodze zbuforowany. Na telefonie twoje odpowiedzi mają pierwszeństwo przed pracą w tle.

## Jak do tego doszło

**Jak do tego doszło** wymienia każdy krok po kolei, także te przed rozpoczęciem odpowiedzi: wyszukiwanie na telefonie, podsumowywanie starszych wiadomości, oglądanie zdjęcia, każde wyszukiwanie lub przeczytany artykuł i pisanie odpowiedzi.

Pierwszy wiersz podsumowuje turę: ile kroków, ile osobnych wywołań modelu, tokeny wejściowe i wyjściowe ze wszystkich oraz łączny czas. Przy narzędziach map każdy krok pokazuje też ścieżkę: odwiedzone węzły i prześledzone relacje. Następnie każdy krok pokazuje, który model go wykonał, co mu wysłano (dla zdjęcia: tylko obraz i twoją prośbę, nie pokój), ile wróciło, ile to trwało i czy wynik pochodził z pamięci podręcznej.

## Ostrzeżenia przy odpowiedziach

Trójkąt ostrzegawczy obok nazwy asystenta oznacza, że odpowiedź zadziałała, ale z zastrzeżeniem zapisanym pod nią: odpowiedział inny model, bo pierwszy zawiódł, wyszukiwanie się nie powiodło albo model nie mógł szukać, gdy go o to prosiłeś. Czerwony znak oznacza, że odpowiedź się nie powiodła. Szczegóły są w **Informacjach o wiadomości**.

## Więcej niż jeden model

Gdy nad jedną odpowiedzią pracowało kilka modeli, **Modele w tej odpowiedzi** wymieniają je po kolei. Na przykład: model, który obejrzał zdjęcie, lekki model, który zaczął, a potem przekazał silniejszemu, model, który zawiódł, i ten, który napisał odpowiedź. **Wybrany do** pokazuje, kiedy model wybrano, bo zadanie było lekkie lub ciężkie.

## Gdy dostawca zawiódł

Jeśli wybrany dostawca zawiódł, a odpowiedziało inne połączenie, **Informacje o wiadomości** mówią, który dostawca zawiódł i dlaczego. Jeśli nic nie mogło odpowiedzieć, odpowiedź to mówi, a **Informacje o wiadomości** pokazują błąd.

## Długie pokoje

Aby każde zapytanie było małe, asystent widzi długie starsze wiadomości skrócone do początku, z notatką, jak przeczytać resztę. Gdy potrzebuje całości, czyta ją ponownie (możesz zobaczyć „Ponowne czytanie wcześniejszej wiadomości”). Długie strony i artykuły też są czytane w częściach, a już wykorzystane wyniki badań są skracane. Jeśli dostawca mówi, że zapytanie jest za duże, aplikacja skraca materiały i próbuje jeszcze raz.

## Usunięte źródła

Informacje o wiadomości wskazują na wiadomości, fragmenty i notatki; nie przechowują kopii. Jeśli któreś usuniesz, zapis pokaże je jako usunięte, zamiast trzymać prywatną kopię.

## Zatrzymane odpowiedzi

Zatrzymana przez ciebie odpowiedź zachowuje swój zapis: każdy wykonany krok, tokeny, oś czasu
i — jeśli jakiś krok trwał — który został przerwany. Zadanie asystenta
pamięta ten krok, więc po **Kontynuuj** sprawdza, co ten krok zrobił, zanim
go powtórzy.
