// src/systems/GameLoopSystem.ts – Hintergrundprozesse (Sekundentakt, Auto-Save, Ticker, Zufalls-Events)

import type { GameState } from "../../core/types";

/** Was GameLoopSystem vom Spiel braucht (SmileyGame erfüllt das). */
interface GameLoopHost {
  gameState: GameState;
  saveSystem: { save(): void };
  guildSystem: { checkBossAlarm(): void; updateGuildTimers(): void };
  addSmileys(amount: number): void;
  updateUI(): void;
  sanityCheck(): void;
  getById(id: string): HTMLElement | null;
  newsTickerSystem: { updateNewsTicker(): void };
  randomEventSystem: { spawnRandomEvent(): void };
}

export class GameLoopSystem {
  game: GameLoopHost;
  pickaxeTimer?: number;

  constructor(game: GameLoopHost) {
    this.game = game;
  }

  get gameState(): GameState {
    return this.game.gameState;
  }

  startIntervals(): void {
    // 1. Der Haupt-Loop für SPS (jede Sekunde)
    setInterval(() => {
      this.game.sanityCheck();
      this.game.addSmileys(this.gameState.totalSPS);

      // --- AUTO-HACKEN REGENERATION ---
      const inv = this.gameState.mineInventory;
      const maxPicks = 50;

      if (!this.pickaxeTimer) this.pickaxeTimer = 0;
      this.pickaxeTimer++;

      if (this.pickaxeTimer >= 5) {
        if (inv.pickaxe < maxPicks) {
          inv.pickaxe++;
          const qEl = document.getElementById("qty-pickaxe");
          if (qEl) qEl.innerText = String(inv.pickaxe);
        }
        this.pickaxeTimer = 0;
      }

      // --- GILDEN & SÖLDNER HINTERGRUND-LOGIK ---
      // Boss-Alarm Prüfung (immer aktiv)
      if (this.game.guildSystem) {
        this.game.guildSystem.checkBossAlarm();
      }

      // Die Methode steuert intern, ob nur die Benachrichtigung (Hintergrund)
      // oder auch das UI (Vordergrund) aktualisiert wird.
      this.game.guildSystem.updateGuildTimers();

      this.game.updateUI();
    }, 1000);

    // 2. Automatisches Speichern (alle 60 Sek)
    setInterval(() => {
      this.game.saveSystem.save();
    }, 60000);

    // 3. News-Ticker Wechsel (alle 30 Sekunden)
    setInterval(() => {
      const ticker = this.game.getById("news-ticker-text");
      if (ticker && ticker.style.color !== "rgb(0, 159, 253)") {
        this.game.newsTickerSystem.updateNewsTicker();
      }
    }, 30000);

    // 4. RNG-Events (Fragezeichen alle 1-3 Minuten)
    setInterval(() => {
      if (Math.random() < 0.3) {
        this.game.randomEventSystem.spawnRandomEvent();
      }
    }, 60000);
  }

}
