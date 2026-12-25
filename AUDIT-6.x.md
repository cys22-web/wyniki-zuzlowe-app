# Audyt wyjściowy Wyników Żużlowych · 25 grudnia 2026

**Rekomendacja** — poprawka walidatora nadaje się do przeglądu. Odbiór modernizacji pozostaje otwarty. W trakcie kontroli jedyną gałęzią zdalną była `main`, z 38 commitami i wersją 5.2.2 w `76c5009a8701ce764aaffab419ca287daad020ee`. Zgodne były pakiet, manifest i pamięć podręczna. Brak innych referencji, wcześniejszych PR, artefaktów CI tego commita i lokalnych osieroconych obiektów z 6.0. Nie można potwierdzić zapisania wszystkich wcześniejszych prac. Numer wersji działającej produkcji i demo pozostaje niezweryfikowany.

## Zasięg kontroli i dane

Źródłem jest [repozytorium WZDB](https://github.com/cys22-web/wyniki-zuzlowe-db). Weryfikacja przebiegała na osobnych kopiach. Wszystkie trzy pliki zgadzały się z SHA-256 z odpowiadających im manifestów.

| WZDB | Rekordy | Zawodnicy | Fragmenty | Wydarzenia logiczne | Grupy wielu klas w 2026 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 03.09 · ea44383 | 317 396 | 5 199 | 35 102 | 22 794 | 10 |
| 22.10 · 7ceefef | 320 293 | 5 259 | 35 471 | 22 987 | 11 |
| 16.12 · 24bd643 | 322 509 | 5 389 | 35 889 | 23 199 | 25 |

Najnowsza sprawdzona baza obejmuje 17 sezonów (2010–2026). Datę ma 3021 fragmentów, 1619 wydarzeń logicznych i 22 297 rekordów. Sam sezon 2026 obejmuje 3020 fragmentów, 1618 wydarzeń i 22 287 rekordów, wszystkie datowane. Pozostałe 10 datowanych wyników dotyczy Darwin w 2025 r. Liczby oznaczają przypisania, nie liczbę różnych dni.

Pełny audyt jakości zwrócił 23 675 zgłoszeń (141 HIGH, 23 534 REVIEW), w tym 21 580 brakujących dat, 407 sygnałów dotyczących punktacji i biegów oraz 23 potencjalne duplikaty zawodników. W 2026 r. było 235 zgłoszeń (4 HIGH i 231 REVIEW), w tym 71 dotyczących punktacji i biegów, bez problemów z datami. Są to sygnały do weryfikacji. Nie korygowano wyników. Audyt nie stwierdził rozbieżności sum w sklasyfikowanych meczach. W 808 przypadkach panel nie ustalił podziału zespołów.

### Dlaczego walidator zwrócił 25 zamiast 10

Stary skrypt wymagał dokładnie dziesięciu ciągłych grup fragmentów o tym samym sezonie, lidze, torze, rozgrywkach i rundzie, w których zmieniała się pojemność. Licznik obejmował także poprawnie rozdzielone kategorie. Po rozbudowie archiwum przybyło 15 grup. Weryfikacja tych samych nazw, rund, dat, lig i torów we wrześniowej bazie nie znalazła tych wpisów. Część dodano wstecznie, w tym zawody z maja. Zmiana generatora pomiędzy próbkami dotyczyła metadanych autorstwa. Nie zmieniono w nim reguł grupowania.

| Miejsce | Nowe grupy | Rozgrywki |
| --- | ---: | --- |
| Auburn | 5 | Season Opener I i II, Fast Fridays, Joe Jones Memorial Night I i II |
| Braiła | 3 | IM Rumunii, rundy 1–3 |
| Christchurch | 2 | Battle of the Twins, Dirt Quake |
| Glasgow | 1 | British Youth Championship, runda 6 |
| Liberec | 1 | Puchar Czech |
| Pilzno | 1 | MIM Czech |
| City of Industry | 1 | Connor Penhall Memorial Cup |
| Stanowice | 1 | Turniej Mikołajkowy |

W Stanowicach 06.12.2026 występują dwie klasy, 85–140 ccm (13 uczestników) i 50 ccm (17). Zachować obie karty. W Stralsundzie 04.07 opis zmienił się z rundy 1 na 3 przy zachowaniu klas i podziału 13 fragmentów na 12 wydarzeń. Obie etykiety są dopuszczalne tylko w tej kontroli historycznej.

Commit `3eb3011` zmienia `scripts/verify-wzdb.js`, dodaje `scripts/verify-capacities.js` i `tests/verify-capacities.test.js`. Liczby 10 i 25 są związane z konkretnymi plikami przez SHA-256. Dla każdej wersji sprawdzamy tożsamość i strukturę dziesięciu grup bazowych oraz pełne pokrycie rekordów w każdym sezonie bez luk, nałożeń, cięcia fragmentów i łączenia klas. Kontrole Landshut i Stralsundu są częścią zestawu dziesięciu. Korekta źródłowa jednego z tych przypadków wymaga ponownego przeglądu. Nie zmieniono kodu PWA, danych, identyfikatorów ani API.

## Architektura i znaczenie statystyk 5.2.2

- `index.html`, `style.css`, `app.js` obsługują stronę startową, ostatnie wydarzenia, wyszukiwanie globalne, ulubionych, ostatnich zawodników, profile, filtry kaskadowe, wiele torów, historię toru, wyniki, formę, sezony, progi, porównania, wspólne starty, listy i szczegóły zawodów, panel jakości, CSV, udostępnianie, nawigację, aktualizacje, import, informacje o prawach i instalację. Część funkcji ma wielokrotne definicje. Testować ostatecznie przypisane procedury.
- `app-core.js` przechowuje logikę wyszukiwania, aliasów, metryk, zdarzeń i adresów. Grupuje sąsiednie fragmenty z uwzględnieniem klasy, dat i dowodów struktury drużynowej. Zachowuje historyczne reguły dla braku dat. Wyniki dwudrużynowe i wielodrużynowe wymagają odrębnej obsługi. Klucz wydarzenia uwzględnia sygnaturę i numer wystąpienia. Zmiany kolejności identycznych wpisów wymagają testów odnośników. Zawodnik w adresie i ulubionych korzysta z klucza `players[pid][3]`.
- `seasonStats` pomija rekordy bez sezonu. Średnia punktowa to suma punktów podstawowych podzielona przez liczbę wyników z rozpoznanymi punktami. `playerMetric` agreguje średnią biegową z sum, z bonusami przy poprawnym zapisie, tylko dla punktowanych występów z rozpoznanymi biegami. Przy niepewnym bonusie kod może użyć samej części liczbowej. `formSeries` stosuje punkty bez bonusu. Dla Leszna 20.09.2026 potwierdzono 14+1 i zapis `3,3,3,3,2*`. Otrzymano 15/5 = 3,000 i 14/5 = 2,800. Opisy wymagają rozróżnienia w 6.0.1. Dla syntetycznej próby z zerem, wynikiem pustym i biegiem za 6 punktów sprawdzono 20/3 pkt i 21/10 pkt na bieg z bonusami.
- `parseHeats` liczy zapisy liczbowe i d/u/w/f jako biegi. Gwiazdka oznacza bonus. Pomija m.in. pustą pozycję, minus, ns i t. Nierozpoznane tokeny są zliczane oddzielnie. Specjalne oznaczenia trzeba zachować przy przyszłych rozkładach. Forma obejmuje 5 i 10 startów, odchylenie populacyjne i wykres z wyborem zakresu. Progi rozdzielają więcej, mniej i równo, z opcją doliczenia bonusu.
- WZDB v4 to GZIP z JSON, słownikiem tekstów, tablicą zawodników, wierszami sezonów i indeksem wydarzeń. Wiersz zawiera ID zawodnika w pozycji 0, punkty i biegi w 1–2, pojemność w 12 i opcjonalny numer startowy w 14. Datę podaje indeks wydarzenia w pozycji 4. Import awaryjny czyta XML z ZIP bez uruchamiania makr, kolumny A i Q oraz arkusz Zawodnicy. Sprzeczne daty trafiają do diagnostyki.
- `db-update.js` sprawdza manifest, pobiera plik według skrótu, porównuje SHA-256 przy dostępności Web Crypto i wspiera wycofanie nieudanej aktywacji. IndexedDB używa `wyniki-zuzlowe-v2/kv/customDB`. `localStorage` zachowuje m.in. `wz2:favs` i `wz2:recent`. `sw.js` aktualizuje powłokę, preferuje sieć dla nawigacji, omija cache dla bazy. `data-quality-worker.js` uruchamia `data-quality.js` poza wątkiem interfejsu. Wynik zależy od skrótu i sezonów.

## Bezpieczeństwo i ograniczenia

[Biuletyn Vercel](https://vercel.com/kb/bulletin/security-bulletin-malicious-agent-skills-listed-on-skills-sh) z 21.12.2026 wskazuje na podszywanie się pod popularne umiejętności, źródła surge.sh i repozytoria z końcówką -kit. Znaczenie ma pełne źródło, sama nazwa nie przesądza o zagrożeniu. Odczytano wersję oznaczoną aktualizacją z 21.12. Nie potwierdzono niezależnie [pełnej listy JFrog i aktualizacji](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/).

W dostępnym kodzie i historii aplikacji nie znaleziono śladów instalacji tych umiejętności, podejrzanych plików wykonywalnych, skryptów instalacyjnych ani nieoczekiwanych połączeń. Pakiet aplikacji nie ma zależności npm. Pobieranie WZDB odbywa się z repozytorium bazy przez raw.githubusercontent.com. Osobny workflow generatora pobiera PL2 z Google Drive przez curl i przewiduje gdown 5.2.0 oraz openpyxl 3.1.5. Nie uruchamiano generatora ani nie zmieniano jego konfiguracji.

To ograniczony przegląd. Brakuje historii poleceń poprzedniego środowiska, logów wcześniejszych instalacji, kontroli stacji Windows/WSL oraz źródeł 6.0. Nie da się potwierdzić pełnego bezpieczeństwa. Przy potwierdzeniu źródła z kampanii w Windows/WSL z dostępem do dysku Windows wstrzymać pracę, odizolować urządzenie, unieważnić sesje i zmienić dostępne na nim dane uwierzytelniające z czystego urządzenia. Odtworzyć projekt ze zweryfikowanej kopii.

Do sprawdzenia przy stabilizacji pozostają brak obowiązkowej kontroli skrótu przy niedostępności Web Crypto, usuwanie przez worker wszystkich pozostałych cache tego samego originu, kasowanie lokalnej bazy przed pobraniem przy ręcznym resecie oraz brak gwarancji kompletności punktacji dla nieznanych symboli.

## Testy i odtworzenie

Na Node 24.22.3 przeszło 138/138 testów bazowych i 142/142 po zmianach, wraz z kontrolą statyczną PWA. Stary walidator na grudniowej bazie zgłosił `25 !== 10`, po zmianach wszystkie trzy próby przeszły. Mediana czasu procesu walidacji na wrześniowym pliku wyniosła 3767 ms przed i 2842 ms po zmianie (po trzy uruchomienia, zmienne obciążenie). Nie jest to pomiar przyspieszenia interfejsu. Dla grudniowej bazy przygotowanie modelu i audyt trwały odpowiednio 3,07 i 4,39 s dla całej bazy oraz 0,50 i 0,76 s dla 2026.

W Chromium 156 z Playwright 1.62.0 na localhost sprawdzono syntetyczne 44 rekordy, wyszukiwanie, ulubionych, filtry, dotknięcie punktu wykresu, powrót do profilu z filtrem, panel progów, porównanie 4 i 0 występów, uszkodzony plik i ponowną synchronizację, start offline z IndexedDB oraz zmianę cache 5.2.1 → 5.2.2. Parser odczytał syntetyczne archiwa XLSX/XLSM bez makr i wykrył konflikt dat. Sprawdzono szerokość dokumentu dla pięciu widoków na ośmiu szerokościach podanych w planie, bez przewijania całej strony w poziomie. Na 320 px widać skracanie tekstu. Zarejestrowano 404 dla favicon.ico. W porównaniu wspólne starty poprzedzają historie indywidualne. Brak pełnego odbioru dostępności, obu motywów, natywnej instalacji, urządzeń fizycznych i aktualizacji do 6.x. Testy synchronizacji korzystały z odpowiedzi kontrolowanych lokalnie.

```sh
npm test
npm run build
npm run verify:wzdb -- /path/to/latest.wzdb /path/to/version.json
npm run audit:data-quality -- /path/to/latest.wzdb --summary
```

Dla każdego pomiaru pobrać parę plików z katalogu db tego samego commita. Przywrócenie kodu bazowego w nowym katalogu bez naruszania zmian roboczych umożliwia `git worktree add --detach ../wz-5.2.2 76c5009`. W przypadku braku repozytorium można sklonować zachowany pakiet Git przez `git clone app-5.2.2.bundle wz-5.2.2`. Nie czyścić danych witryny. Kopie WZDB są przeznaczone do odczytu i kontroli. Wycofanie tej gałęzi nie wymaga migracji bazy ani zmiany produkcji.

## Uzupełnienie po odzyskaniu wersji 6.0.0 · 25.12.2026

Powyższy opis dotyczy pierwszego przeglądu 5.2.2 z PR #1. Po odczytaniu historii zadania „Edytuj wyniki-zuzlowe-app” udało się odzyskać kod. W poprzednim środowisku istniała lokalna gałąź modernization/v6 zakończona bf11f0d. Na GitHubie brakowało tych zmian. Z historii zmian plików i zapisanych fragmentów kodu odzyskano aplikację, SVG, konfigurację testów, workflow i scenariusz Chromium. Nowy commit b377c88 ma inną historię. Archiwalnych zrzutów i kompletnego starego katalogu roboczego nie odzyskano.

Wszystkie 13 zasobów zgadza się bajtowo według historycznego wykazu SHA-1 [demo](https://wyniki-zuzlowe-cq3ljyped-cysarzdawid-3470s-projects.vercel.app). Wykaz pochodzi z logu listowania plików Vercel. To kontrola zgodności, bez niezależnej gwarancji pochodzenia. Uruchamiać na b377c88 przez `sha1sum -c docs/demo-6.0.0.sha1`. Przygotowano pełną kopię Git oraz WZDB poza repozytorium. Ostatnie potwierdzenie produkcji w historii wskazuje 76c5009 i dpl_CscZhZVubWJiPtYzcvjVGzwPgXZq. Odczyt aktualnego projektu i obydwu wdrożeń w integracji zwraca 404. Proxy HTTP zwraca 403. Obecnego numeru produkcji nie potwierdzono. GitHub potwierdza powodzenie nowego wdrożenia gałęzi [recovery/6.0.0](https://github.com/cys22-web/wyniki-zuzlowe-app/pull/2).

W historii modernizacji widać npm install w oddzielnym katalogu dla Prettier, PostCSS i Vercel CLI (w logu 69.6.1), curl do repozytorium WZDB, lokalnych serwerów i Vercel. W dostępnym fragmencie brak poleceń instalujących skills.sh, klonujących podejrzane źródła i pobrań wget. Odczytano także wynik wcześniejszej kontroli Windows, której zakres nie obejmował źródeł tej modernizacji. Na obecnej maszynie znaleziono cztery wbudowane SKILL.md, brak historii powłoki z poprzedniego środowiska. W historii Git aplikacji brak podejrzanych instalatorów. Ponownie odczytano biuletyn Vercel z datą aktualizacji 21.12, dostęp do artykułu JFrog zakończył się HTTP 403. Nie można wykluczyć innych źródeł ani potwierdzić bezpieczeństwa poprzedniej maszyny. Bez potwierdzonego śladu kampanii. Do odtworzenia formatowania wykorzystano poza repozytorium Prettier 3.10.3 i PostCSS 8.5.35 z registry.npmjs.org z wyłączonymi skryptami instalacyjnymi. PWA nie wymaga tych pakietów.

Ponowny pomiar na kopii z 16.12 o SHA-256 afe4d33b9a64361db06bfbfd90f7953256fe621cd7838eb9676122da81018586 potwierdził liczby powyżej, w tym 23 199 wydarzeń i 23 675 zgłoszeń. Odtworzono błąd 25 wobec 10 na main. Walidator PR #1 przeszedł. Zaliczone testy bazowe 138, PR #1 142, odzyskana 6.0.0 143, w tym ostatnim przypadku także osobna próba Chromium i kontrola 70 344 unikalnych zapisów biegowych. Nowe zrzuty zapisano poza repozytorium.

## Wynik kontroli na gałęzi 6.5.0

Na tej samej kopii grudniowej rozszerzony zestaw reguł zwraca 47 070 różnych identyfikatorów zgłoszeń. Z tego 141 ma HIGH i 46 929 REVIEW. W obrębie REVIEW znajduje się 19 630 informacji o formacie punktacji. Zgłoszenia obejmują 21 580 brakujących dat, 3434 sygnały dotyczące punktów i biegów oraz 259 powtórzeń zawodnika w obrębie zawodów. Nowe kategorie i poszerzenie kontroli bonusów wyjaśniają wzrost względem 23 675. To samo źródło, różne definicje audytu. Dla 2026 jest 2571 sygnałów, w tym 4 HIGH, bez brakujących dat. Nie znamy liczby rzeczywistych błędów.

Ściślejszy podział na gospodarzy i gości pozostawia w audycie 981 nierozpoznanych meczów zamiast 808. Ograniczenia i interpretację sum opisuje [metodyka](METODYKA.md). Zmiana nie wpływa na zapisane punkty ani indeks wydarzeń. Obie kopie porównane w panelu są używane wyłącznie do odczytu. Nie wdrożono operacji zdalnego zapisu. Statusy lokalne nie stanowią autoryzacji.

Automatyczna synchronizacja od 6.0.1 wymaga sprawdzenia SHA-256. Wymuszenie pobrania zachowuje ostatnią poprawną kopię do chwili pomyślnego przejścia kontroli. Service worker sprząta wcześniejsze pamięci o prefiksie wz-v. Osobne adresy Preview nie współdzielą lokalnego magazynu. W Chromium na jednym lokalnym adresie potwierdzono przejścia między każdą parą kolejnych wersji od 6.0.0 do 6.5.0 i bezpośrednio do 6.5.0 z 5.2.2 i 6.0.0. Sprawdzono preferencje, ulubionych, niepełną odpowiedź, zachowanie starej kopii, ponowienie i ponowny start offline. Źródłem odpowiedzi był lokalny serwer testowy.
