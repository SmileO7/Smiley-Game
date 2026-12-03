# Smoke-Test Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm test` startet das Spiel headless und prüft die Kernfunktionen; eine GitHub-Action führt denselben Test bei jedem Push auf `main` und bei Pull Requests aus.

**Architecture:** Ein einzelnes Node-Skript `tests/smoke.mjs` startet einen statischen Server (freier Port, Wurzel = Repo), öffnet das Spiel mit Playwright/Chromium, blockiert alle externen Hosts und führt benannte Checks nacheinander aus. Jeder Check meldet ✓/✗; Exit-Code ≠ 0 bei einem Fehler.

**Tech Stack:** Node ≥ 18 (ES-Module), `playwright` (einzige devDependency), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-smoke-test-design.md`

## Global Constraints

- Das Spiel selbst bleibt unverändert (kein Build-System, kein Framework).
- Node ≥ 18; reines Node-Skript, kein Test-Framework.
- Externe Hosts (alles außer `localhost`) werden per `page.route` abgebrochen.
- Warten nur auf Bedingungen (`waitForFunction`), keine festen Pausen außer dem Start-Warten auf `window.gameInstance`.
- JS-Fehler (`pageerror`, `console.error`) machen den Test rot; ausgenommen sind nur Meldungen, die mit `Failed to load resource` beginnen.
- `package.json` ist `private`, `package-lock.json` wird eingecheckt, `node_modules/` steht in `.gitignore`.
- CI: ubuntu-latest, Node 20, `npm ci`, `npx playwright install --with-deps chromium`, `npm test`.

## Review Focus

- Spielstand-Name mit Emoji und Umlaut (`Tëst 😀`) muss nach Laden unverändert sein.
- Leerer localStorage (neues Spiel) startet ohne Fehler.
- Altes reines JSON im localStorage (`{...}`) wird weiterhin gelesen.
- Gebäudekauf mit zu wenig Smileys ändert nichts (kein negativer Stand).
- Ein JS-Fehler *nach* dem Start (z. B. beim Öffnen einer Wiki-Seite) lässt den Test rot werden.

---

### Task 1: Gerüst und Start-Check

**Files:**
- Create: `package.json`, `.gitignore`, `tests/smoke.mjs`

**Interfaces:**
- Produces (in `tests/smoke.mjs`): `startServer(root: string): Promise<{ port: number, close(): void }>`; `newGame(browser, { save?: string, errors: string[] }): Promise<Page>` – öffnet das Spiel, sammelt Fehler in `errors`, wartet auf `window.gameInstance`; `check(name: string, fn: () => Promise<void>): Promise<void>` – führt aus, druckt ✓/✗, zählt Fehlschläge; am Ende `process.exit(failed ? 1 : 0)`.
- Chromium-Pfad: `process.env.CHROMIUM_PATH` falls gesetzt (für Umgebungen mit vorinstalliertem Browser), sonst Playwright-Standard.

- [ ] **Step 1: `package.json` anlegen** – `name: "smiley-game"`, `private: true`, `type: "module"`, `scripts.test: "node tests/smoke.mjs"`, `devDependencies.playwright` auf die aktuell stabile Version festnageln (exakt, ohne `^`). `.gitignore` mit `node_modules/`.
- [ ] **Step 2: Failing test schreiben** – in `tests/smoke.mjs` die Helfer oben plus Check `"startet ohne JS-Fehler"`: `newGame` mit leerem localStorage, danach `assert.deepEqual(errors, [])`.
- [ ] **Step 3: Verifizieren, dass er den alten Bruch erkennt** – `git worktree add /tmp/smoke-old 7df3cf4`, dort `tests/smoke.mjs` und `package.json` hineinkopieren, `npm test` ausführen. Erwartet: ✗ `startet ohne JS-Fehler` (Fehler `formatNumber`), Exit-Code 1. Worktree wieder entfernen.
- [ ] **Step 4:** `npm install`, dann `npm test` im aktuellen `main`. Erwartet: ✓, Exit-Code 0.
- [ ] **Step 5: Commit** – `git add package.json package-lock.json .gitignore tests/smoke.mjs && git commit -m "test: add smoke test harness with startup check"`

### Task 2: Spielstand-Checks

**Files:**
- Modify: `tests/smoke.mjs`

**Interfaces:**
- Consumes: `newGame` mit Option `save` (Wert für `localStorage.smileyGameSave`, vor dem Laden per `addInitScript` gesetzt).
- Produces: Hilfsfunktion `encodeSave(obj: object): string` – Base64 mit UTF-8-Escape (`btoa(encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))))`).

- [ ] **Step 1: Checks schreiben**
  - `"lädt Base64-Spielstand mit Emoji"`: Save `{aktuelle_smileys: 12345, playerName: "Tëst 😀", buildingCounts: [3, 1]}` → `gameInstance.gameState.playerName === "Tëst 😀"` und `buildingCounts[0] === 3`.
  - `"lädt altes reines JSON"`: Save als `JSON.stringify(...)` → `buildingCounts[0] === 3`.
  - `"schreibt Base64 beim Speichern"`: `gameInstance.saveSystem.save()`, danach `!localStorage.smileyGameSave.startsWith("{")` und Zurücklesen per `saveSystem.decode(...)` liefert denselben `playerName`.
  - `"neues Spiel ohne Save startet ohne Fehler"` (Review Focus).
- [ ] **Step 2:** `npm test`. Erwartet: alle ✓.
- [ ] **Step 3: Mutation prüfen** – in `js/systems/SaveSystem.js` `decode` kurz so ändern, dass Base64 nicht mehr gelesen wird (`return JSON.parse(raw)`); `npm test`. Erwartet: ✗ `lädt Base64-Spielstand…`. Änderung mit `git checkout js/systems/SaveSystem.js` zurücknehmen.
- [ ] **Step 4: Commit** – `git commit -am "test: cover save loading and writing"`

### Task 3: Gebäude, Klick, Hotkey

**Files:**
- Modify: `tests/smoke.mjs`

**Interfaces:**
- Consumes: `newGame`, `check`. Selektoren: `#building-grid .building-item`, `#buy-btn-<i>`, `#smiley_button`.

- [ ] **Step 1: Checks schreiben**
  - `"rendert 15 vollständige Gebäudekarten"`: 15 Karten; jede enthält `h3` mit Text, `#building-count-<i>`, `#building-sps-<i>`, `#buy-btn-<i>` und Kosten-Text ≠ `---` und ≠ `...`.
  - `"Kauf erhöht Besitz und senkt Smileys"`: `aktuelle_smileys = 1e9`, Klick auf `#buy-btn-0` → `buildingCounts[0]` +1, Smileys niedriger.
  - `"Kauf ohne Geld ändert nichts"`: `aktuelle_smileys = 0` → Button `disabled`, `buildingCounts[0]` bleibt 0, Smileys bleiben ≥ 0.
  - `"Klick auf Smiley erhöht Smileys"`: zwei Klicks auf `#smiley_button` → Smileys gestiegen.
  - `"Hotkey 2 kauft Gebäude 2"`: bei 1e9 Smileys Taste `2` → `buildingCounts[1]` +1.
- [ ] **Step 2:** `npm test`. Erwartet: alle ✓.
- [ ] **Step 3: Mutation prüfen** – in `js/systems/BuildingSystem.js` das Template kurzzeitig auf `...` kürzen; `npm test`. Erwartet: ✗ `rendert 15 vollständige Gebäudekarten`. Mit `git checkout js/systems/BuildingSystem.js` zurücknehmen.
- [ ] **Step 4: Commit** – `git commit -am "test: cover buildings, clicking and hotkeys"`

### Task 4: Wiki-Seiten und UI-Aufrufe

**Files:**
- Modify: `tests/smoke.mjs`

- [ ] **Step 1: Checks schreiben**
  - `"Wiki-Seiten rendern"`: für `buildings, upgrades, prestige, achievements, pets, stats, museum, gem_empire` `gameInstance.openWikiPage(name)` aufrufen; danach `#wiki-content-area` nicht leer und `errors` leer.
  - `"Prestige-/Skill-UI und Upgrade-Liste ohne Fehler"`: nacheinander `updatePrestigeUI, updatePrestigeUIView, renderSkillUI, renderPrestigeTree, createPrestigeUpgradeElements, updateGlobalUpgradeUI, renderMuseum, updateUI` aufrufen und `#global-upgrades-container .research-item` mindestens 1 Element enthält.
  - `"Fehler nach dem Start werden erkannt"` (Review Focus): `page.evaluate(() => setTimeout(() => { throw new Error("x"); }))` → `errors` enthält den Fehler (nur als Selbsttest des Harness; der Check besteht, wenn der Fehler erkannt wurde).
- [ ] **Step 2:** `npm test`. Erwartet: alle ✓, Exit-Code 0.
- [ ] **Step 3: Mutation prüfen** – in `js/systems/WikiSystem.js` `this.game.createInfoStatsElements()` kurz zu `this.createInfoStatsElements()` ändern; `npm test`. Erwartet: ✗ `Wiki-Seiten rendern`. Zurücknehmen.
- [ ] **Step 4: Commit** – `git commit -am "test: cover wiki pages and UI entry points"`

### Task 5: GitHub-Action und Doku

**Files:**
- Create: `.github/workflows/smoke.yml`
- Modify: `docs/README.md` (kurzer Abschnitt „Tests“)

- [ ] **Step 1: Workflow schreiben** – Trigger `push` auf `main` und `pull_request`; ein Job `smoke` auf `ubuntu-latest` mit Schritten `actions/checkout`, `actions/setup-node` (Node 20, `cache: npm`), `npm ci`, `npx playwright install --with-deps chromium`, `npm test`.
- [ ] **Step 2: Doku** – in `docs/README.md` unter „Tests“: `npm install` (einmalig), `npm test`; Hinweis auf die GitHub-Action.
- [ ] **Step 3: Verifizieren** – YAML parsen (`python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/smoke.yml'))"`), `npm ci && npm test` lokal. Nach dem Push `gh api` ist für Actions-Läufe in dieser Umgebung gesperrt; stattdessen den Lauf dem Nutzer auf `https://github.com/SmileO7/Smiley-Game/actions` zur Sichtprüfung nennen.
- [ ] **Step 4: Commit und Push auf `main`** – `git add .github docs/README.md && git commit -m "ci: run smoke test on push and pull request" && git push origin main`
