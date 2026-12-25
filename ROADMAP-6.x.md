# Wyniki Żużlowe 6.x

## Punkt wznowienia

Odzyskano 13/13 zasobów 6.0.0 w b377c88 (PR #2). Zobacz końcowe uzupełnienie [audytu](AUDIT-6.x.md).

| Etap | Stan | Zakres i kryterium odbioru |
| --- | --- | --- |
| 0 | Odzyskano kod | Otwarta weryfikacja produkcji, pełnej listy JFrog i dawnych środowisk. |
| I · 6.0.1 | Do przeglądu | Zweryfikować oba motywy i ustawienia, zagęścić filtry, opisać bonusy, klasy i rundy. Na torze najpierw obie historie indywidualne. W karierze najpierw podsumowanie. Potwierdzić aktualizację i pracę offline. |
| II · 6.1.0 | Do przeglądu | Wspólny silnik statystyk. Rozkład biegów i wyników, kwartyle, odchylenie populacyjne, regularność według liczby biegów, ostatnie 3/5/10/15/20 i zakres filtrów, porównanie okresów i sezonów, progi. Dom i wyjazd tylko przy wiarygodnym przypisaniu. |
| III · 6.2.0 | Do przeglądu | Sortowalne tory, kraje, okresy, rozgrywki, minimalna próba, pełna historia, forma i porównanie obu zawodników na torze. Oddzielić różne obiekty i minitory. |
| IV · 6.3.0 | Do przeglądu | Rankingi dynamiczne, remisy, minimalna próba, aktualność formy, osobne kraj rozgrywek i narodowość, wiarygodny wiek. Powrót z profilu zachowuje filtry i przewinięcie. |
| V · 6.4.0 | Do przeglądu | Profile torów i drużyn, sezony, mecze, zawodnicy, statystyki. Zachować zawody wielodrużynowe i historyczne nazwy. Wyszukiwarka globalna i kompaktowa nawigacja. |
| VI · 6.5.0 | Do przeglądu | Duplikaty, punktacja, tożsamość, daty, kategorie, aliasy, kompletność i porównanie WZDB. Lokalne statusy z historią, pewność i uzasadnienie, eksport propozycji korekt. Bez zapisu do PL2 i produkcji. |
| 6.5.1 | Do odbioru | Trzy widoki wyników, wspólne filtry analizy, priorytet linków i próby aktualizacji z 5.2.2 i 6.5.0. |

## Jak kontynuować

1. Zweryfikować bieżące wdrożenie produkcyjne w panelu Vercel oraz fizyczne urządzenia.
2. Odtworzyć osobny katalog przez `git worktree add --detach ../wz-600 b377c88`.
3. Uruchomić testy wyjściowe 6.0 i powtórzyć audyt na bieżącym WZDB po sprawdzeniu SHA-256. Wykonać próby aktualizacji PWA z kopii poprzedniej wersji i z 6.0. Zachować adresy, indeksy, daty, preferencje, ulubionych, metadane praw i import.
4. Dla każdej wersji prowadzić osobną gałąź lub wydzielone commity, CHANGELOG i raport. Testować regresję, niezależne wyniki referencyjne, brak danych, systemy nietypowe, błędy synchronizacji i wydajność. Sprawdzać klawiaturę, dotyk, powrót z detali i układ 320/360/390/430/768/1024/1440/1920 px w obu motywach.
5. Udostępnić PR i Preview w istniejącym projekcie Vercel. Zapisać SHA, wyniki, ograniczenia i procedurę wycofania. Kontynuować na zweryfikowanej gałęzi rozwojowej. Publikacja produkcyjna i scalenie z main wymagają akceptacji.

## Punkty odbioru i wycofania

Każda gałąź zawiera poprzednią. Otwieraj od najstarszej, sprawdź różnice w PR i uruchom testy opisane w [README](README.md). PR #1 pozostaje osobnym wariantem audytu 5.2.2. Zmiany walidatora są już w 6.0.1. Nie trzeba ich drugi raz włączać.

| Wersja | Kod i przegląd | Demo gałęzi | Commit do wycofania |
| --- | --- | --- | --- |
| 6.0.0 | [b377c88](https://github.com/cys22-web/wyniki-zuzlowe-app/commit/b377c88554f37409f7f64e25c49110f769c92959) · [#2](https://github.com/cys22-web/wyniki-zuzlowe-app/pull/2) | [Preview](https://wyniki-zuzlowe-git-recovery-600-cysarzdawid-3470s-projects.vercel.app) | 76c5009 |
| 6.0.1 | [cd83b49](https://github.com/cys22-web/wyniki-zuzlowe-app/commit/cd83b49d5430ce824ae0c603a591e8a0af9f3424) · [#3](https://github.com/cys22-web/wyniki-zuzlowe-app/pull/3) | [Preview](https://wyniki-zuzlowe-git-develop-601-cysarzdawid-3470s-projects.vercel.app) | b377c88 |
| 6.1.0 | [e3a187a](https://github.com/cys22-web/wyniki-zuzlowe-app/commit/e3a187aa0dc2a9855bf9259a570b92e3c56c9b16) · [#4](https://github.com/cys22-web/wyniki-zuzlowe-app/pull/4) | [Preview](https://wyniki-zuzlowe-git-develop-610-cysarzdawid-3470s-projects.vercel.app) | cd83b49 |
| 6.2.0 | [fb7220f](https://github.com/cys22-web/wyniki-zuzlowe-app/commit/fb7220fc31bb38a1d6c3d01f558e050623aae35d) · [#5](https://github.com/cys22-web/wyniki-zuzlowe-app/pull/5) | [Preview](https://wyniki-zuzlowe-git-develop-620-cysarzdawid-3470s-projects.vercel.app) | e3a187a |
| 6.3.0 | [a5b0b18](https://github.com/cys22-web/wyniki-zuzlowe-app/commit/a5b0b18b3ad4f8e3aee10172a1d4d7904d8f2a09) · [#6](https://github.com/cys22-web/wyniki-zuzlowe-app/pull/6) | [Preview](https://wyniki-zuzlowe-git-develop-630-cysarzdawid-3470s-projects.vercel.app) | fb7220f |
| 6.4.0 | [3028344](https://github.com/cys22-web/wyniki-zuzlowe-app/commit/302834439c8f6531c287f658278a20b50ed9ad6c) · [#7](https://github.com/cys22-web/wyniki-zuzlowe-app/pull/7) | [Preview](https://wyniki-zuzlowe-git-develop-640-cysarzdawid-3470s-projects.vercel.app) | a5b0b18 |
| 6.5.0 | [develop/6.5.0](https://github.com/cys22-web/wyniki-zuzlowe-app/tree/develop/6.5.0) | Link automatyczny w PR | 3028344 |
| 6.5.1 | [develop/6.5.1](https://github.com/cys22-web/wyniki-zuzlowe-app/tree/develop/6.5.1) | Link automatyczny w PR | 01b9e2b |

Aby wrócić do wcześniejszego kodu bez nadpisywania katalogu, użyj `git worktree add --detach ../wz-poprz SHA` z ostatnią kolumną. Nie kasuj IndexedDB ani localStorage. Preview to test osobnego adresu. W celu sprawdzenia migracji uruchom kolejno oba katalogi lokalnie pod jednym adresem.

Przed decyzją o publikacji pozostają do sprawdzenia bieżąca produkcja, dostęp do Preview, rzeczywiste urządzenia i instalacja, czytnik ekranu, regulaminy nietypowych zawodów, aliasy, dawne stanowiska i aktualizacje JFrog. Sygnały dotyczące terminów należy zweryfikować z wiarygodnym terminarzem. Szczegóły w [metodyce](METODYKA.md).
