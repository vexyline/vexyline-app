# Wyszukiwanie w sieci i badania

Asystenci mogą szukać w sieci, czytać strony i odpowiadać ze źródłami.

## Kiedy asystent szuka

Asystent decyduje sam. Szuka, gdy pytanie wymaga aktualnych lub konkretnych faktów, których nie jest pewien: wiadomości, cen, dat, osób, produktów, miejsc. Nie szuka przy luźnej rozmowie ani przy rzeczach, które dobrze zna.

Przy większym pytaniu bada etapami: szuka, czyta najbardziej przydatne strony i szuka ponownie lepszymi słowami, aż ma dość materiału. W trakcie pracy odpowiedź pokazuje, co robi, na przykład „Wyszukiwanie: …” lub „Czytanie example.com”.

## Źródła

Odpowiedzi cytują źródła numerami, jak [1] czy [2], i kończą się listą źródeł. Aby zobaczyć każdą stronę, z której korzystał asystent, przytrzymaj odpowiedź i stuknij **Informacje o wiadomości** → **Źródła internetowe**. Stuknij źródło, aby je otworzyć.

## Wikipedia czy cała sieć

**Wikipedia** jest zawsze dostępna, bez konfiguracji i bez klucza. Asystent używa jej do tematów encyklopedycznych, takich jak miejsca, historia, nauka i ludzie, oraz zawsze, gdy prosisz go o przeszukanie Wikipedii. Potrafi przeczytać cały artykuł, także w innych wersjach językowych („szukaj w hiszpańskiej Wikipedii …”).

**Wyszukiwanie w sieci** obejmuje cały internet: wiadomości, ceny, produkty i wszystko, co aktualne. Wymaga wyszukiwarki: Ustawienia → **Dostawcy** → **Dodaj dostawcę** → **Brave Search**, **Tavily** lub **SearXNG**. Następnie ustaw na nią **Routing** → **Wyszukiwanie w sieci**. Jesteś zalogowany do **Vexyline Cloud**? Wtedy wyszukiwanie w sieci już jest: aplikacja sama dodaje **wyszukiwanie Vexyline Cloud** (Ustawienia → Dostawcy) i używa go, chyba że wybrałeś inną wyszukiwarkę. Klucz nie jest potrzebny, a wyszukiwania liczą się do twojego planu (dwa razy więcej niż jego dzienne zapytania). Także bez konta: z „Wypróbuj bez konta” i połączeniem aplikacja dodaje je sama. Bez wyszukiwarki asystent mówi, że wyszukiwanie w sieci nie jest skonfigurowane, zamiast udawać. Jeśli wyszukiwarka zawiedzie, odpowiedź pokazuje ostrzeżenie.

## Wyłącz badania dla asystenta

Otwórz ustawienia asystenta i wyłącz etykietę **Sieć** w sekcji **Odpowiada przez**.

## Czego wymagają badania

Model asystenta musi obsługiwać narzędzia: Anthropic, OpenAI, Gemini i Groq je obsługują. Modele na urządzeniu nie szukają. Gdy prosisz asystenta o wyszukanie, a jego model tego nie potrafi, odpowiedź pokazuje ostrzeżenie. Niektóre samodzielnie hostowane modele też nie obsługują narzędzi; asystent odpowiada wtedy bez szukania.

## SearXNG

Gdy dodajesz **SearXNG**, edytor podsuwa kilka publicznych instancji do wypróbowania. Stuknij **Uruchom testowe wyszukiwanie**, aby sprawdzić, czy któraś działa. Większość publicznych instancji wyłącza wyjście JSON, więc aplikacja czyta zamiast tego ich zwykłą stronę wyników; niektóre całkowicie blokują aplikacje (odpowiadają 403), a wtedy test o tym mówi. Niezawodna jest twoja własna instancja; publiczna lista jest na searx.space.

## DuckDuckGo i Bing bez klucza

**DuckDuckGo** i **Bing** można dodać jako wyszukiwarki bez klucza: aplikacja czyta ich zwykłe strony wyników. DuckDuckGo zwykle daje w ten sposób najtrafniejsze wyniki. Krótkie zapytanie (jedno lub dwa słowa, np. nazwisko) jest wyszukiwane dokładnie tak, jak je napisano, aby wyszukiwarka nie „poprawiła” go na coś innego, a wyniki wspominające to, o co pytasz, są pierwsze. Obie mogą zwalniać przy wielu wyszukiwaniach z rzędu; dodaj inną wyszukiwarkę jako zapasową. Strona wyników Google wymaga JavaScriptu, więc nie jest oferowana.

## Strony wymagające JavaScriptu

Aplikacja czyta strony bez uruchamiania JavaScriptu, więc strona, która buduje się w przeglądarce, zwraca prawie nic. Dla niektórych serwisów jest prosta wersja, która działa: **Reddit** (dowolny post lub lista), **Wikipedia** i pliki **GitHub** są czytane przez ich własne dane. W pozostałych przypadkach asystent dostaje informację, że strona wymaga JavaScriptu, i szuka treści w inny sposób, zamiast udawać, że ją przeczytał.

## Czytanie stron w aplikacji webowej i desktopowej

Przeglądarka może czytać inną witrynę tylko wtedy, gdy ta na to pozwala, a prawie żadna nie pozwala. Dlatego w aplikacji webowej i desktopowej strony są czytane przez **Vexyline Cloud** (po zalogowaniu lub w trybie „Wypróbuj bez konta”): Cloud pobiera stronę z publicznego adresu i ją przekazuje. Bez Cloud czytanie strony kończy się tam komunikatem z wyjaśnieniem; aplikacja na telefonie czyta strony bezpośrednio.

## Badania, które nie przepadają

Wszystko, co asystent przeczyta lub znajdzie podczas badań, jest od razu zapisywane w pokoju — strony, artykuły, wyszukiwania i zanotowane ustalenia. Jeśli odpowiedź zostanie zatrzymana, następna (z dowolnym asystentem) zaczyna od tego materiału: widzi listę i otwiera pełny tekst elementu tylko wtedy, gdy go potrzebuje, bez ponownego pobierania. Informacje o pokoju → **Zebrane tutaj** to pokazuje. Ustalenia trwają 30 dni, strony tydzień, wyszukiwania dzień; to, co jest używane ponownie, trwa dłużej.

## Badania w pokojach serwera

W pokojach serwera, gdzie asystenci odpowiadają na hoście, badania są przechowywane tak samo: czego szukała odpowiedź, jakie strony przeczytała, jakie ustalenia zanotowała i jakie wpisy Biblioteki otworzyła (te tylko przez odwołanie — ich tekst zostaje w Bibliotece), zapamiętuje następna odpowiedź, niezależnie od tego, który asystent odpowiada. **Informacje o pokoju → Zebrane tutaj** wymieniają je razem z tym, co zebrał ten telefon; **Wyczyść** usuwa jedno i drugie. Na hoście asystenci czytają tylko publiczne strony — nigdy adresów wewnątrz sieci samego hosta.

## Kroki badań w Zadaniach

Każde wyszukiwanie i przeczytana strona są przechowywane jako krok zadania odpowiedzi. Otwórz **Biblioteka** → **Wszystkie zadania** i stuknij odpowiedź, aby zobaczyć, czego szukała i co przeczytała.
