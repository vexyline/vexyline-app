# Modele na tym urządzeniu

Modele na urządzeniu działają na twoim telefonie, pracują offline i nic nie kosztują za wiadomość. Są mniejsze niż modele w chmurze, więc odpowiedzi są prostsze.

## Znajdź i zmień modele

1. Otwórz **Ustawienia** → **Modele na tym urządzeniu**.
2. Wybierz rodzaj: **Modele asystenta** (odpowiedzi, przepisywanie, intencje, tłumaczenie na urządzeniu), **Rozpoznawanie mowy** lub **Głosy**. Każdy wiersz pokazuje używany model i ile jest ich na telefonie.
3. Na stronie rodzaju wpisz coś w **Szukaj modeli**, aby jakiś znaleźć. Przy głosach etykiety języków filtrują według języka.
4. Stuknij model, aby go pobrać. Stuknij **Zmień** przy pobranym modelu, aby go używać.

Zmiana wczytuje ponownie tylko ten rodzaj modelu: zmiana głosu nie wczytuje ponownie modelu asystenta i zostajesz na stronie. Aplikacja pyta najpierw tylko wtedy, gdy bieżący model asystenta pisze właśnie odpowiedź, bo zmiana ją zatrzymuje.

Modelu **w użyciu** nie można usunąć; najpierw przełącz na inny, potem **Usuń**. Model, który telefon wczytał, pozostaje oznaczony jako pobrany, nawet po zmianie na inny.

Pobierane pliki mogą mieć kilkaset megabajtów. Używaj Wi-Fi.

## Wymaga wersji deweloperskiej

Modele na urządzeniu wymagają pełnej wersji aplikacji. W Expo Go (podglądzie deweloperskim) pokazują **Wymaga wersji deweloperskiej**; używaj tam dostawcy chmurowego.

## Kiedy odpowiada urządzenie

Asystenci odpowiadają na urządzeniu, gdy **Odpowiada przez** zawiera **Na tym urządzeniu**, gdy nic innego nie wybrano i dla **Odpowiedzi asystentów** nie ustawiono dostawcy, albo gdy wybrany dostawca chmurowy zawiedzie, a model na urządzeniu jest następny w kolejce.

Wersja webowa nie ma modeli na urządzeniu: przeglądarka nie może ich uruchomić.


## Wyszukiwanie semantyczne na tym telefonie

Ustawienia → **Modele** → **Wyszukiwanie semantyczne** pozwala asystentom znajdować fragmenty w twojej Bibliotece i dokumentach po ich *znaczeniu*, a nie tylko po pasujących słowach. Wybierz model (MiniLM jest mały i szybki; MPNet dokładniejszy i większy); pobiera się raz, działa na twoim telefonie, a twoje dokumenty są indeksowane w tle, gdy tylko będzie gotowy. Do tego czasu wyszukiwanie działa po słowach jak dotąd. Te modele najlepiej sprawdzają się dla angielskiego.

## Dowolny model GGUF (llama.cpp)

Ustawienia → **Modele na tym urządzeniu** → **Modele GGUF** (w aplikacji na komputer **Modele na tym urządzeniu** otwiera
je bezpośrednio) uruchamia dowolny model GGUF przez llama.cpp — Qwen, Gemma, Llama, Phi, Mistral, małe
modele DeepSeek-R1 i tysiące innych z Hugging Face:

**Zacznij tutaj** to najszybsza droga: jedno dotknięcie wybiera rozmiar Qwen3, z którym to urządzenie dobrze sobie radzi (od 0.6B do 8B, według pamięci — otwarty model, Apache-2.0, który używa narzędzi i mówi w wielu językach), pobiera pasujący plik i od razu go używa. Albo wybierz dowolny inny:

1. Przeszukaj **Hugging Face** (najczęściej pobierane najpierw) i otwórz repozytorium: każdy plik pokazuje swoją
   kwantyzację (Q4_K_M, Q8_0…), rozmiar i to, czy **mieści się** w pamięci tego urządzenia; **Najlepszy tutaj**
   oznacza ten do wzięcia. Widać licencję repozytorium — niektóre modele są tylko do użytku niekomercyjnego.
2. Stuknij plik, aby go pobrać. Duże pliki trwają dłużej; przerwane pobieranie jest wznawiane. W aplikacji
   na komputer każdy plik jest sprawdzany z SHA-256 podanym dla niego przez Hugging Face.
3. Stuknij model w **Na tym urządzeniu**: jest **W użyciu** — połączenie „Na tym urządzeniu” odpowiada
   nim wszędzie tam, gdzie używany jest własny model urządzenia (zapas, szyfrowane pokoje, asystenci ustawieni na
   model urządzenia). Wczytuje się przy pierwszej wiadomości i zostaje wczytany; stuknij go ponownie, aby przestać go używać.

**Dodaj plik .gguf** używa pliku, który już masz (aplikacja na komputer używa go tam, gdzie leży; telefon go kopiuje).
Modele wymagające konta Hugging Face i akceptacji warunków o tym mówią: pobierz je na Hugging Face i
dodaj plik.

Na telefonie llama.cpp używa GPU, gdzie może (iPhone; GPU Adreno na Androidzie), w przeciwnym razie CPU. Telefon
z 8 GB pamięci dobrze uruchamia modele do około 3–4 GB; wiersz rozmiaru mówi, co pasuje do twojego.

**Domyślnie GPU.** W aplikacji na komputer llama.cpp umieszcza na karcie graficznej tyle modelu, ile
zmieści jej pamięć — Vulkan na Windowsie i Linuksie (NVIDIA, AMD, Intel), Metal na Macach — a resztę na
CPU. Strona GGUF pokazuje **Działa na**: GPU, które widzi, a po wczytaniu modelu **Na GPU** z
kartą i liczbą warstw na niej. Jeśli GPU nie może wystartować (stary lub uszkodzony sterownik), zamiast niego
odpowiada CPU, a strona mówi dlaczego. **Karta graficzna (GPU)** → **Wył. — tylko CPU** nigdy jej nie używa.
Na Linuksie GPU potrzebuje swojego sterownika Vulkan (od Mesy lub NVIDII).


**Sam llama.cpp** jest dołączony do aplikacji desktopowej. Jeśli go brakuje — na przykład we własnej kompilacji — aplikacja przy pierwszym uruchomieniu modelu pobiera oficjalną wersję llama.cpp dla tego komputera (Vulkan w Windows i Linuksie, Metal na Apple silicon) z jego wydań na GitHubie, albo przyciskiem **Pobierz llama.cpp dla tego komputera** na stronie GGUF, która pokazuje pobieranie. Maki z procesorem Intel: `brew install llama.cpp`, a aplikacja użyje tej wersji.

**Tylko modele czatu.** Wyszukiwarka GGUF w Hugging Face pokazuje też modele mowy (Whisper, Qwen3-ASR…), obrazów i embeddingów; serwer llama.cpp nie potrafi nimi odpowiadać. Aplikacja je oznacza (**Model mowy — nie do czatu**) i pyta przed pobraniem; aplikacja na komputer czyta też typ z samego pliku, więc już pobrany taki model nigdy nie zostanie uruchomiony jako model czatu — znów odpowiada model używany wcześniej. Do głosu aplikacja ma własne rozpoznawanie mowy.