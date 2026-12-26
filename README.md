# Wyniki Żużlowe

Do sprawdzenia aplikacji użyj Node.js 24 z npm. Projekt korzysta z wbudowanych modułów Node.js i nie wymaga instalacji pakietów. Jeśli używasz nvm, uruchom `nvm install` w katalogu projektu.

## Wersja 6.6.1

W rankingu kliknij nazwisko, aby otworzyć wyniki w wybranym zakresie. Możesz też wybrać dwie osoby. Zmiana filtrów rankingu resetuje pierwszy wybór. Przycisk **Porównaj** na profilu przenosi jego aktualne ograniczenia. Aby zacząć od pustego formularza, otwórz porównanie ze strony głównej. Wyczyszczenie filtrów pozostawia obu zawodników.

**Zaawansowane filtry porównania** zawierają zakres sezonów, daty, wiek, lokalizację, ligę, rodzaj i klasę oraz wybór kilku torów. Filtr kraju rozegrania dotyczy miejsca, a kraj rozgrywek pochodzi z ligi. Pojedynczy sezon i granice zakresu działają łącznie. Usuń niepotrzebny filtr przyciskiem ×. Brak wyników jednej osoby nie usuwa wyników drugiej. Przy braku dopasowania sprawdź też wersję WZDB odbiorcy.

Przyciski **Udostępnij** i **Kopiuj link** przekazują klucze zawodników i zakres. Gdy przeglądarka odmawia kopiowania, można zaznaczyć adres ręcznie. Tekst wyszukiwania wewnątrz wyników trafia do adresu. Przed wysłaniem usuń dane prywatne. Zachowano stare linki i ustawienia. W oknie Więcej nazwa Automatyczna baza WZDB zastępuje adres źródła. Import lokalny XLSM/XLSX i ponowne pobranie WZDB pozostają dostępne.

Nowe sezony pojawiają się po wczytaniu bazy z wynikami. Zmiana daty urządzenia nie dodaje sezonu. Włączenie automatycznego generowania kolejnych lat w osobnym repozytorium wymaga odrębnego wdrożenia. Aplikacja nadal czyta WZDB v4.

### Kontrola wersji 6.6.1

W katalogu aplikacji uruchom poniższe polecenia. Do kontroli historycznej użyj kopii db z commita 24bd643. Katalog ../wz-660 powinien zawierać kod ef027d3. Testy Playwright uruchamiają własny serwer albo korzystają z lokalnego portu 3567.

```sh
npm run check
npm run verify:reference -- ../wyniki-zuzlowe-db/db/latest.wzdb ../wyniki-zuzlowe-db/db/version.json
python scripts/check-scope.py ../zrzuty-661
python scripts/check-activity.py check ../zrzuty-661
python scripts/check-activity.py ranking-links ../zrzuty-661
python scripts/check-activity.py growth ../zrzuty-661
python scripts/check-activity.py upgrade ../zrzuty-661 ../wz-660
python scripts/check-upgrade.py ../wz-660 . ../wyniki-zuzlowe-db/db
```

Dla prób lokalnych zachowaj adres i port, aby przeglądarka odnalazła dotychczasowe dane. W razie potrzeby przywróć kod ef027d3 na tym samym serwerze i odśwież powłokę. Nie usuwaj IndexedDB ani pamięci witryny. Przed zmianą wydania produkcyjnego wymagana jest osobna akceptacja.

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

## Rankingi aktywności w 6.5.2

Na stronie głównej otwórz **Rankingi**, a w **Klasyfikacji** wybierz **Najwięcej zawodów**, **Najwięcej różnych torów** lub **Najwięcej różnych krajów**. Domyślnie zobaczysz najnowszy sezon dostępny w bazie. Możesz wybrać rok, zakres lat z jedną lub obiema granicami lub całą karierę. Zmiana miary pozostawia ten sam okres. Filtr „Ostatni start od” służy do wyboru zawodników i zachowuje ich wcześniejsze występy z wybranego okresu.

W rankingu **Zawody** jedna osoba otrzymuje jeden udział w logicznym wydarzeniu również przy wielu wpisach. **Starty** w dotychczasowym zestawieniu liczą wiersze. Wybierz liczbę, także zero, aby sprawdzić zawody, wykaz torów, kraje i braki. Brak lokalizacji nie usuwa udziału. Liczymy tylko rozpoznane miejsca w całym okresie. Kraj w nowej kolumnie pochodzi z lokalnego słownika miejscowości i torów. Dotychczasowy filtr kraju rozgrywek opiera się na etykiecie w źródle. [Szczegóły metody, źródła i ograniczenia](METODYKA.md).

Z listy przejdziesz do zawodów lub profilu. Przycisk **Wróć do zestawienia** przywraca aktualny widok. Aby porównać dwie osoby, wybierz pierwszą i naciśnij **Porównaj** przy drugiej. Przycisk **Pokaż więcej** odsłania kolejnych 60 pozycji.

W **Jakości danych** otwórz **Porównaj pliki WZDB**. Zmiana samych zespołów lub stron uczestników w powtarzających się zawodach trafia do grupy wymagającej weryfikacji. Można ją wyeksportować do CSV. Porównanie nie wprowadza zmian do plików ani aktywnej bazy.

W 6.5.3 uzupełniono słownik krajów o Berwick, Gillman oraz inne miejscowości i warianty nazw potwierdzone w audycie. Alias może połączyć dwa zapisy tego samego toru w rankingu. Zachowana pozostaje oryginalna pisownia w bazie oraz na kartach zawodów.

W 6.5.4 dla Ipswich i Newcastle ranking odróżnia tory brytyjskie (GBR) i australijskie (AUS) na podstawie oznaczenia w nazwie toru lub danych zawodów. Gdy brakuje rozstrzygających danych lub występuje konflikt, udział zostaje w grupie braków. Oryginalny filtr toru nadal korzysta z nazwy źródłowej.

W 6.5.5 uzupełniono kraje dziesięciu torów na podstawie potwierdzonych przypisań. Ranking łączy warianty Moorwinkelsdam i Moorwinkelsdamm oraz Lamothe Landerron i Lamothe-Landerron. Każde zawody nadal widać pod oryginalną nazwą z WZDB.

W 6.5.6 uzupełniono kraje kolejnych 19 nazw torów. W rankingu zapis „Grudziądza” odpowiada Grudziądzowi, a „Lubbenau” i „Lübbenau” są liczone razem. Filtr toru nadal korzysta z oryginalnego zapisu.

W 6.5.7 ranking uwzględnia m.in. Swingfield w Wielkiej Brytanii, Saint Macaire we Francji, Forus w Norwegii i Zweibrücken w Niemczech. Połączenie pisowni „St. Macaire” i „Saint Macaire” daje jeden tor. W wynikach i filtrach pozostają oryginalne zapisy.

W 6.5.8 w rankingu torów Masarna i Avesta są liczone razem jako Avesta (Szwecja). Dla Queensland, Kent i Niski przypisano potwierdzone kraje, zachowując nazwy z WZDB.

W 6.5.9 uzupełniono kraje dla 59 nazw z raportu 6.5.8. Ranking łączy 15 wariantów z istniejącymi wpisami. Oznaczenia „?” i „#N/A” zachowują udział w zawodach, ale nie zwiększają liczby torów ani krajów.

## Rankingi i lokalizacje w 6.6.0

- W **Rankingach** wybierz **Kraj rozegrania zawodów**, aby filtrować według położenia toru. **Kraj rozgrywek** nadal odczytuje oznaczenie ligi lub cyklu.
- Wpisz nazwę w polu **Szukaj toru**, a następnie wybierz **Rozpoznany tor**. Wyszukanie Masarny podpowiada Avestę. Ipswich w Australii i Wielkiej Brytanii ma osobne pozycje.
- **Kopiuj link** zapisuje wybraną klasyfikację i aktywne filtry w adresie. Link otwiera ranking na bazie dostępnej w danej przeglądarce.
- W **Jakości danych** otwórz **Braki lokalizacji w całej bazie**. Z listy możesz przejść do wyników zawodów lub pobrać cały raport w CSV. Lista korzysta z aktualnie wczytanej bazy.

## Weryfikacja i powrót z 6.6.0

Testy przeglądarkowe wymagają Pythona z Playwright i Chromium w `/usr/bin/chromium`. Korzystają z osobnych profili i lokalnych danych testowych.

```sh
npm run check
python scripts/check-activity.py ranking-links ../zrzuty-660
git worktree add --detach ../wz-659 1cb4452
python scripts/check-activity.py upgrade ../zrzuty-660 ../wz-659
git worktree add --detach ../wz-522 76c5009
python scripts/check-upgrade.py ../wz-522 . ../katalog-z-kopia-wzdb
```

W razie problemu z wdrożeniem produkcyjnym przywróć poprzednie wdrożenie na tej samej domenie w panelu Vercel. Przy próbie lokalnej podmień katalog serwera, zachowując adres i port. Po wymianie powłoki sprawdź wersję i ulubionych. Zachowaj IndexedDB oraz dane witryny.

## Profil zawodnika od 6.5.1

W zakładce **Wyniki** nad listą wybierz widok. **Szczegółowy zwarty** pokazuje biegi, miejsce w finale, numer startowy, wynik, średnią i etap bez rozwijania. Jest domyślny przy pierwszym uruchomieniu. Jeśli wcześniej wybrano tryb kompaktowy lub szczegółowy, pozostanie odpowiednio **Kompaktowy** albo **Pełny**. Dotknij wpisu, aby rozwinąć szczegóły i historię na torze. Strzałka w prawo otwiera pełne wyniki zawodów.

W **Więcej** opcja **Zachowuj filtry przy zmianie zawodnika** jest domyślnie włączona. Wybierz na przykład sezon 2026 i Ekstraligę, otwórz **Progi**, ustaw 10,5 pkt i bonusy, po czym wyszukaj kolejnego zawodnika. Ustawienia obowiązują też po przejściu z ulubionych lub z listy uczestników zawodów. Wyłączenie opcji usuwa zapis wspólnego zakresu i przywraca dotychczasowe otwieranie profilu.

- Pozycja **Kraj / liga** odpowiada wspólnemu polu źródłowemu WZDB. Rozgrywki, klasa i rodzaj zawodów są osobnymi kryteriami. W sekcji **Okres, rodzaj i klasa** obie granice okresu są włączne. Sezon i zakresy stosowane są łącznie. Wpisy bez daty można znaleźć, filtrując po sezonie bez ograniczania dat.
- Wybrane tory można uwzględnić lub wykluczyć. Oznaczenie „brak dopasowania” oznacza, że kryterium pozostaje aktywne. Usuń je krzyżykiem albo wybierz **Wyczyść filtry**. Pozostaną zakładka, próg, ustawienia bonusów i wykresu, sortowanie, widok, motyw i ulubieni.
- Zapis jest lokalny dla danego adresu i profilu przeglądarki. Ustawienia analizy korzystają z kluczy `wz2:profile:v1` i `wz2:keepProfile`, widok nadal z `wz-results`. Link z jawnymi filtrami zastępuje lokalny zakres. Przed wysłaniem linku sprawdź kryteria, w tym tekst wyszukiwania w wynikach. Nie wpisuj tam danych prywatnych.

## Uruchomienie lokalne i wcześniejsze próby odbiorcze

Zobacz [plan](ROADMAP-6.x.md), [audyt](AUDIT-6.x.md), [metodykę](METODYKA.md) i [historię](CHANGELOG.md). Do testu lokalnego uruchom w katalogu aplikacji `python -m http.server 3569 --bind 127.0.0.1` i otwórz http://127.0.0.1:3569/. Na Windows z launcherem można użyć `py -m http.server 3569 --bind 127.0.0.1`. Pierwszy start wymaga pobrania WZDB. PWA i kontrola SHA-256 wymagają HTTPS albo localhost. Zwykły HTTP po adresie LAN nie wystarczy do pełnego testu.

Na stronie startowej znajdziesz rankingi, tory i drużyny. Profil zawodnika zawiera formę, progi oraz sekcje szczegółowe w Statystykach. Panel „Informacje o bazie” prowadzi do „Jakości danych”. Otwórz zgłoszenie, aby sprawdzić powód i zapisać status. Zestawienie kompletności oraz porównanie dwóch lokalnych plików nie zmieniają aktywnej bazy. Limit jednego pliku to 64 MiB i 192 MiB po dekompresji. Zalecana aktualna przeglądarka na komputerze z obsługą Web Workers i DecompressionStream. Pliki można wskazać wyłącznie lokalnie. Pamięć statusów, ulubionych i ustawień zależy od profilu przeglądarki oraz adresu witryny. Osobne adresy Preview mają własne dane.

Dodatkowe testy integracyjne korzystają z istniejącego środowiska Linux, Playwright 1.62.0, Chromium w /usr/bin/chromium oraz pary plików z 16.12.2026 (24bd643) poza katalogiem aplikacji. Oczekiwane liczby i przykłady odnoszą się do tej kopii. Nowsze wydanie bazy sprawdzaj osobno. Katalog zrzutów powinien leżeć poza repozytorium i OneDrive.

```sh
python scripts/browser-check.py ../db http://127.0.0.1:3569/
python scripts/check-local-audit.py ../db http://127.0.0.1:3569/
python scripts/check-views.py ../db http://127.0.0.1:3569/ ../zrzuty
```

Historyczne testy poniżej dotyczą katalogu 6.5.1 i wymagają tej samej kopii WZDB. Do pomiaru uruchom 6.5.0 z drugiego katalogu na porcie 3568. Próby aktualizacji same tworzą serwer na wolnym porcie. Używają osobnych profili testowych i lokalnych odpowiedzi zamiast zapisu do źródła.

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
