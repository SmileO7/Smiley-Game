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

**Stand:** `data.js` ist in `src/data/*` aufgeteilt (`data.js` re-exportiert). `SG.js` (2251 → 1319 Zeilen) hat Listener, Zufalls-Events, News-Ticker und Aktive Skills nach `src/game/` abgegeben, `GuildSystem.js` (1593 → 442) Söldner/Quests, Boss und Rendering nach `src/systems/guild/`. Die Teile hängen per `applyMixin` am Original, daher ändert sich kein Aufruf. Danach noch groß: `SG.js` (`updateUI`, Klick-Logik), `PrestigeSystem.js`, `DiamondMine.js`.

## 5. TypeScript schrittweise einführen — ✅ Kern erledigt

- Zuerst Typen für `GameState` und die Datenstrukturen aus `data.js`
- Dann Systeme Datei für Datei von `.js` nach `.ts`
- Spielstand-Kompatibilität (Save/Load) im Blick behalten

**Stand:** `tsconfig.json` (strict für `.ts`, `.js` wird nur eingelesen), `npm run typecheck`. Typisiert sind `src/types.ts` (Daten- und `GameState`-Typen), `GameState.ts`, `SaveSystem.ts`, `Utils.ts`, `Mechanicalc.ts`, `PetSystem.ts`, `BuildingSystem.ts`, `GemSystem.ts`, `SkinSystem.ts`, `SoundSystem.ts`, `InputSystem.ts`, `ModalSystem.ts`, `ChatSystem.ts`, `WikiSystem.ts`, `GuildSystem.ts` samt den Mixins in `guild/`, `PrestigeSystem.ts`, `DiamondMine.ts`, `SG.ts`, `GameInitializer.ts`, `firebase-logic.ts`, den Systemen `ListenerSystem`, `RandomEventSystem`, `NewsTickerSystem`, `ActiveSkillSystem` und `src/data/*`. Der Smoke-Test läuft jetzt immer gegen den Vite-Build, da der Browser kein `.ts` lädt. CI führt `typecheck` und `npm test` aus.

**Stand:** Alle Spiel-Dateien sind TypeScript, auch `firebase-logic.ts` (Typen für die per CDN geladene Firebase-SDK stehen in `src/cloud/firebaseSdk.d.ts`). Die Mixins von `SmileyGame` sind echte Systeme; nur `GuildSystem` nutzt noch `applyMixin`. Nur `vite.config.js` bleibt JavaScript (Konfiguration).

## 6. Dokumentation aktualisieren — ✅ erledigt

- `ARCHITECTURE.md` ist veraltet (u. a. fehlen `BuildingSystem`, `PrestigeSystem`, `SaveSystem`)
- Nach den Umbauten Code-Struktur und Setup-Anleitung nachziehen

---

## 7. Firebase-Gilden-Funktionen wieder an — ⚠️ ungetestet gegen echte Datenbank

`ChatSystem`, `GuildSystem` und `guild/boss.js` benutzen ein globales `firebase` (Compat-API). Seit `7bb49cf` (Feb 2026) wurde es nicht mehr geladen, Chat, Gilden-Sync, Projekte und Boss waren still aus.

**Stand:** `src/cloud/firebaseCompat.ts` bildet genau die benutzten Aufrufe (`ref`, `limitToLast`, `on`, `off`, `push`, `update`, `transaction`, `ServerValue.TIMESTAMP`) auf der modularen SDK nach. `firebase-logic.ts` setzt damit `window.firebase` und löst das Event `firebase-ready` aus, `GameInitializer.initializeOnlineFeatures` wartet darauf. Die Logik ist per `tests/firebaseCompat.mjs` gegen eine Attrappe getestet (läuft in `npm test`).

**Abgesichert:** Anonyme Anmeldung beim Start, Spieler-ID = Firebase-ID, Regeln im Repo (`database.rules.json`, `firestore.rules`), Gildennamen bereinigt und maskiert, Google-Login verknüpft das anonyme Konto und fragt vor dem Überschreiben. Einrichtung und Grenzen: [FIREBASE.md](FIREBASE.md).

**Noch offen:** In der Konsole *Anonym* aktivieren und die Regeln veröffentlichen (`firebase deploy --only database,firestore`), dann mit echter `.env.local` Chat, Gilde, Boss und Cloud-Save ausprobieren. Die Regeln sind nicht gegen den Emulator getestet.

---

## 8. Upgrade-Reviews — ✅ erledigt

Geprüft wurde, ob jeder Effekt im Spiel wirklich wirkt: Forschung, Prestige, Diamanten-Shop, Haustiere, Gems/Schwarzmarkt, Gilden-Projekte, Söldner-Talente, Artefakte, Erfolge, Minen-Forschung, Skins (rein kosmetisch) und Zufalls-Events. Gefundene wirkungslose Effekte sind behoben und mit Smoke-Tests abgesichert.

**Balance-Entscheidungen, die du anpassen kannst:**

- Quests können scheitern (`failRisk` nach Seltenheit; halbe Beute, 5 Min. Verletzung) – `claimQuest` in `src/systems/guild/mercenaries.ts`.
- SPS-Boni von Erfolgen und Artefakten wirken als Faktor `1 + Summe`, Erfolge nur zur Hälfte (`ACHIEVEMENT_SPS_WEIGHT`, alle zusammen ca. ×7,4) – `src/Mechanicalc.ts`.
- Diamanten-Shop: alle 10 Upgrades sind Einmalkäufe. Der Bonus der früher mehrfach kaufbaren wurde einmalig angehoben (Prestige +10 %, Krit-Chance +15 %, Krit-Schaden +200 %, Minen-Ertrag +50 %, Gebäudekosten −5 %, Synergie 3 %) – Werte in `src/data/pets.ts`. Alte Spielstände mit Mehrfachkäufen zählen nur einmal (`applyAllBoni`).
- Mine: Talente `emerald`/`tools` gelten gildenweit (bester Söldner), Forschung „Big Bada Boom" gibt +15 % Beute pro Stufe auf gesprengten Feldern, Schatzkammer wirft Bohrer (8 %) und TNT (7 %).

---

## 9. Prestige-Baum auf 501 Knoten — ✅ erledigt

Der Grundbaum (IDs 0–100) blieb unverändert. `src/data/prestigeTree.ts` erzeugt acht Sternbilder à 50 Knoten hinter den Kappen (Rückgrat, sechs Ast-Paare, Notables, Abschluss-Keystone). Neue Effekte: `crit_damage` (Krit-Schaden) und `mine_boost` (Minen-Ertrag). Knotengröße über `PrestigeUpgrade.tier`, Farben je Pfad in `styles/08-features.css`.

**Balance (nur rechnerisch, nicht durchgespielt):**

- Prestige-Kurve in `src/systems/prestige/economy.ts`: bis Level 500 n³ × 100 000, danach n^2,5. Stellschrauben: `KNEE_LEVEL`, `LATE_EXPONENT`. Der volle Baum (~23 000 Punkte) braucht ca. 1,8e17 Lifetime-Smileys.
- Werte der neuen Knoten in `BASE_VALUE` (`prestigeTree.ts`): Erweiterung zusammen ca. ×70 SPS (inkl. Globale Macht) und ×60 Klickkraft; Kosten `(8 + 3·Tiefe) × Faktor`.
- Spielstände: `prestigeUpgradeStatus` wird beim Laden auf die aktuelle Länge aufgefüllt (`SaveSystem`).

**Balance-Simulator:** `npm run balance` (Optionen `--clicks 5 --ratio 0.5 --hours 3000 --trace <Sekunde>`) spielt das gebaute Spiel mit einem Greedy-Spieler durch (Gebäude/Forschung nach Amortisation, Prestige ab Anteil neuer Punkte, Punkte in die beste Kette von ≤ 4 Knoten) und gibt aus, wann welches Level, welche Knotenzahl und welches Sternbild erreicht ist. Nicht modelliert: Skills, Pets, Gilde, Mine, Offline, Events. **Ergebnis:** auch mit 1 Klick/s ist der komplette Baum nach rund 46 Minuten Spielzeit gekauft (der alte 101-Knoten-Baum ebenso). Die Wirtschaft läuft ab etwa 100 Punkten exponentiell weg; siehe Abschnitt 10.

---

## Reihenfolge

1 → 2 → 3 → 4 → 5, Dokumentation (6) laufend mitziehen.

Schritt 1 hat Vorrang, weil der Smoke-Test alle späteren Umbauten absichert.

---

## 10. Wirtschaft ist zu schnell — offen

Der Balance-Simulator (Abschnitt 9) zeigt: nach den ersten ~10 Prestiges (ca. 40 Min) wächst das Einkommen pro Zyklus um Faktor 1e5 oder mehr, jeder Lauf dauert dann Sekunden. Ursache: Prestige-Bonus (`1 + Punkte × Effizienz`), die Multiplikatoren des Baums und die Kosten der Gebäude greifen so ineinander, dass sich neue Läufe sofort wieder hochkaufen. Das war schon im alten 101-Knoten-Baum so.

Noch zu entscheiden: Zielzeiten (z. B. Level 500 nach Tagen, voller Baum nach Wochen) und daraus Stellschrauben (Prestige-Bonus abflachen, Tree-Multiplikatoren verringern, Kurve steiler). Neu messen mit `npm run balance`.
