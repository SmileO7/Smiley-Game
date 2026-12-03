# Smoke-Test für Smiley Clicker – Design

## Warum
Das letzte Refactoring (Auslagerung aus `SG.js` in Systeme) hat das Spiel beim Start
kaputt hinterlassen: falsche `this.`-Referenzen, fehlende Weiterleitungen, ein
gekürztes Gebäude-Template (`...`) und ein Spielstand-Format, das nicht mehr
lesbar war. Aufgefallen ist das nur, weil jemand das Spiel im Browser geöffnet hat.
Ein automatischer Test soll solche Brüche sofort sichtbar machen, bevor weiter
refaktoriert wird.

## Entschieden (Approach A + C)
- **A:** Playwright-Skript, lokal per `npm test`.
- **C:** Dasselbe läuft automatisch als GitHub-Action bei jedem Push auf `main`
  und bei Pull Requests.
- Verworfen: reine Selbsttest-Seite im Browser (B) – prüft nur, wenn man sie
  öffnet, und läuft nicht automatisch.

## Ziele
- Ein einziger Befehl (`npm test`) sagt: Spiel startet und die Kernfunktionen laufen.
- Rotes Ergebnis in GitHub, wenn `main` den Smoke-Test nicht besteht.
- Läuft ohne Netzwerk zu Firebase/Google (externe Anfragen werden blockiert).

## Nicht-Ziele
- Keine Änderung am Spiel selbst, kein Build-System, kein Framework für das Spiel.
- Keine vollständige Testabdeckung (Gilden-Kämpfe, Mine, Prestige-Rechnung im Detail).
- Keine Screenshot-/Pixelvergleiche.

## Anti-Ziele (wäre ein Fehlschlag, auch wenn er „grün" ist)
- Flackernde Tests durch feste Wartezeiten statt Bedingungen.
- Ein Test, der Fehler verschluckt (JS-Fehler müssen den Test rot machen).

## Geprüft wird (jeweils mit Ergebnis in der Konsole)
1. Start: keine `pageerror` und keine Konsolen-Fehler (Ausnahme: Ressourcen, die
   nicht geladen werden konnten, z. B. fehlende `config.js`/mp3 oder blockiertes Firebase).
2. Altes Base64-Spielstandformat (mit Emoji im Namen) wird geladen.
3. Speichern schreibt wieder das Base64-Format (nicht `{`-JSON).
4. 15 Gebäudekarten sind gerendert, jede mit Name, Besitz, Produktion und Kaufen-Button.
5. Gebäudekauf erhöht den Besitz und senkt die Smileys; bei 0 Smileys ist der Button deaktiviert.
6. Klick auf den Smiley und der Hotkey zum Kaufen funktionieren.
7. Alle Wiki-Seiten (`buildings`, `upgrades`, `prestige`, `achievements`, `pets`,
   `stats`, `museum`, `gem_empire`) rendern ohne Fehler.
8. Prestige-/Skill-UI und Upgrade-Liste lassen sich aufrufen, ohne Fehler zu werfen.

## Technik (meine Entscheidungen)
- Node ≥ 18, reines Node-Skript `tests/smoke.mjs`, kein Test-Framework; Ausgabe
  als Liste ✓/✗, Exit-Code ≠ 0 bei Fehlern.
- Eingebauter statischer Server auf freiem Port, Wurzel = Repo-Ordner.
- Externe Hosts (alles außer `localhost`) per `page.route` blockiert.
- Warten auf Bedingungen (`waitForFunction`), keine festen Pausen.
- `package.json` (privat) mit `playwright` als einziger devDependency,
  `package-lock.json` eingecheckt, `node_modules/` in `.gitignore`.
- GitHub-Action `.github/workflows/smoke.yml`: ubuntu-latest, Node 20, `npm ci`,
  `npx playwright install --with-deps chromium`, `npm test`.

## Bewusst offen
- Der bekannte Unterschied zwischen angezeigten und abgebuchten Gebäudekosten wird
  hier **nicht** getestet (der Test wäre rot). Er kommt als eigener Schritt mit
  Fix und Test.

## Überlassen dem Bauenden
- Genaue Selektoren und Reihenfolge der Prüfungen.
- Playwright-Version (aktuell stabile festnageln).
