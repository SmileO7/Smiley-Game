# 🏗️ Architektur-Dokument

Dieses Dokument beschreibt die technische Architektur des Smiley Clicker (Stand: Dezember 2026).

---

## 📐 Übersicht

Smiley Clicker ist ein **modulares Browser-Spiel** in JavaScript/TypeScript. Der Code ist in Systeme unterteilt, die über die zentrale Klasse `SmileyGame` zusammenspielen. Gebaut und im Dev-Modus ausgeliefert wird mit **Vite**, ein Framework gibt es nicht.

### Design-Prinzipien

- **Kein UI-Framework**: Vanilla JS, direkte DOM-Updates
- **Systeme statt Monolith**: Jedes Feature hat ein eigenes Modul (`src/systems/`)
- **Single Source of Truth**: Das Objekt `gameState` enthält alle Spieldaten
- **Typen wachsen mit**: Kern und Daten sind TypeScript (strict), der Rest ist JavaScript und wird schrittweise umgestellt
- **Ein Test, der alles anfasst**: Der Smoke-Test startet das echte Spiel im Browser

---

## 📁 Code-Struktur

```
Smiley-Game/
├── index.html                 # Entry Point (lädt src/SG.ts als Modul)
├── .env.local                 # Firebase-Werte (nicht im Repo, optional; Vorlage .env.example)
├── vite.config.js
├── tsconfig.json
├── public/                    # Statische Dateien (im Browser im Wurzelverzeichnis)
│   ├── smiley.png, icon.png, favicon.svg, manifest.json
├── src/
│   ├── SG.ts                  # Hauptklasse SmileyGame
│   ├── GameInitializer.ts     # Startreihenfolge (Systeme anlegen, UI aufbauen)
│   ├── GameState.ts           # createInitialGameState()
│   ├── types.ts               # Typen: Spieldaten und GameState
│   ├── cloud/                 # Einstieg firebase-logic.ts, auth, cloudSave, guildAccess, config, Compat-Schicht, Helfer
│   ├── format.ts              # formatNumber()
│   ├── Mechanicalc.ts         # Berechnungen (Boni, SPS, Prestige-Effekte)
│   ├── ui/smileyFace.ts       # SVG-Gesicht des Klick-Buttons
│   ├── data/                  # Spieldaten nach Themen
│   │   ├── buildings.ts, globalUpgrades.ts, prestigeUpgrades.ts
│   │   ├── pets.ts (inkl. Diamanten-Shop), achievements.ts, artifacts.ts
│   │   └── guild.ts           # Quest-, Projekt- und Söldner-Talent-Daten
│   └── systems/               # Feature-Systeme
│       ├── SaveSystem.ts      # Speichern/Laden (typisiert)
│       ├── InputSystem.ts     # Tastatur/Hotkeys
│       ├── ModalSystem.ts     # Fenster auf/zu, Esc
│       ├── BuildingSystem.ts  # Gebäude kaufen, Kosten, Karten
│       ├── PrestigeSystem.ts  # Urknall, Skill-Tree
│       ├── DiamondMine.ts     # Minenspiel, Museum
│       ├── GuildSystem.ts     # Gilde (Kern)
│       ├── ListenerSystem.ts  # Event-Listener, Settings, Tooltips
│       ├── RandomEventSystem.ts # Zufalls-Events (Buffs/Debuffs)
│       ├── NewsTickerSystem.ts
│       ├── ActiveSkillSystem.ts # Aktive Skills
│       ├── ClickSystem.ts     # Klick, Klickstärke, Partikel, Floating-Text
│       ├── ProgressSystem.ts  # Globale Upgrades, Erfolge, Feature-Freischaltung
│       ├── UISystem.ts        # updateUI, Benachrichtigungen, Buff-Anzeige
│       ├── guild/             # Teile des GuildSystem (Mixins)
│       │   ├── applyMixin.ts
│       │   ├── mercenaries.ts # Söldner, Quests, Talente (Risiko/Items beim Abschluss)
│       │   ├── talents.ts     # Talent-Faktoren (auch von der Mine genutzt: Smaragde, Werkzeuge)
│       │   ├── boss.ts        # Gilden-Boss
│       │   └── render.ts      # Gilden-Ansicht
│       ├── ChatSystem.ts, PetSystem.ts, GemSystem.ts
│       ├── SkinSystem.ts, SoundSystem.ts, WikiSystem.ts
├── styles/                    # CSS, nummeriert (00-tokens … 09-mobile)
├── tests/smoke.mjs            # Smoke-Test (Playwright)
└── .github/workflows/smoke.yml
```

---

## 🚀 Start-Ablauf

1. `index.html` lädt `src/SG.ts`. Dort wird `SmileyGame` definiert, `GameInitializer` legt die Systeme an, und `firebase-logic.ts` wird im Hintergrund per `import()` geladen. Fällt Firebase aus, läuft das Spiel trotzdem.
2. Bei `DOMContentLoaded` entsteht `new SmileyGame()`, danach `await game.init()`. Die Instanz liegt auch unter `window.gameInstance` (für Konsole und Tests).
3. `GameInitializer.init()` führt der Reihe nach aus:
   1. `registerSystems()`: legt `utils`, `mechanicalc` und `game.systems` an
   2. `createSystemAliases()`: kurze Namen wie `game.saveSystem`, `game.guildSystem`
   3. `initializeSystems()`: Save laden (`saveSystem.init()`), Modals, Eingabe
   4. `initializeGameContent()`: Gebäudekarten, Pet-Shop, Skill-Tree, Upgrades
   5. `setupEventListeners()`, `startGameProcesses()` (Intervalle, Skills, News)
   6. `initializeOnlineFeatures()`: Gilden-Daten und Chat

> ⚠️ Die Aliase (`game.saveSystem` usw.) existieren erst nach Schritt 2. Systeme dürfen sie im Konstruktor **nicht** kopieren, sondern müssen sie bei Bedarf lesen (z. B. `this.game.saveSystem`). Ein solcher Fehler hat früher das Speichern im Prestige-System kaputt gemacht.

---

## 🎯 Kern-Klassen

### `SmileyGame` (src/SG.ts)

Hauptklasse und zentrale Anlaufstelle. Sie hält `gameState`, `systems` und die Aliase und bietet viele kurze Methoden, die an die Systeme **weiterleiten** (z. B. `renderPetShop()` → `petSystem.renderPetShop()`). Eigene Logik: Klicken, Achievements, `updateUI()`, Buffs-Anzeige, Ansichtenwechsel.

### Mixins nur noch im GuildSystem

`SmileyGame` besteht aus echten Systemen (auch `ListenerSystem`, `RandomEventSystem`, `NewsTickerSystem`, `ActiveSkillSystem`, `ClickSystem`, `ProgressSystem`, `UISystem`). Nur das `GuildSystem` verteilt sich noch per `applyMixin(Ziel, Mixin)` auf mehrere Dateien (`src/systems/guild/`), damit `this` und alle Aufrufstellen unverändert bleiben.

**Typen bei GuildSystem (TypeScript):** Die Mixin-Methoden in `src/systems/guild/*.ts` deklarieren `this: GuildSystem`, und `GuildSystem.ts` führt per `export interface GuildSystem extends GuildMercenariesMixin, GuildBossMixin, GuildRenderMixin {}` die Methoden in den Typ ein. So prüft TypeScript Aufrufe über die Dateigrenzen hinweg.

### Systeme (`src/systems/`)

Jedes System bekommt im Konstruktor das Spiel (`this.game`) und ist über `game.systems.<name>` bzw. den Alias erreichbar.

| System | Aufgabe |
| --- | --- |
| `SaveSystem` | Speichern/Laden, Geräte-ID, Format-Umwandlung |
| `CloudSaveSystem` | Cloud-Knöpfe in den Einstellungen, Cloud-Auto-Save |
| `InputSystem` | Tastatur, Hotkeys (1–9, Shift/Strg für Mengen) |
| `ModalSystem` | Fenster öffnen/schließen, Esc |
| `BuildingSystem` | Gebäudekarten, Kosten, Kauf |
| `PrestigeSystem` | Urknall, Prestige-Punkte (Skill-Baum-Anzeige in `prestige/tree.ts`) |
| `DiamondMine` | Grid-Minenspiel und Werkzeuge (Labor, Shop, Museum in `mine/`) |
| `GuildSystem` | Gilde, Söldner, Quests, Boss-Raids, Projekte |
| `ChatSystem` | Globaler und Gilden-Chat |
| `PetSystem` | Haustiere, Level, Boni |
| `GemSystem` | Schwarzmarkt (Corrupted Smileys) |
| `SkinSystem` | Kleiderschrank, Skins |
| `SoundSystem` | Sound-Effekte, Musik, Lautstärke |
| `WikiSystem` | Smileypedia (Infoseiten) |
| `ListenerSystem` | Event-Listener, Settings-Dialog, Tooltips |
| `RandomEventSystem` | Zufalls-Events, Buff-Ablauf |
| `NewsTickerSystem` | News-Ticker |
| `ActiveSkillSystem` | Aktive Skills (Buttons, Cooldowns, Freischaltung) |
| `OfflineSystem` | Einnahmen für die Zeit, in der das Spiel zu war (Fenster beim Start) |
| `GameLoopSystem` | Hintergrundprozesse: Sekundentakt, Auto-Save, News-Ticker, Zufalls-Events |
| `ClickSystem` | Smiley-Klick, Klickstärke und Combo, Partikel, Floating-Text, Shake |
| `ProgressSystem` | Globale Upgrades (nächstes Upgrade), Erfolge, Feature-Freischaltung |
| `UISystem` | `updateUI` (Stats-Box, Zähler), Benachrichtigungen, Buff-Anzeige |

### Hilfsklassen

- **`format.ts`**: `formatNumber()` (reine Funktion, überall direkt importiert)
- **`Mechanicalc`**: `applyAllBoni()`, `computeTotalSPS()`, `calculatePrestigeEffects()` – rechnet alle Multiplikatoren zusammen

---

## 🧾 Daten und Typen

Spieldaten liegen in `src/data/` und werden über `src/data/index.ts` gebündelt:

```javascript
import { buildingsData, petsData } from "../data";
```

`src/types.ts` beschreibt sie (`Building`, `GlobalUpgrade`, `PrestigeUpgrade`, `Pet`, `Achievement`, `Artifact`, …). Felder wie `type` oder `effectType` sind Listen erlaubter Werte, ein Tippfehler in den Daten fällt bei `npm run typecheck` auf. `GameState` beschreibt den kompletten Spielstand.

---

## 🔄 Datenfluss

```
User-Aktion → SmileyGame/System → gameState → updateUI() → DOM
      ↑                                                      ↓
      └────────────── SaveSystem (localStorage) ←────────────┘
```

### Beispiel: Gebäude kaufen (`BuildingSystem.kaufeMehrereGebaeude`)

```javascript
// Gesamtkosten für `amount` Stück berechnen (Preis steigt pro Besitz,
// gleiche Rechnung wie die Anzeige: getBuildingCost inkl. aller Rabatte)
totalCost += this.getBuildingCost(index, count + i);

if (this.gameState.aktuelle_smileys >= totalCost) {
  this.gameState.aktuelle_smileys -= totalCost;
  this.gameState.buildingCounts[index] += anzahl;
  this.game.checkAchievements();
  this.game.updateUI();
}
```

### Beispiel: Prestige (`PrestigeSystem.prestigeReset`)

1. `calculatePrestigeGain()`: Punkte aus `lifetime_smileys` (Kubikwurzel, Schwelle 100 000)
2. Bestätigung per `confirm()`
3. Smileys, Gebäude, Forschung zurücksetzen, Punkte gutschreiben
4. `applyAllBoni()`, UI aktualisieren, speichern

### Update-Loop (`GameLoopSystem.startIntervals`)

| Takt | Aufgabe |
| --- | --- |
| 1 s | Passive Erträge, Mine-Regeneration, Gilden-Timer, Boss-Alarm, `updateUI()` |
| 30 s | News-Ticker wechseln |
| 60 s | Auto-Save |
| 60 s | Zufalls-Event mit 30 % Chance |

---

## 💾 State-Management und Speichern

`createInitialGameState()` (`src/GameState.ts`) liefert den Startzustand. Gespeichert wird im `localStorage` unter dem Schlüssel `smileyGameSave`:

- **Format:** JSON, **Emoji-sicher als Base64** kodiert (`SaveSystem.encode` / `decode`)
- **Abwärtskompatibel:** Alte Spielstände als reines JSON werden weiter gelesen
- **Laden:** `applySaveData()` übernimmt die Werte, fehlende Felder behalten ihren Startwert
- **Geräte-ID:** `smiley_device_id` im `localStorage` identifiziert den Spieler

Ein Cloud-Save über Firebase ist optional und nur aktiv, wenn die `VITE_FIREBASE_…`-Werte gesetzt sind.

---

## 🔌 Firebase

`src/cloud/firebase-logic.ts` wird von `SG.ts` per `import()` geladen. Es lädt die Firebase-Bibliotheken von der Google-CDN und liest die Firebase-Werte aus den Umgebungsvariablen `VITE_FIREBASE_…` (`.env.local`, nicht im Repo; beim Build eingebaut; `npm test` baut bewusst ohne sie). Fehlen sie, gibt es nur eine Warnung, und `window.cloudSystem` bleibt leer. Das Spiel selbst läuft immer.

Beim Start meldet `firebase-logic.ts` den Spieler anonym an (Chat, Gilden und Boss brauchen einen Nutzer); erst danach kommt das Event `firebase-ready`. `gameState.playerId` ist die Firebase-ID. Regeln, Einrichtung und Grenzen: [FIREBASE.md](FIREBASE.md).

---

## 🛠️ Build, Typen, Tests

| Befehl | Was passiert |
| --- | --- |
| `npm run dev` | Vite-Dev-Server |
| `npm run build` | Produktions-Build nach `dist/` |
| `npm run typecheck` | `tsc`: streng für `.ts`, `.js` wird nur eingelesen |
| `npm test` | Build + Smoke-Test gegen `dist/` |

Der **Smoke-Test** (`tests/smoke.mjs`) öffnet das gebaute Spiel in Chromium (Playwright), blockiert externe Hosts und prüft u. a. Start ohne JS-Fehler, Spielstand laden/speichern, Gebäude, Wiki, Prestige-Reset, Mine und Gilde. Die GitHub-Action führt Typprüfung und Test bei jedem Push auf `main` und bei Pull Requests aus.

---

## 📝 Code-Style

- **Klassen**: PascalCase (`SmileyGame`, `DiamondMine`)
- **Methoden**: camelCase (`updateUI`, `kaufeMehrereGebaeude`)
- **Spielstand-Felder**: wie im Bestand, teils deutsch/snake_case (`aktuelle_smileys`, `buildingCounts`). Bestehende Namen nicht umbenennen, sonst brechen alte Spielstände.
- **Konstanten**: UPPER_CASE (`DIAMOND_MINE_INDEX`)
- **Neue Dateien**: wenn möglich als `.ts`; Importe ohne Dateiendung, wenn die Zieldatei `.ts` ist

---

## 🧭 Bekannte Schwächen

- Das `GuildSystem` hängt noch per Mixin an mehreren Dateien (siehe oben).
- `SG.ts` ist auf ca. 630 Zeilen geschrumpft (Klick-, Fortschritts- und UI-Logik liegen in `ClickSystem`, `ProgressSystem`, `UISystem`). `DiamondMine.ts` bleibt groß.
- Die neuen Systeme nutzen direkt den Typ `SmileyGame` (nur Typ-Import) statt eigener Host-Interfaces.
- Viele Methoden in `SmileyGame` sind reine Weiterleitungen an Systeme. Aufrufer sollten mittelfristig direkt das System ansprechen.
- Der Smoke-Test deckt nur Kernpfade ab, keine Balance-Rechnung und keine Firebase-Anbindung.

Geplante Schritte stehen in [NEXT_STEPS.md](NEXT_STEPS.md) und [ROADMAP.md](ROADMAP.md).
