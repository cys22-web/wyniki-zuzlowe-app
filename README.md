# Wyniki Żużlowe

Do sprawdzenia aplikacji użyj Node.js 24 z npm. Projekt korzysta z wbudowanych modułów Node.js i nie wymaga instalacji pakietów. Jeśli używasz nvm, uruchom `nvm install` w katalogu projektu.

## Przygotowanie wydania

1. Uruchom `npm run check` przed zmianami. Polecenie sprawdza pliki PWA i uruchamia testy.
2. Przy wydaniu zmień pole `version` w `package.json` oraz numer w nazwie aplikacji w `manifest.webmanifest`.
3. W `index.html` popraw wersję w nagłówku i stopce oraz klucz przeładowania. Przykładowo dla 5.2.3 klucz to `wz-pwa-controller-reload-v523`.
4. W `sw.js` nadaj pamięci podręcznej nową nazwę, np. `wz-v5-2-3-20260906-release`. Dodaj nowe zasoby offline do `APP_SHELL`.
5. Ponownie uruchom `npm run check`. GitHub Actions wykonuje tę kontrolę również po wysłaniu zmian i przy pull requestach, jeśli w repozytorium włączono Actions.
6. Przed publikacją sprawdź na HTTPS lub localhost, czy otwarta aplikacja po zmianie wersji przeładowuje się tylko raz i uruchamia się offline po zapisaniu zasobów.

## Sprawdzenie aktualizacji bazy

Baza pochodzi z osobnego repozytorium `cys22-web/wyniki-zuzlowe-db`. Dla lokalnej kopii obu plików z tego samego wydania wykonaj kolejno poniższe polecenia, dopasowując ścieżki.

```sh
npm run verify:wzdb -- ../wyniki-zuzlowe-db/db/latest.wzdb ../wyniki-zuzlowe-db/db/version.json
npm run audit:data-quality -- ../wyniki-zuzlowe-db/db/latest.wzdb
```

Kontrola aplikacji działa bez pobierania bazy. Żadne z tych poleceń nie publikuje zmian.

## Odbiór 6.5.0

Zobacz [plan](ROADMAP-6.x.md), [audyt](AUDIT-6.x.md), [metodykę](METODYKA.md) i [historię](CHANGELOG.md). Do testu lokalnego uruchom w katalogu aplikacji `python -m http.server 3569 --bind 127.0.0.1` i otwórz http://127.0.0.1:3569/. Na Windows z launcherem można użyć `py -m http.server 3569 --bind 127.0.0.1`. Pierwszy start wymaga pobrania WZDB. PWA i kontrola SHA-256 wymagają HTTPS albo localhost. Zwykły HTTP po adresie LAN nie wystarczy do pełnego testu.

Na stronie startowej znajdziesz rankingi, tory i drużyny. Profil zawodnika zawiera formę, progi oraz sekcje szczegółowe w Statystykach. Panel „Informacje o bazie” prowadzi do „Jakości danych”. Otwórz zgłoszenie, aby sprawdzić powód i zapisać status. Zestawienie kompletności oraz porównanie dwóch lokalnych plików nie zmieniają aktywnej bazy. Limit jednego pliku to 64 MiB i 192 MiB po dekompresji. Zalecana aktualna przeglądarka na komputerze z obsługą Web Workers i DecompressionStream. Pliki można wskazać wyłącznie lokalnie. Pamięć statusów, ulubionych i ustawień zależy od profilu przeglądarki oraz adresu witryny. Osobne adresy Preview mają własne dane.

Dodatkowe testy integracyjne korzystają z istniejącego środowiska Linux, Playwright 1.62.0, Chromium w /usr/bin/chromium oraz pary plików z 16.12.2026 (24bd643) poza katalogiem aplikacji. Oczekiwane liczby i przykłady odnoszą się do tej kopii. Nowsze wydanie bazy sprawdzaj osobno. Katalog zrzutów powinien leżeć poza repozytorium i OneDrive.

```sh
python scripts/browser-check.py ../db http://127.0.0.1:3569/
python scripts/check-local-audit.py ../db http://127.0.0.1:3569/
python scripts/check-views.py ../db http://127.0.0.1:3569/ ../zrzuty
```

Powrót do 6.4.0 w osobnym katalogu umożliwia `git worktree add --detach ../wz-640 3028344`. Pozostałe punkty odtworzenia podano w planie. Przy próbie aktualizacji zachowaj adres i port, otwórz nową wersję online i zaczekaj na wymianę service workera. Nie czyść danych witryny. Format WZDB i magazyn ulubionych nie wymagają migracji. Starszy panel nie pokazuje historii decyzji. Przed powrotem wyeksportuj CSV.
