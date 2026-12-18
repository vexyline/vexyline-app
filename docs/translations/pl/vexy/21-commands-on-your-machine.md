# Uruchamianie poleceń na twoim komputerze

Asystenci mogą uruchamiać polecenia na twoim komputerze — aby sprawdzić projekt, uruchomić testy lub skrypt — przez mały program zwany **runnerem poleceń**. Zatwierdzasz każde polecenie, zanim się wykona.

## Skonfiguruj runnera

1. Na komputerze utwórz dla niego osobnego użytkownika (zalecane), aby asystenci sięgali tylko tam, gdzie ten użytkownik.
2. Pobierz runnera z repozytorium **vexyline-tools** — `git clone https://github.com/vexyline/vexyline-tools` (lub pobierz `vexyline-runner/runner.py` z https://github.com/vexyline/vexyline-tools) — i uruchom go jako ten użytkownik:
   `python3 runner.py --token <a long random secret> --cwd <folder> --port 8765`
   Bez tokena odmawia startu. Dodaj `--readonly`, aby dopuścić tylko polecenia tylko do odczytu, albo `--allow <file>` z wzorcami dozwolonych poleceń. Terminal pokazuje każde polecenie i jego wyjście w trakcie działania (sekrety ukryte); dodaj `--quiet`, aby pokazywać tylko polecenia.
3. W aplikacji: Ustawienia → **Dostawcy** → **Dodaj dostawcę** → **Runner poleceń**. Wpisz `http://<the computer's address on your Wi-Fi>:8765` i token jako klucz, a potem stuknij **Sprawdź połączenie**: pokaże użytkownika i komputer.

## Pozwól asystentowi go używać

Otwórz ustawienia asystenta i włącz etykietę **Polecenia** w sekcji Odpowiada przez. Domyślnie jest wyłączona.

## Zatwierdzanie poleceń

Gdy asystent chce coś uruchomić, w pokoju pojawia się karta z komputerem, folderem i dokładnym poleceniem. Nic się nie wykonuje, dopóki nie stukniesz **Zatwierdź i uruchom**. **Odrzuć** oznacza, że polecenie nigdy nie dotrze do komputera; karta bez odpowiedzi wygasa po kilku minutach i jest traktowana jako odrzucona. Wynik — kod wyjścia i wyjście — wraca do asystenta i pojawia się w jego krokach.

## Bezpieczeństwo

Runner działa w twojej sieci lokalnej przez zwykłe HTTP, chroniony tokenem. Działa jako użytkownik, który go uruchomił, więc daj temu użytkownikowi tylko to, czego ma dotykać. Każde polecenie jest zapisywane w dzienniku na komputerze.

## Jak często pyta

W edytorze asystenta, przy włączonych **Poleceniach**, wybierz **Pytaj przed uruchomieniem polecenia**:

- **Każde polecenie** (domyślnie) — każde czeka na zatwierdzenie.
- **Tylko ryzykowne** — polecenia tylko do odczytu (`ls`, `git status`, `cat`, testy) działają
  od razu; wszystko, co usuwa, przenosi, instaluje, wypycha, zapisuje pliki, zmienia
  uprawnienia lub wysyła dane, czeka na ciebie.
- **Nigdy** — asystent sam uruchamia polecenia i skrypty.

W każdym trybie polecenia, które mogłyby wyczyścić dysk lub twój folder domowy, sformatować
dysk, wyłączyć maszynę lub przekazać pobrany plik prosto do powłoki, **zawsze pytają**.
Każdy wynik mówi, czy został zatwierdzony, czy uruchomiony bez pytania. Zatrzymanie
odpowiedzi natychmiast wycofuje oczekujące zatwierdzenie.
