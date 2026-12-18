# Proxy

Ustawienia → **Proxy** kieruje zapytania internetowe aplikacji przez przekaźniki, które prowadzisz, dzięki czemu usługi, z których korzystasz, widzą adres przekaźnika zamiast twojego.

## Czym jest tu proxy

Proxy w Vexyline to przekaźnik: mała usługa sieciowa, która przekazuje każde zapytanie do celu i odsyła odpowiedź. Gotowy przekaźnik działa za darmo na Cloudflare Workers (plik docs/privacy-relay-worker.js w kodzie źródłowym aplikacji, z krokami konfiguracji na górze). Zwykłych proxy HTTP ani SOCKS aplikacja nie może używać bezpośrednio.

## Dodaj proxy

1. Otwórz **Ustawienia** → **Proxy**.
2. Stuknij **Dodaj proxy**. Wpisz nazwę, adres https przekaźnika, sposób przekazywania celu (**Cel w nagłówku** dla przekaźnika Cloudflare) i jego token.
3. Stuknij **⚡**, aby go przetestować. Pokazuje adres, jaki internet widzi przez przekaźnik, obok twojego bezpośredniego adresu.
4. Włącz **Kieruj ruch przez proxy**.

## Pula

Dodaj kilka proxy dla niezawodności. Są próbowane po kolei (przesuń któreś wyżej strzałką). Jeśli proxy nie działa, jest pomijane przez minutę, a zapytanie przejmuje następne. Błędy samych usług, jak odrzucony klucz API, są pokazywane jak zwykle i nie obciążają proxy.

**Łącz bezpośrednio, gdy wszystkie proxy zawiodą** jest domyślnie wyłączone: jeśli wszystkie proxy nie działają, zapytania są wstrzymywane, zamiast ujawniać twój adres. **Nie używaj proxy w sieci lokalnej** zostawia serwery w twoim Wi-Fi, jak Ollama, bezpośrednio.

## Co idzie przez proxy

Dostawcy modeli (również odpowiedzi strumieniowe), wyszukiwanie w sieci, Wikipedia i czytanie stron. Nie obejmuje: pobierania modeli na urządzenie i pokojów na żywo, które korzystają z sieci samego telefonu.

## Zaufanie

Przekaźnik widzi, z jakich usług korzystasz, i może widzieć, co do nich wysyłasz. Używaj przekaźników, które prowadzisz sam lub którym ufasz.
