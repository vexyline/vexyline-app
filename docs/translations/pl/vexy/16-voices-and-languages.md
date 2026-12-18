# Głosy i języki

Gdy wiadomość jest czytana na głos, aplikacja sama ustala jej język, zdanie po zdaniu, i czyta każdą część głosem dla tego języka.

## Pauzy i formatowanie

Łamania wierszy i akapity są czytane jako pauzy: krótka między zdaniami, dłuższa na końcu wiersza, jeszcze dłuższa między akapitami. Scenariusz zapisany po jednym wierszu na mówcę jest więc czytany z pauzą między mówcami.

Symbole formatowania, linki i kod są pomijane przy czytaniu na głos. Aby tekst był czytany dokładnie tak, jak napisano, włącz **Czytaj tekst dokładnie tak, jak napisano** w Ustawienia → Modele na tym urządzeniu → Głosy.

## Jeden głos na urządzeniu, jeden język

Głos na urządzeniu mówi jednym językiem: angielski głos czyta po angielsku, hiszpański po hiszpańsku. Wybierz go w Ustawienia → **Modele na tym urządzeniu** → **Głosy** (filtruj według języka za pomocą etykiet). Głos korzysta z modelu mowy danego języka, około 329 MB, wspólnego dla wszystkich głosów tego języka.

## Tekst w kilku językach

Jeśli wiadomość miesza języki, na przykład hiszpańska opowieść z angielskim cytatem, każda część trafia do głosu, który nią mówi:

- do głosu na urządzeniu — dla jego własnego języka;
- do **dostawcy mowy** — dla pozostałych, jeśli go skonfigurowałeś (poniżej);
- w przeciwnym razie ta część jest pomijana, a pasek audio mówi, dla jakiego języka zabrakło głosu. Aplikacja nigdy nie czyta tekstu głosem innego języka.

Jeśli nic nie może przeczytać wiadomości, pasek to mówi i podpowiada, co zrobić.

## Dostawcy mowy

Dostawca mowy czyta wiele języków przez jedno połączenie. Działa każda usługa z punktem końcowym mowy zgodnym z OpenAI: OpenAI albo serwer mowy w twojej własnej sieci, np. Kokoro-FastAPI.

1. Ustawienia → **Dostawcy** → otwórz dostawcę lub **Dodaj dostawcę** (dla serwera w twojej sieci: **Własny / samodzielnie hostowany** z jego adresem).
2. Uzupełnij **Model mowy**, na przykład `gpt-4o-mini-tts` dla OpenAI lub `kokoro` dla serwera Kokoro.
3. Uzupełnij **Głosy**: jeden głos dla wszystkich języków (`alloy`) albo po jednym na język: `en=af_heart, es=ef_dora, *=af_heart`. `*` jest używany dla każdego innego języka.
4. Zapisz, a potem ustaw **Routing** → **Tekst na mowę** na tego dostawcę.

Przy liście dla poszczególnych języków dostawca czyta tylko wymienione języki (lub `*`).
