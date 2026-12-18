# Prywatność

Vexyline jest zbudowany tak, by pracę wykonywał telefon, a chmura była używana tylko wtedy, gdy ją wybierzesz.

## Co zostaje na urządzeniu

Pokoje, notatki o tobie, Biblioteka, indeks wyszukiwania i modele na urządzeniu są przechowywane na twoim telefonie.

## Co opuszcza urządzenie

Tekst jest wysyłany do dostawcy chmurowego tylko wtedy, gdy dodałeś tego dostawcę i przypisałeś go do zadania — dla całej aplikacji w **Routingu** albo dla jednego asystenta w **Odpowiada przez**. Zapytanie zawiera to, czego asystent potrzebuje w tej turze: jego instrukcje, odpowiednią część pokoju, wyszukane fragmenty i notatki. **Informacje o wiadomości** pokazują dokładnie, co wysłano.

## Szyfrowane pokoje (end-to-end)

Pokój może być **szyfrowany end-to-end** — czytelny tylko na urządzeniach jego członków, w Vexyline Cloud i na serwerze, który prowadzisz sam. Klucze zostają na twoich urządzeniach; 12 słów przenosi je na nowe. Wszystko na ten temat: [Szyfrowane pokoje](29-encryption.md).

## Klucze API

Klucze są przechowywane w pęku kluczy urządzenia, nigdy w danych aplikacji, i wysyłane tylko do dostawcy, do którego należą. Usunięcie dostawcy usuwa jego klucz.

## Usuwanie

Usunięcie notatki, wiadomości lub wpisu Biblioteki naprawdę je usuwa. Zapisy dawnych odpowiedzi wskazują na to, czego użyły, zamiast trzymać kopie, więc pokazują **usunięto** zamiast treści.

## Hasła i sekrety

Ustawienia → Bezpieczeństwo i prywatność → **Hasła i sekrety**: kod PIN aplikacji oraz
**Sekrety** — tokeny do usług, dla których aplikacja nie ma wbudowanego dostawcy
(na przykład `CIVITAI_API_KEY`, `RUNPOD_API_KEY`). Są nazwane jak
zmienne środowiskowe, trzymane w pęku kluczy telefonu i nigdy nie są ponownie pokazywane
po zapisaniu. Klucze do dostawców AI zostają przy swoim dostawcy
(Inteligencja → Dostawcy).
