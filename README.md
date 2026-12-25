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

## Profil zawodnika w 6.5.1

W zakładce **Wyniki** nad listą wybierz widok. **Szczegółowy zwarty** pokazuje biegi, miejsce w finale, numer startowy, wynik, średnią i etap bez rozwijania. Jest domyślny przy pierwszym uruchomieniu. Jeśli wcześniej wybrano tryb kompaktowy lub szczegółowy, pozostanie odpowiednio **Kompaktowy** albo **Pełny**. Dotknij wpisu, aby rozwinąć szczegóły i historię na torze. Strzałka w prawo otwiera pełne wyniki zawodów.

W **Więcej** opcja **Zachowuj filtry przy zmianie zawodnika** jest domyślnie włączona. Wybierz na przykład sezon 2026 i Ekstraligę, otwórz **Progi**, ustaw 10,5 pkt i bonusy, po czym wyszukaj kolejnego zawodnika. Ustawienia obowiązują też po przejściu z ulubionych lub z listy uczestników zawodów. Wyłączenie opcji usuwa zapis wspólnego zakresu i przywraca dotychczasowe otwieranie profilu.

- Pozycja **Kraj / liga** odpowiada wspólnemu polu źródłowemu WZDB. Rozgrywki, klasa i rodzaj zawodów są osobnymi kryteriami. W sekcji **Okres, rodzaj i klasa** obie granice okresu są włączne. Sezon i zakresy stosowane są łącznie. Wpisy bez daty można znaleźć, filtrując po sezonie bez ograniczania dat.
- Wybrane tory można uwzględnić lub wykluczyć. Oznaczenie „brak dopasowania” oznacza, że kryterium pozostaje aktywne. Usuń je krzyżykiem albo wybierz **Wyczyść filtry**. Pozostaną zakładka, próg, ustawienia bonusów i wykresu, sortowanie, widok, motyw i ulubieni.
- Zapis jest lokalny dla danego adresu i profilu przeglądarki. Ustawienia analizy korzystają z kluczy `wz2:profile:v1` i `wz2:keepProfile`, widok nadal z `wz-results`. Link z jawnymi filtrami zastępuje lokalny zakres. Przed wysłaniem linku sprawdź kryteria, w tym tekst wyszukiwania w wynikach. Nie wpisuj tam danych prywatnych.

## Odbiór 6.5.1

Zobacz [plan](ROADMAP-6.x.md), [audyt](AUDIT-6.x.md), [metodykę](METODYKA.md) i [historię](CHANGELOG.md). Do testu lokalnego uruchom w katalogu aplikacji `python -m http.server 3569 --bind 127.0.0.1` i otwórz http://127.0.0.1:3569/. Na Windows z launcherem można użyć `py -m http.server 3569 --bind 127.0.0.1`. Pierwszy start wymaga pobrania WZDB. PWA i kontrola SHA-256 wymagają HTTPS albo localhost. Zwykły HTTP po adresie LAN nie wystarczy do pełnego testu.

Na stronie startowej znajdziesz rankingi, tory i drużyny. Profil zawodnika zawiera formę, progi oraz sekcje szczegółowe w Statystykach. Panel „Informacje o bazie” prowadzi do „Jakości danych”. Otwórz zgłoszenie, aby sprawdzić powód i zapisać status. Zestawienie kompletności oraz porównanie dwóch lokalnych plików nie zmieniają aktywnej bazy. Limit jednego pliku to 64 MiB i 192 MiB po dekompresji. Zalecana aktualna przeglądarka na komputerze z obsługą Web Workers i DecompressionStream. Pliki można wskazać wyłącznie lokalnie. Pamięć statusów, ulubionych i ustawień zależy od profilu przeglądarki oraz adresu witryny. Osobne adresy Preview mają własne dane.

Dodatkowe testy integracyjne korzystają z istniejącego środowiska Linux, Playwright 1.62.0, Chromium w /usr/bin/chromium oraz pary plików z 16.12.2026 (24bd643) poza katalogiem aplikacji. Oczekiwane liczby i przykłady odnoszą się do tej kopii. Nowsze wydanie bazy sprawdzaj osobno. Katalog zrzutów powinien leżeć poza repozytorium i OneDrive.

```sh
python scripts/browser-check.py ../db http://127.0.0.1:3569/
python scripts/check-local-audit.py ../db http://127.0.0.1:3569/
python scripts/check-views.py ../db http://127.0.0.1:3569/ ../zrzuty
```

Testy 6.5.1 wymagają tej samej kopii WZDB. Do pomiaru uruchom 6.5.0 z drugiego katalogu na porcie 3568. Próby aktualizacji same tworzą serwer na wolnym porcie. Używają osobnych profili testowych i lokalnych odpowiedzi zamiast zapisu do źródła.

```sh
git worktree add --detach ../wz-650 01b9e2b
git worktree add --detach ../wz-522 76c5009
python scripts/check-profile.py ../db http://127.0.0.1:3569/ ../zrzuty
python scripts/check-upgrade.py ../wz-650 . ../db
python scripts/check-upgrade.py ../wz-522 . ../db
python scripts/check-restart.py ../db http://127.0.0.1:3569/
python scripts/bench-profile.py ../db http://127.0.0.1:3568/ http://127.0.0.1:3569/
```

Powrót do 6.5.0 umożliwia katalog `../wz-650` z powyższej procedury. Wersja 6.5.0 pomija nowe klucze analizy. Pozostałe punkty odtworzenia podano w planie. Przy próbie aktualizacji zachowaj adres i port, otwórz nową wersję online i zaczekaj na wymianę service workera. Nie czyść danych witryny. Format WZDB i magazyn ulubionych nie wymagają migracji. Starszy panel nie pokazuje historii decyzji. Przed powrotem wyeksportuj CSV.
