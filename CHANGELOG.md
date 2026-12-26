# Historia zmian

## 6.6.1 · wersja testowa

- Wspólny zakres rankingu, profilu i porównania. Zachowano niezależny wybór ostatnich N wyników obu osób.
- Adresy porównań z kluczami WZDB, przywracanie historii i widoczna informacja o błędach lub braku dopasowania.
- Otwarty zakres słownika geo-9, pomijanie pustych sezonów w imporcie i neutralna nazwa automatycznej bazy.
- Osobne kontrole uniwersalne i historyczne WZDB v4 oraz testy aktualizacji PWA, zmiany sezonu i rosnącej bazy.

## Niewydane · etap 0 serii 6.x

- Walidator WZDB kontroluje dziesięć historycznych grup i rozdzielenie klas w każdym sezonie. Liczby grup dla dwóch udokumentowanych plików sprawdza według SHA-256.
- Dodano cztery testy regresji, raport audytu i plan kontynuacji.
- Kod uruchamiany przez przeglądarkę, format danych i wersja PWA pozostają bez zmian.

## 5.2.2 · 76c5009

- Wersja wyjściowa repozytorium z informacjami o twórcach i prawach do bazy.

## 6.0.0 · b377c88
Odzyskanie demonstracji, sprawdzenie plików, motywy, cztery zakładki, porównania i indeksy.

## 6.0.1 · stabilizacja
Zachowano ID, reguły scalania, adresy i obliczenia. Włączono walidator z PR #1 po przeglądzie. Ujednolicono pisownię filtrów bez utraty znaków narodowych. Na kartach pojawiła się klasa. Statystyki kariery wyprzedzają wspólne starty, na torze pierwsze są obie historie. Rozróżniono bonusy. Poprawiono wygląd, przejście z progów do zawodów i ponowne pobieranie bez utraty starej bazy. Pobieranie wymaga Web Crypto na HTTPS lub localhost.

## 6.1.0 · Forma i regularność zawodnika

Wspólne statystyki, rozkłady, kwartyle, okresy 3/5/10/15/20 i cały zakres, tabela sezonów, progi oraz dom i wyjazd. Definicje i ograniczenia prób w METODYKA.md. Nie utożsamiamy każdego wyniku 3 z wygraną w nietypowych systemach.

Zaliczone testy Node.js (153), walidacja WZDB oraz scenariusz Chromium. Pomiar pojedynczej próby w ms (zmienne obciążenie)

    ready ms 2469.3000000000466 23199
    search 112.79999999993015
    profile 155.59999999997672
    filter 34.40000000002328
    compare 168.70000000006985

## 6.2.0 · Analiza torów

Sortowanie, filtry próby i okresu, pełne wyniki, forma, rozgrywki, progi i porównania. Zachowano warianty nazw oraz odrębne formaty zawodów. Kraj wyłącznie tam, gdzie pole źródłowe pozwala go wskazać.

Zaliczone testy Node.js (154), walidacja WZDB oraz scenariusz Chromium. Pomiar pojedynczej próby w ms (zmienne obciążenie)

    ready ms 4285.400000000023 23199
    search 140.70000000006985
    profile 210.70000000006985
    filter 68.90000000002328
    compare 354.5999999999767

## 6.3.0 · Rankingi zawodników

Dwanaście miar, okresy formy, kontrola dat, narodowość, wiek w dniu zawodów, minima, remisy i powrót z profilu. Obliczenia w partiach, do czterech lokalnych zestawów wyników. Po próbie Chromium poprawiono inicjalizację modułu i usunięto konflikt nazw w obliczeniach.

Zaliczone testy Node.js (156), walidacja WZDB oraz scenariusz Chromium. Pomiar pojedynczej próby w ms (zmienne obciążenie)

    ready ms 4785 23199
    search 99.5
    profile 145.39999999990687
    filter 52.300000000046566
    compare 416.39999999990687

## 6.4.0 · Profile torów i drużyn

Tory i drużyny w wyszukiwarce, historia, filtry, zawodnicy, sezony, bilanse i rankingi. Zachowano klasy i oryginalne nazwy. Bilans dotyczy wyłącznie czytelnych wyników dwudrużynowych. Brak automatycznego łączenia dawnych nazw bez dowodów.

Zaliczone testy Node.js (157), walidacja WZDB oraz scenariusz Chromium. Pomiar pojedynczej próby w ms (zmienne obciążenie)

    ready ms 8504 23199
    search 135.20000000018626
    profile 192.5999999998603
    filter 84.9000000001397
    compare 451.10000000009313

## 6.5.0 · Audyt jakości i porównanie WZDB

Lokalne statusy z historią, powtórzenia, bonusy, luki rund i sezonów, kompletność, porównanie plików w Web Workerze oraz CSV. Zaostrzono klasyfikację gospodarzy i gości przy brakach, rozdzielono minitory w porównaniach. Bez zmian źródłowej bazy i bez automatycznych korekt. W kopii grudniowej jest 47 070 sygnałów, w tym 19 630 informacji o formacie punktacji. Zaliczone testy aktualizacji, pracy offline, odczytu syntetycznych arkuszy oraz historii po przeładowaniu.

Zaliczone testy Node.js (164), walidacja WZDB oraz scenariusz Chromium. Pomiar pojedynczej próby w ms (zmienne obciążenie)

    ready ms 5498.799999999814 23199
    search 185.9000000001397
    profile 134.9000000001397
    filter 67.70000000018626
    compare 339.0999999998603

## 6.5.1 · Wyniki i zapamiętywanie filtrów

- Trzy widoki wyników zawodnika. Nowy domyślny widok szczegółowy zwarty pokazuje biegi, miejsce w finale, numer startowy, etap, klasy, drużyny i średnią bez powtarzania nagłówka. Pełne wyniki zawodów otwiera strzałka. Aplikacja respektuje wcześniejszy wybór użytkownika.
- W menu Więcej można wyłączyć przenoszenie ustawień między zawodnikami. Zapis obejmuje zakładkę, próg i bonusy, wykres formy, sortowanie, tory i pozostałe kryteria. Dodano przedziały dat i sezonów, rodzaj oraz klasę. Wartości bez dopasowania pozostają widoczne. Link z własnym zakresem ma pierwszeństwo.
- Kolejne partie wyników są dopisywane bez odtwarzania poprzednich. Ładowanie zasobów offline obejmuje nowy moduł profilu. Brak zmian formatu WZDB, identyfikatorów i wzorów statystycznych.
- 177 testów Node.js, w tym 13 nowych. Scenariusze Chromium obejmują zmianę zawodnika, instalację aktualizacji z 5.2.2 i 6.5.0, ponowne uruchomienie offline, awarię pobierania bazy i odtworzenie ustawień. Procedura odbioru i wycofania w README.

## 6.5.2 · Aktywność zawodników i porównanie WZDB

- Dodano klasyfikacje liczby zawodów, różnych torów i rozpoznanych krajów z wyborem roku, zakresu lat lub całej kariery. Domyślnie wystarcza jeden udział. Dotychczasowe Starty zachowują znaczenie wierszy zawodnika.
- Liczby otwierają wykazy z przejściem do zawodów. Braki lokalizacji są widoczne w podsumowaniu i osobnych grupach. Słownik GeoNames działa offline. Powrót do zestawienia zachowuje filtry, wybraną miarę, rozwinięte strony i przewinięcie.
- Przy powtarzających się wydarzeniach porównywarka wykrywa zmianę samych zespołów lub przypisania strony uczestnika. Zachowano grupowe ostrzeżenie do ręcznej weryfikacji, szczegóły dla jednoznacznych wydarzeń i CSV.
- Zaktualizowano powłokę PWA, manifest i kontrolę kompilacji. Bez migracji WZDB, profili i lokalnych zapisów użytkowników.

## 6.5.3 · Lokalizacje torów w rankingu krajów

- Berwick jest rozpoznawany jako Berwick-upon-Tweed w Wielkiej Brytanii, a Gillman jako tor w Australii Południowej. Uzupełniono dodatkowe lokalizacje i warianty pisowni, m.in. dla Gorzowa, Middlesbrough, Holstebro, Norrköping i Žarnovicy.
- Zaktualizowano słownik offline do geo-2. W sprawdzonej kopii WZDB 94 dodatkowe etykiety otrzymały kraj. Pokrycie udziałów wzrosło z 78,85% do 92,74%. Przy wieloznaczności układ rankingu nadal wskazuje braki.
- Zmieniono numer wersji powłoki PWA i sprawdzono aktualizację z 6.5.2, ponowny start offline oraz zachowanie ustawień.

## 6.5.4 · Ipswich i Newcastle

- Słownik geo-3 rozróżnia tory w Wielkiej Brytanii i Australii. Obsługuje też wariant Ipswich (AUS). Bez jednoznacznego wskazania zachowuje brak dopasowania.
- W kopii WZDB z 16.12.2026 dopasowano 504 zawody i 7008 udziałów. Pokrycie krajów wzrosło z 92,74% do 94,91%. Pozostało 125 nazw i dwa oznaczenia braków.
- Oryginalne dane, filtry źródłowe i format WZDB pozostały bez zmian.

## 6.5.5 · Kraje dziesięciu torów

- Słownik geo-4 uwzględnia 10 potwierdzonych torów w siedmiu krajach. Dwanaście zapisów z WZDB obejmuje po dwie pisownie Moorwinkelsdamm oraz Lamothe-Landerron.
- W kopii WZDB z 16.12.2026 przypisano kraj do kolejnych 887 zawodów i 10 936 udziałów. Pokrycie wzrosło z 94,91% do 98,31%. Pozostało 113 nazw i dwa oznaczenia braku nazwy.

## 6.5.6 · Uzupełnienie krajów torów

- Słownik geo-5 obsługuje 20 zapisów dla 19 potwierdzonych nazw w siedmiu krajach. Lubbenau i Lübbenau mają wspólny wpis. Dodano aliasy Grudziądza, Bielfeld, Osnabrucku i Luedinghausen.
- W kopii WZDB z 16.12.2026 dopasowano 217 zawodów i 2 227 udziałów. Pokrycie wzrosło z 98,31% do 99,00% po zaokrągleniu. Pozostały 93 nazwy oraz dwa oznaczenia braku nazwy.

## 6.5.7 · Kolejne potwierdzone kraje i warianty pisowni

- Słownik geo-6 uwzględnia kraje 20 nazw z zestawienia 6.5.6, osiem poprawek pisowni i odpowiadające im zapisy. W rankingu Zweibruecken i Zweibrücken mają wspólny wpis. Dodano RPA.
- W kopii WZDB z 16.12.2026 dopasowano 30 zapisów źródłowych w 180 zawodach i 2 001 udziałach. Pokrycie krajów wzrosło z 99,00% do 99,62%. Pozostały 63 nazwy oraz dwa oznaczenia braku nazwy.

## 6.5.8 · Masarna i trzy przypisania krajów

- Słownik geo-7 łączy nazwę toru Masarna z Avestą w Szwecji. Przypisano Queensland do Australii, Kent do Wielkiej Brytanii i Niskę do Niemiec. Filtry źródłowe i dane zawodów pozostały bez zmian.
- W kopii WZDB z 16.12.2026 dopasowano 11 zawodów i 102 udziały. Pokrycie wzrosło z 99,62% do 99,65%. Pozostało 59 nazw oraz dwa oznaczenia braku nazwy.

## 6.5.9 · Kraje dla wszystkich nazw w sprawdzonej kopii WZDB

- Słownik geo-8 obejmuje 59 kolejnych nazw w 21 krajach. Dodano 44 wpisy, w tym pierwszy w Kanadzie, i 15 wariantów istniejących nazw.
- Oznaczenie „#N/A” przestało zwiększać liczbę torów. Udziały zawodników zachowano.
- W kopii WZDB z 16.12.2026 dopasowano 104 zawody i 988 udziałów. Pokrycie wzrosło z 99,65% do 99,96%. Jedynymi brakami są „?” i „#N/A” w 13 zawodach.

## 6.6.0 · Rankingi według lokalizacji

- Dodano filtr kraju rozegrania zawodów i wyszukiwanie torów po wariantach nazw.
- Link do rankingu zachowuje klasyfikację i aktywne filtry.
- Raport braków lokalizacji w Jakości danych prowadzi do wyników zawodów i umożliwia eksport CSV.
- Zweryfikowano aktualizację PWA z 5.2.2 i 6.5.9, w tym zachowanie zapisanej bazy, ustawień i działanie offline.
