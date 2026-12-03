// js/game/randomEvents.js – Zufalls-Events (Buffs & Debuffs)
// Methoden von SmileyGame (siehe applyMixin in SG.ts).

import type { SmileyGame } from "../SG";

export class RandomEventsMixin {
  spawnRandomEvent(this: SmileyGame) {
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

  triggerRandomEffect(this: SmileyGame) {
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
        const gain = Math.max(500, this.gameState.totalSPS * 60 * 10);
        this.addSmileys(gain);
        this.showNotification(
          `🎁 Glückspilz! +${this.utils.formatNumber(gain)} Smileys`,
          "success",
        );
      } else {
        // SPS Boost (30s)
        this.gameState.activeBuffs.spsMultiplier = 2.5;
        // WICHTIG: Wir speichern, WANN es vorbei ist
        this.gameState.activeBuffs.spsEndTime = now + durationShort;
        this.showNotification(`⚡ Smiley-Rausch! SPS x2.5 für 30s`, "success");
      }
    } else {
      // --- 🔴 DEBUFFS ---
      const debuffType = Math.random();

      if (debuffType < 0.33) {
        // Direkter Abzug
        const loss = Math.floor(this.gameState.aktuelle_smileys * 0.1);
        this.gameState.aktuelle_smileys -= loss;
        this.showNotification(`📉 Pech! -10% Deiner Smileys weg.`, "error");
      } else if (debuffType < 0.66) {
        // Drosselung (30s)
        this.gameState.activeBuffs.spsMultiplier = 0.4;
        this.gameState.activeBuffs.spsEndTime = now + durationShort;
        this.showNotification(`🐢 Drosselung! SPS -60% für 30s`, "error");
      } else {
        // Inflation (60s)
        this.gameState.activeBuffs.costMultiplier = 1.5;
        this.gameState.activeBuffs.costEndTime = now + durationLong;
        this.showNotification(`💸 Inflation! Preise +50% für 60s`, "error");
      }
    }

    this.updateUI();
    this.saveSystem.save();
  }

  checkBuffExpiration(this: SmileyGame) {
    const now = Date.now();
    let changed = false;

    // Prüfe SPS Buffs/Debuffs
    if (
      this.gameState.activeBuffs.spsEndTime &&
      now > this.gameState.activeBuffs.spsEndTime
    ) {
      this.gameState.activeBuffs.spsMultiplier = 1;
      this.gameState.activeBuffs.spsEndTime = null;
      this.showNotification("System wieder normal (SPS).", "info");
      changed = true;
    }

    // Prüfe Kosten Inflation/Rabatt
    if (
      this.gameState.activeBuffs.costEndTime &&
      now > this.gameState.activeBuffs.costEndTime
    ) {
      this.gameState.activeBuffs.costMultiplier = 1;
      this.gameState.activeBuffs.costEndTime = null;
      this.showNotification("Preise haben sich normalisiert.", "info");
      changed = true;
    }

    return changed;
  }
}
