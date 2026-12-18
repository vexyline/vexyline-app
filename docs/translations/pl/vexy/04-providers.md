# Dostawcy chmurowi i klucze API

Dostawca to usługa w chmurze lub twój własny serwer, który może odpowiadać za asystentów. Dostawcy są opcjonalni. Przynosisz własny klucz API; Vexyline nie sprzedaje dostępu do modeli.

Obsługiwane usługi: **OpenAI**, **Anthropic**, **Groq**, **Google Gemini** oraz **Własny / samodzielnie hostowany** dla wszystkiego, co mówi API czatu OpenAI, np. Ollama, vLLM czy LM Studio.

## Dodaj dostawcę

1. Otwórz **Ustawienia** → **Dostawcy**.
2. Stuknij **Dodaj dostawcę**.
3. W polu **Usługa** wybierz usługę, na przykład **Anthropic**.
4. Wklej swój **klucz API**. Klucz dostaniesz na stronie dostawcy (dla Anthropic: Console; dla OpenAI: strona kluczy API na stronie platformy).
5. Stuknij **Pobierz modele**, aby wczytać modele dostępne dla twojego klucza, i stuknij jeden, aby uzupełnić **Identyfikator modelu**. Możesz też wpisać identyfikator ręcznie.
6. Stuknij **Wyślij wiadomość testową**. Zielony znacznik oznacza, że klucz, adres i model działają.
7. Stuknij **Zapisz**.

Dla **Własny / samodzielnie hostowany** uzupełnij też **Bazowy URL**, na przykład `http://192.168.1.20:11434/v1` dla Ollamy na twoim komputerze. Telefon musi móc dotrzeć do tego adresu.

## Modele Vexyline Cloud

Jesteś zalogowany do **Vexyline Cloud**? Aplikacja sama dodaje dostawcę o nazwie **Vexyline Cloud** (oraz **wyszukiwanie Vexyline Cloud** do wyszukiwania w sieci). Jeśli go usunąłeś, dodaj go ponownie: **Ustawienia → Dostawcy → Dodaj dostawcę AI** — **Vexyline Cloud** to pierwsza usługa, bez niczego do wpisywania (bez adresu, modelu czy klucza): stuknij **Używaj Vexyline Cloud**. Jeszcze się nie zalogowałeś? W tym samym miejscu jest **Zaloguj się do Vexyline Cloud**.

Nie potrzebuje twojego własnego klucza: aplikacja pobiera z Cloud osobisty klucz do modeli i trzyma go na tym urządzeniu. Staje się modelem odpowiedzi tylko wtedy, gdy wcześniej żadnego nie wybrałeś. To, jakie modele oferuje, zależy od planu:

- **Free**: **Claude Haiku** 100 razy dziennie, potem darmowe modele, bez dziennego limitu.
- **Plus**: szybkie i bystre modele, rozpoznawanie i tworzenie obrazów, z 2000 **kredytów Cloud** miesięcznie.
- **Pro**: najsilniejsze modele, z 8000 kredytów miesięcznie.

Użycie jest liczone według tego, ile **kosztuje** każda odpowiedź — słowa wchodzące i wychodzące razy cena modelu — a nie według liczby wysłanych wiadomości: krótkie pytanie do szybkiego modelu zużywa ułamek kredytu; długi dokument dla najsilniejszego modelu zużywa więcej. Plany (Ustawienia → twoje konto → Plany) pokazują, ile kredytów zostało w tym miesiącu. Możesz **dokupić kredyty**: nigdy nie wygasają, są używane po wyczerpaniu miesięcznych i otwierają też modele, których twój plan nie obejmuje. Model **auto** wybiera najlepszy z twojego planu. Zapytania idą z Cloud do zewnętrznego dostawcy modeli, który nigdy nie wie, kim jesteś.

**Wybierz model**: Dostawcy → **Vexyline Cloud** → **Model** wymienia modele twojego planu z ceną w kredytach (**Wybrany dla ciebie** pozwala Cloud wybierać za każdym razem); **Obrazy** wybiera model, który tworzy obrazy. Modele do treści dla dorosłych pojawiają się tylko, gdy **Pokazuj treści dla dorosłych** jest ustawione na 18+. Tłumaczenie i wykrywanie intencji używają **darmowego** modelu Cloud, gdy nic innego tego nie robi, więc nie kosztują kredytów, a zamiana mowy na tekst może korzystać z Whispera w Cloud (Ustawienia → Routing → **Rozpoznawanie mowy**). Korzystałeś najpierw z aplikacji bez konta? Zalogowanie zamienia darmowy klucz na klucz twojego konta, więc pojawiają się modele twojego planu.

**Więcej niż jeden model Cloud**: w panelu Vexyline Cloud **Dodaj kolejny model Cloud** tworzy kolejnego dostawcę odpowiadającego własnym modelem Cloud — na przykład silnym do czatu i tanim do tłumaczenia albo zapasowym — a Routing może dać każdemu zadaniu własny. Wszystkie korzystają z twojego jednego konta Cloud. Modele tworzące treści dla dorosłych odrzucają, zanim cokolwiek zostanie wysłane lub naliczone, każdą prośbę o treści seksualne z udziałem nieletnich.

**Bez konta** („Wypróbuj bez konta”), gdy jesteś online, aplikacja sama używa modeli i **wyszukiwania w sieci** Vexyline Cloud, więc Vexy odpowiada od pierwszej wiadomości: **Claude Haiku** 20 razy dziennie, potem **darmowy model**, łącznie kilkadziesiąt pytań dziennie. Darmowe konto daje Haiku więcej razy dziennie. Twoje pytania trafiają do Vexyline Cloud i jej usługi modeli, aby na nie odpowiedzieć; nic innego nie opuszcza urządzenia i nic nie jest przechowywane pod twoim nazwiskiem (aplikacja wysyła tylko losowy identyfikator tej instalacji). Aby to zatrzymać: Dostawcy → **Vexyline Cloud (darmowa)** → **Przestań jej używać na tym urządzeniu**; aplikacja sama jej z powrotem nie doda. Darmowe konto daje więcej.

## Użyj dostawcy do odpowiedzi asystentów

Dodanie dostawcy samo niczego nie przełącza. Wybierz, gdzie ma być używany:

- **Dla każdego asystenta:** Ustawienia → Dostawcy → **Routing** → **Odpowiedzi asystentów** → wybierz dostawcę.
- **Dla jednego asystenta:** otwórz informacje o asystencie, stuknij **Edytuj** (lub **Zmień dostawcę i notatki** dla Vexy) i wybierz dostawcę w **Odpowiada przez**.

Własny wybór **Odpowiada przez** asystenta ma pierwszeństwo przed ogólnym ustawieniem **Odpowiedzi asystentów**.

## Wyszukiwarki internetowe

**Dodaj dostawcę** wymienia też wyszukiwarki: **Brave Search**, **Tavily** i **SearXNG**. Dodaj jedną z jej kluczem (SearXNG wymaga zamiast tego adresu twojej instancji), a potem wybierz ją w **Routing** → **Wyszukiwanie w sieci**. Bez wyszukiwarki asystenci przeszukują Wikipedię.

## Inne zadania

**Routing** ma też wiersze dla **Tłumaczenia**, **Notatek i podsumowań** (drobna praca w tle, jak streszczanie starych części pokoju) i **Embeddingów (wyszukiwanie)**. Każde zadanie to kolejność: dodaj drugiego i trzeciego dostawcę jako zapasowych — następny jest próbowany, gdy poprzedni zawiedzie. Zadania bez wyboru działają na urządzeniu; każdy asystent może też mieć własną kolejność (jego ustawienia → Model → Routing).

**Embeddingi (wyszukiwanie)** sprawiają, że wyszukiwanie wiedzy rozumie znaczenie, a nie tylko słowa. Potrzebny jest dostawca z ustawionym w szczegółach **Modelem embeddingów** (na przykład OpenAI z `text-embedding-3-small`). Anthropic nie oferuje embeddingów. Bez embeddera wyszukiwanie nadal działa po słowach kluczowych.

## Mowa

Dostawca z punktem końcowym mowy może czytać odpowiedzi na głos w wielu językach. Uzupełnij **Model mowy** i **Głosy** w jego szczegółach i ustaw na niego **Routing** → **Tekst na mowę**. Zobacz stronę o głosach i językach.

Gdy tekst jest w innym języku niż głos na urządzeniu, a pobrałeś głos dla tego języka, aplikacja sama się na niego przełącza.

## Rozpoznawanie mowy

Dostawca z punktem końcowym transkrypcji (OpenAI `whisper-1` lub `gpt-4o-mini-transcribe`, Groq, serwer Whisper w twojej sieci) może zamieniać twój głos na tekst. Uzupełnij **Model rozpoznawania mowy** w jego szczegółach i ustaw na niego **Routing** → **Mowa na tekst**. Tryb głosowy używa go wtedy na każdym urządzeniu (również ten z Vexyline Cloud): gdy mówisz, twoje słowa pojawiają się co kilka sekund (długie nagranie jest dzielone na pauzach), a gdy skończysz, transkrypcja dostawcy staje się twoją wiadomością. Dostawca sam wykrywa język. **Aa** przy wiadomości głosowej zamienia ją na tekst; globus pod tekstem go tłumaczy (stuknięcie: na twój język lub kolejne tłumaczenie; przytrzymanie: inny język), z widocznymi kodami języków; tłumaczenie jest przechowywane z nagraniem. Tam, gdzie urządzenie nie potrafi wykrywać języków (w przeglądarce), język ustala dostawca wybrany do tłumaczenia. **Przetłumacz…** w menu wiadomości głosowej (widoczne, gdy ma już tekst) robi to samo i pokazuje ten język w dymku. Aby nowe wiadomości głosowe same zamieniały się w tekst, włącz **Ustawienia → Pokoje → Transkrybuj wiadomości głosowe** (pokoje, które nigdy nie wybrały, podążają za tym) lub w pokoju **Ustawienia pokoju → Wiadomości głosowe → Transkrybuj automatycznie**; w ten sposób transkrybowane są tylko wiadomości z ostatniego dnia.

## Okno kontekstu

**Okno kontekstu** w szczegółach dostawcy to ilość tekstu, jaką model może przeczytać naraz, w tokenach. Zostaw puste, aby użyć zwykłego rozmiaru usługi. Ustaw je dla samodzielnie hostowanego modelu, aby długie pokoje były przycinane do odpowiedniej długości.

## Gdzie są przechowywane klucze

Klucze są przechowywane w pęku kluczy urządzenia. Stan aplikacji zapisuje tylko fakt, że klucz istnieje, nigdy sam klucz. Klucz jest wysyłany tylko do dostawcy, dla którego go wpisano. Usunięcie dostawcy usuwa jego klucz z urządzenia.

## Koszt

Zapytania do dostawcy chmurowego są rozliczane przez tego dostawcę na twoim koncie. **Informacje o wiadomości** przy każdej odpowiedzi pokazują, ile tokenów zużyła.

## Generowanie obrazów i mowa na tekst

Dostawca dodany z modelem obrazów (`gpt-image-2`, `dall-e-3`, model Flux lub
Stable Diffusion…) albo modelem transkrypcji (`gpt-4o-transcribe`,
`whisper-1`…) jako modelem — albo z uzupełnionym polem **Model obrazów** / **Model rozpoznawania mowy**
— może zostać wybrany w **Ustawienia → Routing**
do **Generowania obrazów** lub **Mowy na tekst**. Każda usługa mówiąca w
formacie OpenAI działa tak samo (lokalny serwer albo most przed
czymś takim jak ComfyUI). Dostawca skonfigurowany tylko z takim modelem nie jest
oferowany do czatu.
