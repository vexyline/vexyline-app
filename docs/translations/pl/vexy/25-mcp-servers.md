# Serwery MCP

**Serwer MCP** daje asystentom narzędzia z innej usługi — GitHuba,
bazy danych, kalendarza, twojego własnego serwera — przez Model Context Protocol.
Vexyline rozmawia z serwerami przez **Streamable HTTP** (adres, który zwykle kończy się
na `/mcp`).

## Dodaj serwer

Ustawienia → **Serwery MCP** → **Dodaj serwer MCP**:

- **Nazwa** — jak ty i asystenci go nazywacie („GitHub”).
- **URL** — adres MCP serwera, na przykład `https://example.com/mcp`.
- **Token** — jeśli serwer go wymaga. Jest przechowywany w pęku kluczy urządzenia i
  nigdy nie jest pokazywany asystentom. **Wysyłany jako nagłówek**: `Authorization` wysyła
  `Bearer <token>`; niektóre serwery chcą innego nagłówka, np. `X-API-Key`.
- **Testuj** łączy się i wypisuje narzędzia serwera; pokazują się pod formularzem.

## Którzy asystenci mogą go używać

- **Każdy asystent** — wszyscy, zawsze.
- **Asystenci, których wybiorę** — otwórz edytor asystenta → karta **Model** →
  **Serwery MCP, których może używać**, i stuknij serwery, które ma mieć.

**Wł.** wyłącza serwer dla wszystkich bez usuwania go.

## Zatwierdzanie

**Pytaj przed wywołaniem**:

- **Każde wywołanie** — zatwierdzasz każde wywołanie wraz z argumentami.
- **Tylko zmiany** (domyślnie) — narzędzia oznaczone przez serwer jako *tylko do odczytu* działają
  od razu; wszystko inne czeka na twoje **Zatwierdź**.
- **Nigdy** — wywołania działają same. Tylko dla serwerów, którym w pełni ufasz.

Odrzucone wywołanie nigdy nie jest wysyłane, a asystent dostaje informację, by nie próbował ponownie.

## Jak asystenci go używają (i jak zachowują oszczędność)

Asystent widzi tylko nazwy serwerów i **nazwy** ich narzędzi. Gdy potrzebuje
narzędzia, najpierw czyta parametry tego jednego narzędzia, a potem je wywołuje. Aplikacja sprawdza
wymagane parametry, zanim cokolwiek zostanie wysłane, przez minutę odpowiada z pamięci na to samo
wywołanie tylko do odczytu, przycina bardzo długie wyniki (z notatką z prośbą o mniej)
i po dwóch identycznych porażkach każe asystentowi przestać i zmienić podejście.
Narzędzia z serwerów wczytują się dla wiadomości, która wspomina **MCP** lub nazwę serwera;
w przeciwnym razie asystent wczytuje je, gdy ich potrzebuje.

Kroki pod odpowiedzią pokazują każde wywołanie (**Używanie GitHub: search_issues**).
