# Obliczenia 6.x

Indeksy i filtry zachowują kolejność sezonu, znanej daty i wiersza WZDB. Gdy brakuje daty, kolejność źródłowa jest przybliżeniem. Wszystkie zakresy dotyczą aktywnych filtrów. N ostatnich wyników porównujemy z bezpośrednio poprzedzającymi N, jeśli są dostępne. W całym zakresie nie wyznaczamy zmiany. Wyniki historyczne nie przewidują przyszłych.

- Start oznacza wiersz zawodnika. Średnia punktowa, kwartyle, skrajne wartości i odchylenie populacyjne (dzielnik N) dotyczą rozpoznanej podstawowej części punktów, w tym zera. Kwartyle interpolujemy na indeksie (N−1)q. Sumy i średnie pokazują dostępne informacje, brak oznaczamy kreską. Kontynuujemy interpretację liczbowego początku niejednoznacznych wyników z 5.2.2.
- Średnia biegowa z bonusami sumuje punkty i rozpoznane bonusy tylko dla wyników z częścią liczbową i rozpoznanymi biegami, dzieląc przez liczbę tych biegów. Niepewny bonus nie powiększa licznika. Lista i wykres sezonowy zachowują tę definicję. Wykres formy bez bonusu dzieli samą podstawę przez rozpoznane biegi pojedynczego wyniku. Progi stosują wybrany tryb punktów i dotychczasowe zasady analyzeThreshold.
- Tabele rozszerzone bez bonusu wymagają pełnej zgodności sumy i gwiazdek z biegami. Pokazujemy sumę podstaw przez sumę biegów z tej próby. W obu średnich nie uśredniamy średnich. Różne próby mogą dawać różne wyniki. Średnie biegowe prezentujemy do 3 miejsc, pozostałe średnie i kwartyle do 2, procenty do 1. Porównania wykonujemy przed zaokrągleniem.
- W rozkładzie każdy rozpoznany przejazd ma osobny wynik liczbowy lub kod d, u, w, f. Pomijamy m.in. ns, t i puste pozycje. Nierozpoznane tokeny są wymieniane osobno. Trójka jest miarą zwycięstwa tylko przy typowej skali. Do skuteczności i kompletów dopuszczamy występy z co najmniej jednym biegiem, zgodnymi punktami i bonusami, bez nieznanych tokenów ani wartości spoza całkowitych 0–3. Komplet to same trójki. Nie wnioskujemy o zwycięstwie na podstawie innej skali. WZDB nie gwarantuje identyfikacji regulaminu, dlatego wskaźnik opisujemy jako trójki. Odsetki dzielimy odpowiednio przez liczbę rozpoznanych biegów, biegów zgodnych lub zgodnych występów.
- Dom i wyjazd pochodzą z klasyfikacji składu konkretnego meczu, bez stałej przynależności do klubu. Pomijamy brak przypisania. Próg równy wynikowi ma osobną kategorię.

## Tory
Nazwa toru pozostaje źródłowa. W zestawieniu odróżniamy miniżużel, longtrack, grasstrack i galę lodową według pola ligi. Nie rozszerzamy słownika aliasów. Jeżeli ten sam zapis źródłowy oznacza różne obiekty i nie ma ich identyfikatora, rozróżnienie wymaga uzupełnienia źródła. Kraj w filtrach to wyłącznie nazwa kraju rozpoznana w polu ligi, nie dowód położenia toru. Pięć startów to granica ostrzeżenia o małej próbie, bez gwarancji reprezentatywności.

## Rankingi
Klasyfikacja następuje po filtrach dat, zawodów i osób. Progi dotyczą całej wybranej próby, forma wymaga N ostatnich wyników z punktami. Zmiana sezonów działa jako przedział domknięty. Dla wieku do 21 włącznie i od 22 lat sprawdzamy pełne daty, bez szacowania. Oznaczamy datę starszą niż 365 dni lub brak daty mogący zmienić kolejność. Odchylenie porządkujemy rosnąco dla minimum dwóch liczbowych startów. Miejsca ex aequo według wyświetlanej precyzji (1, 1, 3), pozostałe działania na wartościach przed zaokrągleniem. Zestawienia są lokalne i wygasają po zmianie bazy.

## Zespoły i obiekty
Profile korzystają z nazw źródłowych. Wyszukiwarka zachowuje dotychczasowe aliasy, ale zestawienie nie utożsamia różnych nazw sponsorskich, rezerw ani juniorów. Zmiana nazwy może więc rozdzielać historię. Propozycje aliasów pozostają w panelu jakości.

Każde logiczne wydarzenie liczymy raz. Do bilansu wchodzą tylko dwie różne strony i pełny wynik liczbowy. Wynik prezentujemy z perspektywy wybranego zespołu. Zawody wielodrużynowe pozostają w historii bez tworzenia fikcyjnych par. Przypisanie startu wymaga kompletnej punktacji zawodników oraz rozpoznanego podziału w dotychczasowym klasyfikatorze meczu. Nie wnioskujemy o członkostwie poza danym występem. Brak wskazania wśród zawodników nie przesądza o braku udziału.

## Doprecyzowanie klasyfikacji meczów od 6.5.0

Dla sumy drużyny pomijamy jawne oznaczenia braku startu i zastępstwa (NS, Z/Z, ZZ, R/R i „zastępstwo zawodnika”). Nie zapisujemy zawodnikowi zera. Pusty, niejednoznaczny lub nieznany zapis powoduje odrzucenie podziału gospodarze–goście. Oryginalny wiersz pozostaje widoczny. Weryfikacja 16.12 dała 11 557 rozpoznanych podziałów na 12 542 prób w walidatorze fragmentów, wcześniej 11 730. Próg 90% i klucze wydarzeń zachowano. W profilu składu dodatkowo wymagamy pełnych liczbowych wyników. Gdy granica podziału jest wyliczana z wyniku meczu, zgodność sumy jest warunkiem podziału. Samo zero rozbieżności nie dowodzi niezależnie poprawności protokołu.

## Jakość i porównanie WZDB

- Raport obejmuje wskazany sezon albo całość. Zestawienie kompletności działa na całym indeksie wydarzeń niezależnie od filtrów zgłoszeń. Miesiąc bez daty jest nieustalony. Brak zawodów z konkretnego miesiąca bez kalendarza może oznaczać zwykłą przerwę. Nie przyjmujemy całorocznego rozkładu.
- Weryfikujemy luki między rozpoznanymi numerami rund tej samej serii i klasy. W całej bazie szukamy także sezonu bez zawodów danej serii pomiędzy dwoma sezonami z wpisami oraz spadku poniżej połowy przy co najmniej 10 zawodach rok wcześniej. Zmiana regulaminu, nazwy lub sezon w toku może wyjaśnić zmianę. Dwa podobne wydarzenia na tym samym torze i w tej samej klasie, dacie i typie są wskazywane przy stosunku części wspólnej uczestników do sumy zbiorów co najmniej 0,75.
- HIGH i REVIEW to priorytety automatycznej weryfikacji. W REVIEW mieszczą się też informacje o formacie punktacji. Decyzję „Potwierdzony” podejmuje człowiek. Numer zgłoszenia wynika z cech zgłoszenia, zdarzenia, klucza zawodnika i kolejności identycznych wystąpień. Przesunięcie numeru wiersza samo w sobie nie usuwa statusu. Zmiana treści zgłoszenia, klucza lub kolejności nierozróżnialnych kopii może wymagać ponownej weryfikacji. Historia pozostaje lokalna. Przed usunięciem danych witryny wyeksportuj raport. Eksport dotyczy bieżących, odfiltrowanych zgłoszeń.
- Porównanie dwóch plików WZDB v4 dopasowuje profile po kluczu, a wydarzenia po sezonie, torze, lidze, rozgrywkach, rundzie, klasie, stronach i typie. Daty, wyniki, numery startowe i rozpoznane strony mogą się zmieniać bez przesunięcia dopasowania. Zmiana samego klucza może dać parę usunięcie–dodanie. Przy powtórzeniach porównujemy grupy i zaznaczamy niejednoznaczność. Pełny raport różnic jest w CSV. Podgląd obejmuje do 30 pozycji. Kolumna loss sygnalizuje opróżnienie wartości lub usunięcie, bez przesądzania, która wersja była poprawna.
- CSV jest przeznaczony do kontroli. Numery wierszy to indeksy WZDB w sezonie od zera. Nie są to numery arkusza PL2. Wartości mogące uruchomić formuły otrzymują apostrof. Nie znaleziono zatwierdzonego schematu zapisu korekt do PL2 ani pliku referencyjnego audytu zewnętrznego. Nie pobieramy kalendarzy z innych witryn i nie zmieniamy źródeł.

## Aktywność zawodników od 6.5.2

**Zawody** liczą obecność profilu w logicznym wydarzeniu. Po scaleniu fragmentów przez aplikację identyfikuje je para sezon i indeks wydarzenia w tej bazie. Kilka wpisów jednego pid zwiększa licznik tylko raz. Dwa wydarzenia, które indeks rozróżnia pomimo zgodnej daty i opisu, nadal dają dwa udziały. Wpis może dokumentować samo zgłoszenie. Nie da się na tej podstawie potwierdzić wyjazdu na tor. Zero punktów, brak biegów i nieczytelny zapis pozostawiają udział. Starty w statystykach nadal oznaczają wiersze.

**Okres i osoba.** Rok dotyczy sezonu. Zakres lat jest domknięty. Brak daty nie ogranicza zwykłego rankingu. Typ, tor źródłowy, rozgrywki, liga i kraj rozgrywek działają jak w rankingu statystycznym. Następnie sprawdzamy narodowość i ewentualny wiek profilu w dniu imprezy. Braki wieku raportujemy w udziałach. „Ostatni start od” sprawdza ostatnią znaną datę po filtrach i zachowuje wszystkie wcześniejsze udziały kwalifikującej się osoby. Gdy nie ma daty potwierdzającej spełnienie warunku, a niedatowany udział mógłby go spełnić, pokazujemy liczbę wykluczonych osób. Minimum dotyczy zawodów w zakresie.

**Różne tory.** Jednostką jest nazwa obiektu po normalizacji przez `CORE.canonicalTrackKey` oraz jawnych odpowiednikach w `locations.js`. Na przykład Praha i Praga dają jedną pozycję. Nie ma łączenia przez podobieństwo. Zachowujemy osobno jawny dopisek minitor i osobne nazwy obiektów. Dla Torunia, Bydgoszczy, Częstochowy, Gdańska i Rybnika stosujemy rozróżnienie minitoru z oznaczenia miniżużla używanego przez aplikację. Dla pozostałych sam dopisek dyscypliny ze starego `Stats.trackKey` nie tworzy nowego obiektu. Kryterium filtra Tor nadal odwołuje się do źródłowego zestawienia z dyscypliną. Różnych obiektów zapisanych identycznie bez rozróżniających metadanych nie da się wiarygodnie oddzielić. Nazwany tor bez mapowania kraju może zwiększyć liczbę torów. Puste pola, oznaczenia braku danych i kolizje odrębnych lokalizacji słownika trafiają do braków.

**Różne kraje.** WZDB v4 nie podaje zweryfikowanego kraju obiektu. Używamy lokalnego słownika lokalizacji `geo-9` od sezonu 2010. Brak daty końcowej oznacza dalszą ważność. Jawna granica końcowa jest włączna. Przy rozbieżnych wskazaniach lub bez rozpoznania pokazujemy „Kraj nieustalony”. Narodowość zawodnika nie rozstrzyga lokalizacji. Wyjątek dotyczący danych rozgrywek i gospodarzy opisano poniżej. Lista krajów obejmuje rozpoznaną część historii. Grupy braków są dostępne po kliknięciu liczby, także zera. W całym okresie każda jednostka liczy się raz. Suma udziałów w grupach z brakami odpowiada liczbie zawodów zawodnika.

### Filtrowanie lokalizacji w rankingach

Od 6.6.0 **Kraj rozegrania zawodów** korzysta z rozpoznanej lokalizacji toru. **Kraj rozgrywek** korzysta z oznaczenia w WZDB. Gdy wybierzesz oba filtry, zawody muszą spełnić oba kryteria. Filtr **Rozpoznany tor** obejmuje potwierdzone warianty nazw przypisane do tego samego obiektu. Filtr **Tor w danych źródłowych** pozwala zawęzić ranking do pojedynczego zapisu. Braki lokalizacji są widoczne w Jakości danych dla całej wczytanej bazy.

### Źródło lokalizacji i ograniczenia

Głównym źródłem przypisań miejscowość–państwo jest [GeoNames](https://www.geonames.org/) na licencji [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Wybrano część rekordów z pliku cities500.json dystrybucji [geonamescache 3.0.2](https://pypi.org/project/geonamescache/3.0.2/). Nazwy i państwa dostosowano do polskiego interfejsu. Każdy identyfikator liczbowy w tabeli locations.js jest identyfikatorem GeoNames. Rekord można sprawdzić pod adresem `https://www.geonames.org/ID/`, zastępując ID liczbą z tabeli. Słownik zawiera 430 wpisów dla 428 etykiet w 29 krajach oraz jawne aliasy. Identyfikatory tekstowe dla Gillman (SA 5013), Neerabup (WA 6031) i Undera (VIC 3629) pochodzą z [Australian Postcodes](https://github.com/matthewproctor/australianpostcodes/blob/6d2648785d9829ee796dd462ce7ab97d91e380bd/australian_postcodes.csv).

**Potwierdzone tory.** Identyfikatory z prefiksem `WZ-` oznaczają przypisania potwierdzone przez użytkownika dla tej bazy. W wersji 6.5.5 dodano Fjelsted (Dania), Thurrock (Wielka Brytania), Terenzano (Włochy), Auburn i City of Industry (USA), Wolfslake, Moorwinkelsdamm i Dohren (Niemcy), Elgane (Norwegia) oraz Lamothe-Landerron (Francja). Obowiązują także podczas zawodów międzynarodowych i miniżużla. Wariant Moorwinkelsdam ma jawny alias, a spację i łącznik w Lamothe-Landerron zrównuje normalizacja nazwy.

W wersji 6.5.6 dodano Stanowice, Skorzęcin i Kostrzyn (Polska), Diedenbergen, Neuenknick, Geising, Hertingen, Lübbenau i Freital (Niemcy), Albury-Wodonga (Australia), Balkbrug (Holandia), Mjosa (Norwegia), Lejonen i Visby (Szwecja) oraz Tayac (Francja). Potwierdzenie kraju dla Lejonen nie rozstrzyga tożsamości stadionu. Zachowujemy osobną nazwę. Normalizacja łączy Lubbenau i Lübbenau. Jawne aliasy łączą zapisy Grudziądza, Bielfeld, Osnabrucku i Luedinghausen odpowiednio z Grudziądzem, Bielefeld, Osnabrück i Lüdinghausen.

W wersji 6.5.7 przypisano Natschbach i St. Johann do Austrii, Fladbro do Danii, Ussuryjsk do Rosji, Kuusankoski do Finlandii, Miramont i Saint Macaire do Francji, North Brisbane, Brandon, Bowen i Nepean do Australii, Mulmshorn, Pfaffenhofen i Zweibruecken do Niemiec, Woźniesieńsk do Ukrainy, Santa Maria, Greene i Tennessee do USA, Swingfield do Wielkiej Brytanii, Forus i Riska do Norwegii oraz Walkerville do RPA. Miramont zachowuje własną nazwę. Zweibruecken wskazuje na istniejący wpis Zweibrücken.

Potwierdzone warianty Freitel, Natsbach, Częstochwa, Ostrów Wlpk., Heuseden-Zolder, Teeneesse, Napean i St. Macaire wskazują odpowiednio na Freital, Natschbach, Częstochowę, Ostrów Wielkopolski, Heusden-Zolder, Tennessee, Nepean oraz Saint Macaire. Obie pisownie Heusden-Zolder mają wspólny wpis Zolder w słowniku.

W 6.5.8 zapis Masarna w polu toru wskazuje na Avestę w Szwecji. Nazwa drużyny w polu gospodarza lub gościa nie uruchamia tego dopasowania. Queensland (Australia), Kent (Wielka Brytania) i Niska (Niemcy) zachowują własne etykiety. Przy tych trzech nazwach potwierdzono kraj, bez przypisania do innego stadionu.

W 6.5.9 dodano 44 wpisy i 15 odpowiedników dla 59 nazw z potwierdzonym krajem. Warianty pisowni, odmiany i nazwy historyczne mają jawne powiązania w `locations.js`. Na przykład Kothla Nomme i Kohtla Nymme prowadzą do Kohtla-Nõmme, a Czerwonogród i Szeptycki do Chervonohradu. Są to przypisania na potrzeby rankingu. Zachowujemy oryginalne nazwy w wynikach i filtrach. „?” i „#N/A” oznaczają brak nazwy. Dla takich wydarzeń kraj pozostaje nieustalony niezależnie od rozgrywek.

**Ipswich i Newcastle.** Wyłącznie dla tych nazw wybieramy pomiędzy dwiema lokalizacjami w słowniku. Pole Kraj / liga o wartości Wielka Brytania, Championship, Premiership lub National League wskazuje na Wielką Brytanię. Wartość Australia wskazuje na Australię. Uznajemy też dopiski (GBR), (AUS) i (Australia) w nazwie toru. W sparingu wymagamy zgodności nazwy toru i gospodarza (Ipswich Witches albo Newcastle Diamonds), a w miniżużlu rozpoznajemy dokładny tytuł British Youth Championship. Bez wskazania lub przy konflikcie krajów nie doliczamy ani toru, ani kraju. Oddzielne oznaczenia GBR i AUS zapobiegają łączeniu torów o tej samej nazwie. Newcastle upon Tyne odpowiada Newcastle (GBR).

GeoNames potwierdza położenie miejscowości. Nie jest rejestrem stadionów ani historycznych kalendarzy. Dopasowanie nazwy stanowi przybliżenie lokalizacji obiektu. Słownik jest częściowy, a miasta o identycznych nazwach i dawne oznaczenia wymagają dalszej weryfikacji. Zmiana słownika wymaga aktualizacji jego wersji i testów. W aplikacji nie ma zapytań sieciowych o lokalizację.

### Porównanie WZDB

Przy wielu wydarzeniach o wspólnym kluczu grupy porównanie obejmuje także tabelę zespołów i stronę każdego uczestnika w jego własnym wierszu. Różnica wywołuje pojedynczy komunikat „Niejednoznaczne wydarzenia · weryfikacja”. Sprawdzenie należy do użytkownika. Nie tworzono automatycznych par i nie zmieniono formatu CSV.

## Przenoszenie zakresu od 6.6.1

| Źródło | Profil i porównanie |
| --- | --- |
| Aktywność, span=year | season z year |
| Aktywność, span=range | fromSeason i toSeason z first i last, każda granica opcjonalna |
| Aktywność, span=career | bez ograniczeń lat |
| Statystyki | fromSeason i toSeason z aktywnych from i to |
| country i league | kraj rozgrywek według Stats.country i etykieta ligi |
| venueCountry i venueTrack | kraj rozegrania i identyfikator WZLocations.resolve |
| track w rankingu | rawTrack według Stats.trackKey z rozróżnieniem dyscypliny |
| track lub trackItem w profilu | pojedyncza nazwa źródłowa lub lista uwzględniana albo wykluczana |
| type, competition, age | raceType, competition, age w dniu zawodów |
| Forma, period | lastN osobno dla każdego zawodnika |

Minima, narodowość, metryka, kolejność i granica ostatniego startu dotyczą kwalifikacji do rankingu. Liczba wydarzeń zlicza udział w każdym logicznym wydarzeniu raz. Liczba startów zlicza wszystkie dopasowane wiersze. Dwa wiersze tej samej osoby w jednych zawodach dają dwa starty i jeden udział. Wiek wymaga pełnej daty urodzenia i wydarzenia. Filtry dat, sezonów, klasy, rodziny ligi, dom/wyjazd, tekstu i torów stosujemy przed wyborem N występów. Reguły punktów, bonusów, średnich, klasyfikacji składu i mergeAdjacentEvents pozostają bez zmian.

Profil otwarty z rankingu ma tymczasowy zakres. Jawny link wygrywa z ustawieniami odbiorcy, także dla całej kariery oznaczonej scope=explicit. Dawny adres z samym player nadal korzysta z preferencji. W porównaniu view=compare pola cmp.a i cmp.b oznaczają stabilne klucze WZDB, pozostałe pola cmp.* opisują ograniczenia. Wielokrotne cmp.trackItem pozwala zachować przecinki. W rankingu nadal obowiązuje rank.*. Brak opcji nie rozszerza zakresu, a odwrócone granice wymagają korekty. Po zmianie danych identyczny adres może pokazać inne wyniki.
