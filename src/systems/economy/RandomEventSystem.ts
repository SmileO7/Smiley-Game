// js/systems/RandomEventSystem.ts – Zufalls-Events (Buffs & Debuffs)

import { formatNumber } from "../../core/format";
import type { SmileyGame } from "../../core/SG";

export class RandomEventSystem {
  game: SmileyGame;

  constructor(game: SmileyGame) {
    this.game = game;
  }

  spawnRandomEvent() {
    // 1. Element erstellen
    const eventObj = document.createElement("div");
    eventObj.className = "rng-event-object";
    eventObj.innerText = "❓"; // Das mysteriöse Fragezeichen

    // 2. Zufällige Position (innerhalb des Sichtbereichs, mit etwas Abstand zum Rand)
    const x = Math.random() * (window.innerWidth - 150) + 75;
    const y = Math.random() * (window.innerHeight - 150) + 75;
    eventObj.style.left = x + "px";
    eventObj.style.top = y + "px";

    document.body.appendChild(eventObj);

    // 3. Klick-Event: Effekt auslösen und Smiley entfernen
    eventObj.onclick = (e) => {
      e.stopPropagation(); // Verhindert Klick auf Elemente darunter
      this.triggerRandomEffect();
      eventObj.remove();
    };

    // 4. Automatisches Verschwinden nach 12 Sekunden, falls nicht geklickt
    setTimeout(() => {
      if (eventObj.parentNode) {
        eventObj.style.opacity = "0";
        eventObj.style.transition = "opacity 0.5s";
        setTimeout(() => eventObj.remove(), 500);
      }
    }, 12000);
  }

  triggerRandomEffect() {
    const isPositive = Math.random() < 0.6; // 60% Chance auf Gut

    // Dauer für Effekte (30 oder 60 Sekunden)
    const durationShort = 30000;
    const durationLong = 60000;
    const now = Date.now();

    if (isPositive) {
      // --- 🟢 BUFFS ---
      const buffType = Math.random();

      if (buffType < 0.5) {
        // Sofort-Gewinn
        const gain = Math.max(500, this.game.gameState.totalSPS * 60 * 10);
        this.game.addSmileys(gain);
        this.game.showNotification(
          `🎁 Glückspilz! +${formatNumber(gain)} Smileys`,
          "success",
        );
      } else {
        // SPS Boost (30s)
        this.game.gameState.activeBuffs.spsMultiplier = 2.5;
        // WICHTIG: Wir speichern, WANN es vorbei ist
        this.game.gameState.activeBuffs.spsEndTime = now + durationShort;
        this.game.showNotification(`⚡ Smiley-Rausch! SPS x2.5 für 30s`, "success");
      }
    } else {
      // --- 🔴 DEBUFFS ---
      const debuffType = Math.random();

      if (debuffType < 0.33) {
        // Direkter Abzug
        const loss = Math.floor(this.game.gameState.aktuelle_smileys * 0.1);
        this.game.gameState.aktuelle_smileys -= loss;
        this.game.showNotification(`📉 Pech! -10% Deiner Smileys weg.`, "error");
      } else if (debuffType < 0.66) {
        // Drosselung (30s)
        this.game.gameState.activeBuffs.spsMultiplier = 0.4;
        this.game.gameState.activeBuffs.spsEndTime = now + durationShort;
        this.game.showNotification(`🐢 Drosselung! SPS -60% für 30s`, "error");
      } else {
        // Inflation (60s)
        this.game.gameState.activeBuffs.costMultiplier = 1.5;
        this.game.gameState.activeBuffs.costEndTime = now + durationLong;
        this.game.showNotification(`💸 Inflation! Preise +50% für 60s`, "error");
      }
    }

    this.game.updateUI();
    this.game.saveSystem.save();
  }

  checkBuffExpiration() {
    const now = Date.now();
    let changed = false;

    // Prüfe SPS Buffs/Debuffs
    if (
      this.game.gameState.activeBuffs.spsEndTime &&
      now > this.game.gameState.activeBuffs.spsEndTime
    ) {
      this.game.gameState.activeBuffs.spsMultiplier = 1;
      this.game.gameState.activeBuffs.spsEndTime = null;
      this.game.showNotification("System wieder normal (SPS).", "info");
      changed = true;
    }

    // Prüfe Kosten Inflation/Rabatt
    if (
      this.game.gameState.activeBuffs.costEndTime &&
      now > this.game.gameState.activeBuffs.costEndTime
    ) {
      this.game.gameState.activeBuffs.costMultiplier = 1;
      this.game.gameState.activeBuffs.costEndTime = null;
      this.game.showNotification("Preise haben sich normalisiert.", "info");
      changed = true;
    }

    return changed;
  }
}
