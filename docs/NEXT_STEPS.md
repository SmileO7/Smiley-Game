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

- Prestige-Kurve und Deckel in `src/systems/prestige/economy.ts`, siehe Abschnitt 10.
- Werte der neuen Knoten in `BASE_VALUE` (`prestigeTree.ts`): Erweiterung zusammen ca. ×70 SPS (inkl. Globale Macht) und ×60 Klickkraft; Kosten `(8 + 3·Tiefe) × Faktor`.
- Spielstände: `prestigeUpgradeStatus` wird beim Laden auf die aktuelle Länge aufgefüllt (`SaveSystem`).

**Balance-Simulator:** `npm run balance` (Optionen `--clicks 5 --ratio 0.5 --hours 3000 --trace <Sekunde>`) spielt das gebaute Spiel mit einem Greedy-Spieler durch (Gebäude/Forschung nach Amortisation, Prestige ab Anteil neuer Punkte, Punkte in die beste Kette von ≤ 4 Knoten) und gibt aus, wann welches Level, welche Knotenzahl und welches Sternbild erreicht ist. Nicht modelliert: Skills, Pets, Gilde, Mine, Offline, Events. **Ergebnis:** siehe Abschnitt 10.

---

## 10. Wirtschaft auf ca. 4 Wochen kalibriert — ✅ erledigt

**Befund (Simulator):** Ohne Eingriff war der volle Baum nach ~46 Min gekauft (auch der alte 101-Knoten-Baum). Ursache: Alle Gebäude amortisieren sich ohne Multiplikator in ~12 s; mit Prestige-Multiplikator M sinkt das auf 12 s / M. Jeder neue Lauf kauft sich deshalb in Sekunden wieder hoch, das Einkommen wächst mit den Punkten schneller als jede Prestige-Kurve. Eine steilere Kurve allein hilft kaum, ab einem Schwellenwert kippt es plötzlich (k=6,5 → 1 Std, k=7 → 83 Tage).

**Maßnahmen** (`src/systems/prestige/economy.ts`):

- **Weicher Deckel** `compressPrestigeMultiplier`: Der Prestige-Multiplikator (Punkte, Resets, Baum) wirkt bis 100 voll, darüber nur mit Exponent 0,15. Angewendet auf SPS (`Mechanicalc`) und Klickkraft (`ClickSystem`). Die Baumwerte sind darüber nicht mehr wörtlich zu nehmen; die Knoten steigern das Einkommen aber weiter, nur logarithmisch.
- **Kurve:** bis Level 10 wie bisher (n³ × 100 000), darüber n^4,6.

**Ergebnis (`npm run balance`, 1 bzw. 5 Klicks/s, perfekter Dauer-Spieler):** Level 10 nach 30 Min, Level 2200 nach ~1 Std, Level 5000 nach ~2 Std, Level 10 000 nach ~1,5 Tagen, voller Baum nach ca. 2 Wochen. Gelegenheitsspieler brauchen entsprechend länger (Ziel: ca. 4 Wochen). Der Exponent reagiert sehr empfindlich (4,55 → 9 Tage, 4,6 → 15 Tage, 4,65 → 40 Tage); nach Änderungen an Gebäuden, Forschung oder Baum neu messen.

**Folgen:** Das Grundspiel (erste Stunde, Grundbaum) bleibt so schnell wie zuvor; die Verlangsamung betrifft die Erweiterung. Bestehende Spielstände behalten ihre Punkte, bekommen aber erst wieder neue, wenn ihre Lifetime-Smileys die neue Kurve übertreffen.

---

## Reihenfolge

1 → 2 → 3 → 4 → 5, Dokumentation (6) laufend mitziehen.

Schritt 1 hat Vorrang, weil der Smoke-Test alle späteren Umbauten absichert.

---

## 11. Baum-Suche und Navigation — ✅ erledigt

`src/systems/prestige/navigation.ts` (Mixin von `PrestigeSystem`): Suchfeld über dem Baum (Name, Beschreibung, Effekt-Stichwörter, Sternbild; mehrere Wörter = UND), Treffer werden hervorgehoben, der Rest abgedunkelt, die Ansicht springt zum Treffer (Enter = nächster, Shift+Enter = vorheriger, Esc = leeren). Dazu Sprungziele (Mitte, vier Pfade, acht Sternbilder) und „Kaufbar ➜“ (nächster kaufbarer Knoten). Die Hervorhebung bleibt nach jedem Neuaufbau des Baums erhalten. Noch offen: Minimap, Touch-Zoom.

---

## 12. Prestige-Prognose und Ketten-Kauf — ✅ erledigt

- **Prognose** unter dem Fortschrittsbalken (Evolution-Kasten): "Nächster Punkt ca. X · Y Punkte/Std" (bzw. /Tag), berechnet aus dem Einkommen ohne Klicks (`prestigeForecast` in `economy.ts`, `formatDuration` in `format.ts`). Bei bereiten Punkten steht "Prestige bereit".
- **Ketten-Kauf** (`src/systems/prestige/chain.ts`): Shift+Klick oder der Knopf "⛓ Ketten-Kauf" (Dauer-Modus, auch für Touch) kauft statt eines Knotens eine ganze Kette: bei fehlenden Vorgängern den Weg bis zum Ziel, bei einem kaufbaren kleinen Knoten bis zum nächsten großen (Notable/Keystone). Reichen die Punkte nicht, wird so weit gekauft wie möglich. Der Tooltip zeigt Knotenzahl und Kosten der Kette.

---

## 13. Sternbild-Boni und Balance-Prüfung in der CI — ✅ erledigt

- **Sternbild-Boni:** Sind alle 50 Knoten eines Sternbilds gekauft, wirkt ein Zusatzeffekt (Tabelle `BONUS` in `data/prestigeTree.ts`): Himmelsstürmer Krit-Schaden +1, Fließband Offline +100 %, Goldene Ära Kosten -10 %, Harmonie Gebäude-Synergie +0,5 %, Weltenbau SPS +50 %, Tiefenrausch Minen-Ertrag +100 %, Ewige Zeit Prestige-Effizienz +0,5, Zeitriss Krit-Chance +5 %. Die Sprungziel-Knöpfe im Baum zeigen den Fortschritt (z. B. 12/50, bei Vollendung ✓) und im Tooltip den Bonus; beim Vollenden kommt eine Meldung (`systems/prestige/constellations.ts`). Der Simulator braucht dadurch weiter ca. 15 Tage für den vollen Baum.
- **Balance-Prüfung:** `npm run balance:check` (CI-Schritt in `smoke.yml`) lässt den Simulator laufen und schlägt fehl, wenn der volle Baum schneller als 7 oder langsamer als 56 Tage gekauft ist oder gar nicht innerhalb von 1500 Std. Läuft deterministisch in ca. 30 Sekunden. Fenster bei Bedarf in `package.json` anpassen.
