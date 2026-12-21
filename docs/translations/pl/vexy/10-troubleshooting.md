# Rozwiązywanie problemów

## Asystent mówi „Nie udało się wygenerować odpowiedzi”

Przytrzymaj odpowiedź i stuknij **Informacje o wiadomości**, aby zobaczyć błąd. Częste przyczyny:

- **Klucz odrzucony (401 lub 403).** Klucz API jest błędny, wygasł lub nie ma dostępu. Otwórz Ustawienia → Dostawcy, stuknij dostawcę, wklej klucz ponownie i stuknij **Wyślij wiadomość testową**.
- **Nie znaleziono modelu (404).** **Identyfikator modelu** ma literówkę lub nie jest dostępny dla twojego konta. Stuknij **Pobierz modele** w szczegółach dostawcy i wybierz jeden z listy.
- **Limit lub brak środków (429).** Dostawca odmówił z powodu limitów lub rozliczeń. Sprawdź konto na stronie dostawcy albo odczekaj i spróbuj ponownie.
- **Nie można połączyć się z serwerem.** Brak internetu albo — przy serwerze hostowanym samodzielnie — telefon nie dociera do **bazowego URL**. Sprawdź, czy telefon i komputer są w tej samej sieci, a adres zawiera port.
- **Brak modelu na urządzeniu.** Nic innego nie odpowiedziało, a na telefonie nie wczytano żadnego modelu. Pobierz go w Ustawienia → **Modele na tym urządzeniu** lub dodaj dostawcę chmurowego.

## Test działa, ale pokoje używają urządzenia

Sprawdź **Odpowiada przez** u asystenta. **Jak aplikacja** podąża za **Odpowiedziami asystentów** w Ustawienia → Dostawcy → **Routing**; ten wiersz musi wskazywać twojego dostawcę.

## Vexy czegoś nie wie o aplikacji

Vexy odpowiada na podstawie tej instrukcji. Jeśli pytanie nie jest w niej opisane, Vexy powinien to powiedzieć, zamiast zgadywać. **Informacje o wiadomości** → **Co sprawdził** pokazuje, które części instrukcji dostał Vexy.

## Dokument jest dołączony, ale asystent go nie używa

Otwórz dokument w **Bibliotece**. Jeśli pisze, że PDF wymaga OCR, to skan bez czytelnego tekstu i nie został zindeksowany. PDF-y chronione hasłem i stare pliki Worda (.doc) są odrzucane; zadanie w **Wszystkich zadaniach** mówi dlaczego. Dokumenty są przeszukiwane tylko w pokoju, do którego je dołączono, i nie wtedy, gdy **Ile pamięta** ustawiono na **Bez pamięci**.

## Nie pojawiają się notatki

Notatki wymagają, by asystent miał kategorie w **Pamięta o tobie**. Notatki pisze model po każdej odpowiedzi. Jeśli nic nie może ich napisać (brak modelu na telefonie i brak dostawcy), żadne się nie pojawią.

## Aplikacja gdzieś działa wolno

Zapisz, który to ekran i co zrobiłeś tuż przedtem, oraz czy nadal jest wolno po zamknięciu i ponownym otwarciu aplikacji. Spowolnienie, które pojawia się dopiero po długiej sesji i znika po restarcie, wskazuje, że coś się gromadzi. Deweloperzy mierzą je narzędziami wersji deweloperskiej: **Perf Monitor** w menu dewelopera, profilerem React DevTools i profilerem Android Studio.

## Aplikacja zajmuje za dużo miejsca

Ustawienia → **Dane i pamięć** pokazują na wykresie, co przechowuje aplikacja — pliki Biblioteki, przestrzenie robocze, wygenerowaną mowę, modele na urządzeniu, pamięć podręczną. **Wyczyść pamięć podręczną** zwalnia pliki tymczasowe; modele na urządzeniu to zwykle największa część i można je usunąć w **Modelach na urządzeniu**. Na Androidzie **Zapisuj pobrane w** ustawia folder, do którego trafia każde pobranie (utwórz folder „Vexyline” w Pobranych). W aplikacji na komputer pliki i baza danych (pokoje, wiadomości, indeks Biblioteki) są przechowywane na dysku komputera, w folderze danych samej aplikacji: wolne miejsce to miejsce na dysku. Gdy aplikacja webowa lub na komputer nie może zapisać (dysk lub pamięć przeglądarki są pełne), mówi o tym i zapisuje, gdy tylko znów jest miejsce; do tego czasu to, co robisz, jest zachowane tylko, dopóki aplikacja jest otwarta.

## Wolno zaraz po aktualizacji

Po aktualizacji aplikacja może musieć ponownie zmapować twoje przestrzenie robocze i Bibliotekę. Czeka,
aż aplikacja będzie otwarta przez kilka sekund i nic się nie dzieje,
a potem działa jako zadanie w tle (**Aktualizowanie map** w Zadaniach), robiąc przerwy między
przestrzeniami roboczymi, aby stukanie i przewijanie pozostały płynne. Dzieje się to raz na aktualizację.

## „Nie udało się odczytać zapisanego stanu aplikacji”

Jeśli aplikacja nieoczekiwanie zamknie się podczas zapisywania, jej zapisana lista pokojów,
wpisów Biblioteki i ustawień może wrócić uszkodzona. Aplikacja wczytuje wtedy
ostatnią dobrą kopię, którą przechowuje (informuje o tym komunikat), albo — gdy jej nie ma — uruchamia się
**bez nadpisywania** uszkodzonego stanu i o tym mówi. Twoje wiadomości,
dokumenty i pliki są przechowywane osobno i nie są naruszone. Ustawienia →
Diagnostyka → **Zapisany stan aplikacji** pokazuje jego rozmiar i co się stało. PDF,
którego tekst wychodził z błędnymi znakami (chińskie znaki dla hiszpańskiego
tekstu), jest teraz czytany poprawnie: zaimportuj go ponownie.
