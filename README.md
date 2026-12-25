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
