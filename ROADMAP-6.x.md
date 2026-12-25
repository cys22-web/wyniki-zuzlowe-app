# Wyniki Żużlowe 6.x

## Punkt wznowienia

Najwyższa potwierdzona wersja w historii aplikacji to 5.2.2 (`76c5009`). [Raport etapu 0](AUDIT-6.x.md) zawiera pomiary, metodologię, przypadki do kontroli i instrukcję odtworzenia. Poprawkę walidatora wprowadzono w `3eb3011`. Zmiany narzędzi nie podnoszą numeru PWA.

| Etap | Stan | Zakres i kryterium odbioru |
| --- | --- | --- |
| 0 | Audyt 5.2.2 wykonany częściowo | Zamknąć weryfikację bezpieczeństwa i odzyskać 6.0 wraz ze źródłami, testami i instrukcją budowy. |
| I · 6.0.1 | Czeka na kod 6.0 | Zweryfikować oba motywy i ustawienia, zagęścić filtry, opisać bonusy, klasy i rundy. Na torze najpierw obie historie indywidualne. W karierze najpierw podsumowanie. Potwierdzić aktualizację i pracę offline. |
| II · 6.1.0 | Oczekuje na I | Wspólny silnik statystyk. Rozkład biegów i wyników, kwartyle, odchylenie populacyjne, regularność według liczby biegów, ostatnie 3/5/10/15/20 i zakres filtrów, porównanie okresów i sezonów, progi. Dom i wyjazd tylko przy wiarygodnym przypisaniu. |
| III · 6.2.0 | Oczekuje na II | Sortowalne tory, kraje, okresy, rozgrywki, minimalna próba, pełna historia, forma i porównanie obu zawodników na torze. Oddzielić różne obiekty i minitory. |
| IV · 6.3.0 | Oczekuje na III | Rankingi dynamiczne, remisy, minimalna próba, aktualność formy, osobne kraj rozgrywek i narodowość, wiarygodny wiek. Powrót z profilu zachowuje filtry i przewinięcie. |
| V · 6.4.0 | Oczekuje na IV | Profile torów i drużyn, sezony, mecze, zawodnicy, statystyki. Zachować zawody wielodrużynowe i historyczne nazwy. Wyszukiwarka globalna i kompaktowa nawigacja. |
| VI · 6.5.0 | Oczekuje na V | Duplikaty, punktacja, tożsamość, daty, kategorie, aliasy, kompletność i porównanie WZDB. Lokalne statusy z historią, pewność i uzasadnienie, eksport propozycji korekt. Bez zapisu do PL2 i produkcji. |

## Jak kontynuować

1. Uzyskać archiwum lub gałąź 6.0. Jeżeli dostępny jest tylko serwer demonstracyjny, zachować dostępne zasoby, ustalić rewizję i sprawdzić kompletność źródeł. Sprawdzić również realny adres i wersję produkcji. Nie odtwarzać interfejsu na podstawie 5.2.2.
2. Przed uruchomieniem przejrzeć pochodzenie, skrypty i zależności. Wykonać kopię, porównać zmiany z `76c5009`, sprawdzić identyfikatory oraz storage. Przenieść kontrolę WZDB po porównaniu aktualnego walidatora z `3eb3011`. Nie zastępować całego drzewa.
3. Uruchomić testy wyjściowe 6.0 i powtórzyć audyt na bieżącym WZDB po sprawdzeniu SHA-256. Wykonać próby aktualizacji PWA z kopii poprzedniej wersji i z 6.0. Zachować adresy, indeksy, daty, preferencje, ulubionych, metadane praw i import.
4. Dla każdej wersji prowadzić osobną gałąź lub wydzielone commity, CHANGELOG i raport. Testować regresję, niezależne wyniki referencyjne, brak danych, systemy nietypowe, błędy synchronizacji i wydajność. Sprawdzać klawiaturę, dotyk, powrót z detali i układ 320/360/390/430/768/1024/1440/1920 px w obu motywach.
5. Udostępnić PR i Preview w istniejącym projekcie Vercel. Zapisać SHA, wyniki, ograniczenia i procedurę wycofania. Kontynuować na zweryfikowanej gałęzi rozwojowej. Publikacja produkcyjna i scalenie z main wymagają akceptacji.
