# Nächste Schritte

Entscheidung: **Kein Neuaufbau.** Wir behalten Vanilla JavaScript und verbessern die Codebasis schrittweise. Fehler wie die letzten (fehlende Templates, ID-Kollisionen, vergessene Funktionen) sind ein Test- und Strukturproblem, kein Sprachproblem.

---

## 1. Smoke-Test umsetzen — ✅ erledigt

Design und Plan liegen bereits vor:

- [Design](superpowers/specs/2026-12-03-smoke-test-design.md)
- [Plan](superpowers/plans/2026-12-03-smoke-test.md)

Ziel: lokales `npm test` plus GitHub Action, die grobe Fehler (Ladefehler, fehlende Funktionen/Templates, ID-Kollisionen) automatisch findet.

**Stand:** `npm test` läuft lokal grün (13 Checks), Action liegt in `.github/workflows/smoke.yml`.

## 2. `@ts-check` testweise einschalten

Noch kein Umbau, nur messen:

- `// @ts-check` bzw. `jsconfig.json` mit `checkJs` aktivieren
- Anzahl und Art der Fehler ansehen (zuerst `GameState.js`, `data.js`, `SG.js`)
- Entscheiden, wie groß der Aufwand für TypeScript wirklich ist

**Fertig, wenn:** wir eine Fehlerliste und eine Aufwandsschätzung haben.

## 3. ES-Module und Build-Setup (Vite) — ✅ erledigt

- Skripte in `index.html` auf `import`/`export` umstellen
- Vite einrichten (Dev-Server, Build)
- Smoke-Test an das neue Setup anpassen

**Stand:** `data.js` ist ein ES-Modul, Vite (`npm run dev` / `build` / `preview`) ist eingerichtet, statische Dateien liegen in `public/`. Der Smoke-Test läuft gegen Quellcode und Build (`SMOKE_ROOT=dist npm test`). `npm run dev` selbst wurde nicht im Browser geprüft.

## 4. Große Dateien aufteilen — ✅ erledigt

- `SG.js` (~2250 Zeilen) in kleinere Module
- `data.js` (~3100 Zeilen) nach Themen trennen (Gebäude, Forschung, Achievements, Skins, ...)
- `GuildSystem.js` (~1590 Zeilen) prüfen

**Stand:** `data.js` ist in `js/data/*` aufgeteilt (`data.js` re-exportiert). `SG.js` (2251 → 1319 Zeilen) hat Listener, Zufalls-Events, News-Ticker und Aktive Skills nach `js/game/` abgegeben, `GuildSystem.js` (1593 → 442) Söldner/Quests, Boss und Rendering nach `js/systems/guild/`. Die Teile hängen per `applyMixin` am Original, daher ändert sich kein Aufruf. Danach noch groß: `SG.js` (`updateUI`, Klick-Logik), `PrestigeSystem.js`, `DiamondMine.js`.

## 5. TypeScript schrittweise einführen — ✅ Kern erledigt

- Zuerst Typen für `GameState` und die Datenstrukturen aus `data.js`
- Dann Systeme Datei für Datei von `.js` nach `.ts`
- Spielstand-Kompatibilität (Save/Load) im Blick behalten

**Stand:** `tsconfig.json` (strict für `.ts`, `.js` wird nur eingelesen), `npm run typecheck`. Typisiert sind `js/types.ts` (Daten- und `GameState`-Typen), `GameState.ts`, `SaveSystem.ts`, `Utils.ts`, `Mechanicalc.ts`, `PetSystem.ts`, `BuildingSystem.ts`, `GemSystem.ts`, `SkinSystem.ts`, `SoundSystem.ts`, `InputSystem.ts`, `ModalSystem.ts`, `ChatSystem.ts` und `js/data/*`. Der Smoke-Test läuft jetzt immer gegen den Vite-Build, da der Browser kein `.ts` lädt. CI führt `typecheck` und `npm test` aus.

**Nächste Kandidaten:** die übrigen Systeme einzeln (`WikiSystem`, `GuildSystem`, ...). Die Mixins (`applyMixin`) sind für TypeScript unpraktisch; mittelfristig lieber echte Systeme.

## 6. Dokumentation aktualisieren — ✅ erledigt

- `ARCHITECTURE.md` ist veraltet (u. a. fehlen `BuildingSystem`, `PrestigeSystem`, `SaveSystem`)
- Nach den Umbauten Code-Struktur und Setup-Anleitung nachziehen

---

## 7. Bekanntes Problem: Chat und Gilden-Sync sind aus

Seit Commit `7bb49cf` (Feb 2026) werden die Firebase-Compat-Skripte nicht mehr geladen. `ChatSystem`, `GuildSystem` und `guild/boss.js` fragen aber ein globales `firebase` ab (`typeof firebase === "undefined"`) und schalten sich deshalb still ab: kein Chat, kein Gilden-Sync, keine System-Nachrichten. `firebase-logic.js` nutzt die modulare SDK (v10) und setzt das Global nicht.

**Zu entscheiden:** Compat-Skripte wieder einbinden (schnell) oder die Systeme auf die modulare SDK umstellen (sauber). Außerdem: Chat-Text und Namen werden per `innerHTML` eingefügt (XSS-Risiko), und `sendGuildSystemMessage` schreibt in `guilds/<name>/chat`, der Chat liest aber `chat/guilds/<name>`.

---

## Reihenfolge

1 → 2 → 3 → 4 → 5, Dokumentation (6) laufend mitziehen.

Schritt 1 hat Vorrang, weil der Smoke-Test alle späteren Umbauten absichert.
