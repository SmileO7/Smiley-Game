// src/systems/OfflineSystem.ts – Einnahmen für die Zeit, in der das Spiel zu war

import { formatNumber } from "../../core/format";
import type { GameState } from "../../core/types";

/** Was OfflineSystem vom Spiel braucht (SmileyGame erfüllt das). */
interface OfflineHost {
  gameState: GameState;
  saveSystem: { save(): void };
  computeTotalSPS(): number;
  calculatePrestigeEffects(): { offlineBoost: number };
  openModal(id: string): void;
  closeModal(id: string): void;
  addSmileys(amount: number): void;
  updateUI(): void;
  playBuySound?: () => void;
  showNotification(message: string, type?: string): void;
}

export class OfflineSystem {
  game: OfflineHost;

  constructor(game: OfflineHost) {
    this.game = game;
  }

  get gameState(): GameState {
    return this.game.gameState;
  }

  checkOfflineProgress(): void {
    if (!this.gameState.lastSaveTime) return;

    const now = Date.now();
    const diffInMs = now - this.gameState.lastSaveTime;
    const diffInSeconds = Math.floor(diffInMs / 1000);

    // Erst ab 60 Sekunden Abwesenheit anzeigen (nervt sonst beim Neuladen)
    if (diffInSeconds < 60) return;

    // SPS berechnen (damit wir wissen, wie viel man verdient hätte)
    const currentSPS = this.game.computeTotalSPS();
    if (currentSPS <= 0) return;

    const prestige = this.game.calculatePrestigeEffects();

    // Berechnung des Gewinns
    let earned = currentSPS * diffInSeconds;

    // Offline-Boost durch Prestige/Upgrades anwenden
    if (prestige.offlineBoost > 1) {
      earned *= prestige.offlineBoost;
    }

    // GEM-BONUS (Zeit-Dehner)
    if ((this.gameState.gemOfflineBonus ?? 0) > 0) {
      earned *= 1 + (this.gameState.gemOfflineBonus ?? 0);
    }

    // Artefakt "Krone des Gierigen": verdoppelt die Offline-Einnahmen
    if ((this.gameState.artifactOfflineBoost ?? 0) > 0) {
      earned *= 1 + (this.gameState.artifactOfflineBoost ?? 0);
    }

    if (earned > 0) {
      // Smileys gutschreiben
      this.game.addSmileys(earned);
      this.game.saveSystem.save(); // Sofort speichern, damit man nicht neu lädt und nochmal kriegt
      this.game.updateUI();

      // --- Modal anzeigen statt nur Toast ---

      // 1. Zeit formatieren
      let timeString = "";
      if (diffInSeconds < 3600) {
        timeString = `${Math.floor(diffInSeconds / 60)} Minuten`;
      } else {
        const hours = Math.floor(diffInSeconds / 3600);
        const mins = Math.floor((diffInSeconds % 3600) / 60);
        timeString = `${hours} Std ${mins} Min`;
      }

      // 2. Texte ins HTML füllen
      const timeDisplay = document.getElementById("offline-time-display");
      const earnDisplay = document.getElementById("offline-earnings-display");
      const btn = document.getElementById("close-offline-modal");

      if (timeDisplay) timeDisplay.innerText = timeString;
      if (earnDisplay)
        earnDisplay.innerText = "+" + formatNumber(earned);

      // 3. Modal öffnen
      this.game.openModal("offline-modal");
      // Sound abspielen (optional, falls du einen hast)
      if (this.game.playBuySound) this.game.playBuySound();

      // 4. Button Logik (Schließen)
      if (btn) {
        // removeEventListener verhindert, dass der Button mehrere Events sammelt
        const newBtn = btn.cloneNode(true) as HTMLElement;
        btn.parentNode?.replaceChild(newBtn, btn);

        newBtn.addEventListener("click", () => {
          this.game.closeModal("offline-modal");
          this.game.showNotification(
            "💰 Willkommens-Bonus eingesammelt!",
            "success",
          );
        });
      }
    }
  }
}
