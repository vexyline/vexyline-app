# Twoje maszyny i przepływy pracy

Asystent z włączonymi **Poleceniami** może uruchamiać polecenia na twoich komputerach przez **runner poleceń** — mały program, który uruchamiasz na każdej maszynie. Zatwierdzasz każde polecenie (lub cały przepływ pracy naraz), zanim cokolwiek się wykona.

## Dodaj kolejny komputer (na przykład z Arch Linuksem)

1. Pobierz `vexyline-runner/runner.py` z repozytorium vexyline-tools (https://github.com/vexyline/vexyline-tools) na ten komputer.
2. Uruchom go **jako użytkownik, w imieniu którego ma działać** — może robić tylko to, co ten użytkownik. Dla osobnego użytkownika, np. `assistant`:
   `sudo -iu assistant python3 runner.py --token <a long random token>`
   Aby startował z sesją tego użytkownika, zrób z niego usługę użytkownika (`~/.config/systemd/user/vexy-runner.service`, potem `systemctl --user enable --now vexy-runner`).
3. W aplikacji: Ustawienia → Dostawcy → **Maszyny** → **Dodaj maszynę**. Nadaj jej krótką nazwę (np. `arch`), adres komputera — `192.168.1.20`, `192.168.1.20:8765`, `mypc.local` lub domena, wszystko działa — i token. **Testuj** łączy się z runnerem i pokazuje, jako jaki użytkownik i na jakim systemie działa oraz czy dostępna jest synchronizacja przestrzeni roboczych.
4. Włącz **Polecenia** dla asystenta, który ma go używać. Przy kilku maszynach asystent podaje tę, której chce (`arch`); widzisz maszynę na każdej karcie zatwierdzenia.

Polecenia z `sudo` działają tylko bez pytania o hasło (`sudo -n`) i tylko w zakresie, na jaki pozwoliłeś temu użytkownikowi w `sudoers` — trzymaj tę listę krótką.

## Przepływy pracy

Przepływ pracy to zapisana rutyna: wpis Biblioteki napisany w prostym Markdownie, który możesz czytać i edytować.

```
# Zaktualizuj komputer z Archem
Machine: arch
Stop on failure: yes

## 1. Sprawdź wolne miejsce
    df -h /
## 2. Zaktualizuj pakiety
    sudo -n pacman -Syu --noconfirm
```

(polecenie każdego kroku trafia do bloku ```sh obok)

Poproś asystenta o **uruchomienie** przepływu pracy: dostajesz jedną kartę z listą wszystkich poleceń; po zatwierdzeniu kroki wykonują się po kolei, zatrzymując się na pierwszym nieudanym, a asystent mówi, co zrobił każdy. Poproś go o **zapisanie** rutyny, którą właśnie wypracował („zapisz te kroki jako przepływ pracy”), a utworzy go z poleceń, które się powiodły.


## Przestrzenie robocze: kod na telefonie, uruchamianie na maszynie

Prześlij projekt jako **.zip** w rozmowie: staje się **przestrzenią roboczą** w Bibliotece, a jego kod jest mapowany (pliki, funkcje, jak się nawzajem wywołują). Zmiany w kodzie zachodzą **w przestrzeni roboczej na twoim telefonie**, a przestrzeń prowadzi ich historię.

Otwórz wpis przestrzeni roboczej, aby:
- **Synchronizuj z <maszyna>** (przycisk z nazwą maszyny) — w obie strony: pliki utworzone lub zmienione **na maszynie** od ostatniej synchronizacji najpierw wracają na telefon (zapisane w Historii, więc można je cofnąć; wyniki budowania, zależności i `.git` zostają tam), potem wychodzą zmiany z telefonu (tam usuwane są tylko pliki, które umieścił telefon). Plik zmieniony po obu stronach zachowuje wersję z telefonu, a wersja z maszyny jest zapisywana obok jako `<file>.machine`. Asystenci pracujący na maszynie synchronizują z powrotem tak samo, więc ich praca pojawia się w przestrzeni roboczej na telefonie.
- **README** — przestrzeń robocza z `README.md` pokazuje go na górze, sformatowany.
- **Pliki** i **Historia** to nagłówki, które stukasz, aby zwinąć: Pliki są na start otwarte, Historia zamknięta (jest wczytywana po otwarciu). Plik `.md` otwiera się jako **Sformatowany**, z **Tekstem** dla źródła.
- **Punkt kontrolny** — zaznacz tę chwilę; ty (lub asystent, po zapytaniu cię) możesz do niej wrócić.
- **Historia** — każda partia zmian w kodzie (na odpowiedź, na krok przepływu, na pobranie), z przyciskiem do jej cofnięcia. Cofnięcie nigdy nie nadpisuje pliku źródłowego zmienionego od tamtej pory; cofnięcie cofnięcia przywraca zmiany.

## Zadanie programistyczne na twojej maszynie (bez telefonu)

Długie zadanie programistyczne może działać samo na komputerze, tym samym silnikiem, którego używa aplikacja: na tej maszynie, z folderu projektu kodu źródłowego Vexyline, uruchom

`node server/agent-worker/run.mjs --dir path/to/project --task "what to do" --provider openai --model gpt-4.1 --key-env OPENAI_API_KEY`

(`--allow-shell` pozwala mu uruchamiać twoje testy i budowanie; `--continue` wznawia zadanie według zapisanego planu; klucze są czytane ze wskazanej zmiennej środowiskowej, nigdy nie wpisywane w wierszu poleceń).

## Jeden przepływ na rutynę

Aby zmienić przepływ pracy, asystent edytuje go na miejscu (jego kroki, jeden krok, tytuł, wyzwalacz lub dane wejściowe) — nie tworzy drugiego o tej samej nazwie. Zatwierdzoną przez ciebie rutynę trzeba po zmianie zatwierdzić ponownie.

## Uruchamianie bez maszyny

Kroki napisane w `js` lub `python` działają **w aplikacji** (w piaskownicy), w przypadku JavaScriptu nawet offline. Python pobiera się raz, za pierwszym razem. Wymaga to wersji aplikacji z piaskownicą (`react-native-webview`).

## Kroki przepływu pracy w całości

Pod każdym nagłówkiem `## step` możesz dodać:
- `> target: arch` lub `> target: sandbox` — gdzie się wykonuje (domyślnie: sh → maszyna, js/python → aplikacja)
- `> on failure: continue` lub `> on failure: retry 2`
- `> timeout: 300` (sekundy)
- `> action: sync push` lub `> action: sync pull src/main.py` — zamiast kodu
- `{{prev.stdout}}` w poleceniu — wyjście poprzedniego kroku
- `> capability: image-generation` z danymi wejściowymi w bloku ```json — krok
  robi to, co może asystent, w aplikacji (na przykład tworzy obraz
  z odniesień). Jego wyjściem jest cały zapis: identyfikator zapytania, model,
  użyte odniesienia, identyfikator i folder nowego obrazu. Tak utworzony obraz to
  **kandydat**: tylko ty możesz go zatwierdzić.

A na górze: `Workspace: my-app` i `Trigger: every 6h` / `daily 09:00` / `after sync`.

## Rutyny — przepływy pracy działające samodzielnie

Otwórz przepływ pracy z wyzwalaczem i włącz **Uruchamiaj samodzielnie**. To zatwierdza **dokładnie te kroki**: jeśli przepływ zmieni się w jakikolwiek sposób, przestaje działać samodzielnie, dopóki nie zatwierdzisz go ponownie. Asystenci mogą pisać przepływy pracy i prosić o ich uruchomienie, ale tylko ty możesz sprawić, by któryś działał samodzielnie. Rutyny działają, gdy aplikacja jest otwarta. Do czegoś, co asystent ma sprawdzać sam nawet przy wyłączonym telefonie, użyj **celu** (Menu pokoju → Cele).


## Skrypty i przepływy pracy bez maszyny

Każdy asystent może pisać skrypty i przepływy pracy działające **w aplikacji** — bez przełącznika Polecenia. Poproś na przykład: *„utwórz przestrzeń roboczą ze skryptem, który tworzy wartość, i drugim, który jej używa, a potem przepływ pracy uruchamiający oba”*. Tworzy pliki (python może zrobić `import` drugiego pliku; JavaScript może go wczytać przez `require()`), a drugi krok dostaje wyjście pierwszego. Tylko kroki działające na **maszynie** wymagają włączonych Poleceń dla tego asystenta.
