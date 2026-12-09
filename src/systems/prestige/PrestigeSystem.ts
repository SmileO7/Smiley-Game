import { formatNumber } from "../../core/format";
import { prestigeThreshold, prestigeLevelFor } from "./economy";
import {
  buildingsData,
  uniqueBuildingsData,
  prestigeUpgrades,
} from "../../data";

import { applyMixin } from "../platform/applyMixin";
import { PrestigeTreeMixin } from "./tree";
import { PrestigeNavigationMixin } from "./navigation";
import { PrestigeChainMixin } from "./chain";
import { announceNewConstellations, completedConstellations } from "./constellations";
import type { GameState, PrestigeUpgrade, SkillKey } from "../../core/types";

/** Was PrestigeSystem vom Spiel braucht (SmileyGame erfüllt das). */
interface PrestigeHost {
  gameState: GameState;
  prestigeUpgrades: PrestigeUpgrade[];
  saveSystem: { save(): void };
  getById(id: string): HTMLElement | null;
  showNotification(message: string, type?: string): void;
  openModal(id: string): void;
  closeModal(id: string): void;
  updateUI(): void;
  updateGlobalUpgradeUI(): void;
  updatePrestigeUI(): void;
  applyAllBoni(): void;
  renderPrestigeTree(): void;
  createPrestigeInfoList(): void;
  playBuySound(): void;
  playLevelUpSound(): void;
  triggerBigBang(): void;
  /** Zustand fürs Ziehen des Skill-Trees (liegt am Spiel-Objekt) */
  isDragging: boolean;
  startX: number;
  startY: number;
}

export class PrestigeSystem {
  game: PrestigeHost;
  gameState: GameState;
  prestigeUpgrades: PrestigeUpgrade[];
  treeX = 0;
  treeY = 0;
  treeZoom = 1.0;
  // Suche im Baum (siehe navigation.ts)
  treeSearchQuery = "";
  treeMatches: number[] = [];
  treeMatchIndex = 0;
  // Ketten-Modus: normaler Klick kauft die ganze Kette (siehe chain.ts)
  treeChainMode = false;

  constructor(game: PrestigeHost) {
    this.game = game;
    this.gameState = game.gameState;
    this.prestigeUpgrades = game.prestigeUpgrades;
  }

  // Lazy: Das Alias game.saveSystem existiert beim Konstruieren noch nicht.
  get saveSystem(): PrestigeHost["saveSystem"] {
    return this.game.saveSystem;
  }

  updatePrestigeUI(): void {
    const availablePoints = this.gameState.prestige_punkte_verfügbar || 0;
    const totalPoints = this.gameState.gesamt_prestige_punkte || 0;
    const safeLifetime = this.gameState.lifetime_smileys || 0;

    // 1. Haupt-Prestige Seite Updates
    const elAvailable = this.game.getById("prestige_punkte_verfügbar");
    const elTotal = this.game.getById("gesamt_prestige_punkte");
    const elLifetime = this.game.getById("prestige-lifetime-display");
    const elLifetimePrestige = this.game.getById("aktuelle_smileys_prestige");
    const elMulti = this.game.getById("prestige_view_multi");

    if (elAvailable)
      elAvailable.innerText = formatNumber(availablePoints);
    if (elTotal) elTotal.innerText = formatNumber(totalPoints);
    if (elLifetime)
      elLifetime.innerText = formatNumber(safeLifetime);
    if (elLifetimePrestige)
      elLifetimePrestige.innerText = formatNumber(safeLifetime);
    if (elMulti)
      elMulti.innerText = `x${this.gameState.globalerPrestigeMultiplikator.toFixed(2)}`;

    // 2. WICHTIG: Skill Tree Modal Update
    const elModalPoints = this.game.getById("prestige_punkte_verfügbar_modal");
    if (elModalPoints) {
      elModalPoints.innerText = formatNumber(availablePoints);
      elModalPoints.style.color = availablePoints > 0 ? "#4CAF50" : "#ff5252";
    }

    // 3. Fortschrittsbalken Logik
    const pointsToGain = this.calculatePrestigeGain();
    const currentTotalLevel = totalPoints + pointsToGain;
    const nextLevel = currentTotalLevel + 1;
    const smileysForNext = prestigeThreshold(nextLevel);

    const prevLevelSmileys = prestigeThreshold(currentTotalLevel);
    const needed = smileysForNext - prevLevelSmileys;
    const currentProgress = safeLifetime - prevLevelSmileys;

    let percentage = 0;
    if (needed > 0) percentage = (currentProgress / needed) * 100;
    percentage = Math.max(0, Math.min(100, percentage));

    const bar = this.game.getById("prestige-progress-bar");
    const textNext = this.game.getById("next-prestige-threshold");
    const textPercent = this.game.getById("prestige-percent-text");
    const gainDisp = this.game.getById("prestige-gain-display");

    if (bar) bar.style.width = `${percentage}%`;
    if (textNext)
      textNext.innerText = formatNumber(smileysForNext);

    if (textPercent) {
      if (pointsToGain > 0) {
        textPercent.innerText = `+${pointsToGain} Punkte bereit!`;
        textPercent.style.color = "#00ff00";
      } else {
        textPercent.innerText = `${percentage.toFixed(1)}%`;
        textPercent.style.color = "#fff";
      }
    }

    if (gainDisp) {
      gainDisp.innerText = String(pointsToGain);
      gainDisp.style.color = pointsToGain > 0 ? "#4CAF50" : "#009ffd";
    }
  }

  zeigePrestigeDetails(): void {
    const modal = document.getElementById("prestige-modal");
    if (!modal) {
      console.error("prestige-modal nicht gefunden!");
      return;
    }

    const totalSmileys = this.gameState.lifetime_smileys || 0;
    const potentialPoints = this.calculatePrestigeGain();

    const elLifetime = document.getElementById("prestige-lifetime-display");
    const elGain = document.getElementById("prestige-gain-display");

    if (elLifetime) {
      elLifetime.innerText = formatNumber(totalSmileys);
    }

    if (elGain) {
      elGain.innerText = formatNumber(potentialPoints);
    }

    this.game.openModal("prestige-modal");
  }

  calculatePrestigeGain(): number {
    const totalSmileys = this.gameState.lifetime_smileys || 0;
    const totalLevel = prestigeLevelFor(totalSmileys);
    const currentLevel = this.gameState.gesamt_prestige_punkte || 0;

    const gain = Math.max(0, totalLevel - currentLevel);

    return gain;
  }

  canBuyPrestigeUpgrade(upgrade: PrestigeUpgrade): boolean {
    if (this.gameState.prestige_punkte_verfügbar < upgrade.cost) return false;

    // Unterstützt 'requirements' statt nur 'parents'
    const reqs = upgrade.requirements || [];

    if (reqs.length > 0) {
      for (let parentId of reqs) {
        const parentIndex = this.prestigeUpgrades.findIndex(
          (u) => u.id === parentId,
        );
        if (!this.gameState.prestigeUpgradeStatus[parentIndex]) return false;
      }
    }
    return true;
  }

  tryBuyPrestigeUpgrade(upgrade: PrestigeUpgrade): void {
    // Prüfen ob bereits gekauft
    if (this.gameState.prestigeUpgradeStatus[upgrade.id]) return;

    // Prüfen ob Voraussetzungen erfüllt (Eltern-Upgrades gekauft)
    const reqs = upgrade.requirements || [];
    const requirementsMet = reqs.every((parentId) => {
      const parentIndex = this.prestigeUpgrades.findIndex(
        (u) => u.id === parentId,
      );
      return this.gameState.prestigeUpgradeStatus[parentIndex];
    });

    if (!requirementsMet && reqs.length > 0) {
      this.game.showNotification(
        "🔒 Du musst erst das vorherige Upgrade kaufen!",
        "error",
      );
      return;
    }

    if ((this.gameState.prestige_punkte_verfügbar || 0) >= upgrade.cost) {
      const doneBefore = completedConstellations(this.gameState.prestigeUpgradeStatus);
      // 1. Bezahlen
      this.gameState.prestige_punkte_verfügbar -= upgrade.cost;

      // 2. Status setzen
      const upgradeIndex = this.prestigeUpgrades.findIndex(
        (u) => u.id === upgrade.id,
      );
      if (upgradeIndex !== -1) {
        this.gameState.prestigeUpgradeStatus[upgradeIndex] = true;
      }

      // 3. Boni neu berechnen
      this.game.applyAllBoni();

      // ============================================================
      // 💥 URKNALL CHECK (ID 14)
      // ============================================================
      if (upgrade.id === 14) {
        this.game.triggerBigBang(); // <--- DAS LÖST DIE ANIMATION AUS
      }
      // ============================================================

      this.game.showNotification(`✅ Upgrade gekauft: ${upgrade.name}`, "success");
      announceNewConstellations(
        (t, type) => this.game.showNotification(t, type),
        doneBefore,
        completedConstellations(this.gameState.prestigeUpgradeStatus),
      );
      this.game.playBuySound(); // Sound abspielen (wenn du das Sound-System drin hast)
      this.saveSystem.save();

      // 4. UI Updates
      this.game.updatePrestigeUI();
      this.game.updateUI();
      this.game.renderPrestigeTree();
    } else {
      this.game.showNotification("🔒 Du brauchst mehr Prestige-Punkte!", "error");
    }
  }

  prestigeReset(): void {
    const pointsToGain = this.calculatePrestigeGain();

    if (pointsToGain <= 0) {
      this.game.showNotification("Nicht genug Smileys für Prestige!", "error");
      return;
    }

    if (
      !confirm(`Bist du sicher? Du erhältst ${pointsToGain} Prestige-Punkte.`)
    ) {
      return;
    }

    // RESET
    this.gameState.aktuelle_smileys = 0;
    this.gameState.totalSPS = 0;

    // Prestige-Punkte hinzufügen
    this.gameState.prestige_punkte_verfügbar =
      (this.gameState.prestige_punkte_verfügbar || 0) + pointsToGain;
    this.gameState.gesamt_prestige_punkte =
      (this.gameState.gesamt_prestige_punkte || 0) + pointsToGain;

    this.gameState.prestigeResets = (this.gameState.prestigeResets || 0) + 1;

    // Gebäude zurücksetzen
    this.gameState.buildingCounts = [
      ...buildingsData,
      ...uniqueBuildingsData,
    ].map(() => 0);

    this.gameState.buildingPrices = [
      ...buildingsData.map((item) => item.basePrice),
      ...uniqueBuildingsData.map((item) => item.basePrice),
    ];

    this.game.applyAllBoni();
    this.saveSystem.save();

    if (document.querySelector(".prestige-main")) {
      this.game.updatePrestigeUI();
    }

    this.game.showNotification(
      `Prestige durchgeführt! +${pointsToGain} Punkte`,
      "success",
    );
  }

  openPrestigeConfirmModal(): void {
    const pointsToGain = this.calculatePrestigeGain();

    if (pointsToGain <= 0) {
      this.game.showNotification("Nicht genug Smileys für Prestige!", "error");
      return;
    }

    // Modal-Text aktualisieren
    const lifetimeDisplay = document.getElementById(
      "prestige-lifetime-display",
    );
    const gainDisplay = document.getElementById("prestige-gain-display");

    if (lifetimeDisplay) {
      lifetimeDisplay.textContent = formatNumber(
        this.gameState.lifetime_smileys || 0,
      );
    }
    if (gainDisplay) {
      gainDisplay.textContent = formatNumber(pointsToGain);
    }

    // Modal öffnen
    this.game.openModal("prestige-modal");
  }

  setupPrestigeButtons(): void {
    // OHNE DOMContentLoaded, weil constructor schon nach DOM-Load läuft
    const resetBtn = document.getElementById("prestige_reset_button");

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        this.zeigePrestigeDetails();
      });
    } else {
      console.error("prestige_reset_button NICHT gefunden!");
    }

    // Skill-Tree Button
    const skillTreeBtn = document.getElementById("open_skill_tree_button");
    if (skillTreeBtn) {
      skillTreeBtn.addEventListener("click", () => {
        this.game.closeModal("prestige-shop-modal");
        this.game.openModal("skill_tree_modal");
        this.renderPrestigeTree();
      });
    }

    // Bestätigungs-Buttons im Prestige-Modal
    const confirmBtn = document.getElementById("btn-do-prestige");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        this.prestigeReset();
        this.game.closeModal("prestige-modal");
      });
    }

    const cancelBtn = document.getElementById("btn-cancel-prestige");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        this.game.closeModal("prestige-modal");
      });
    }

    // Respec Button
    const resetPrestigeUpgradesButton = document.getElementById(
      "reset_prestige_upgrades_button",
    );
    if (resetPrestigeUpgradesButton) {
      resetPrestigeUpgradesButton.addEventListener("click", () => {
        if (
          confirm(
            "Möchtest du wirklich alle investierten Punkte zurücksetzen? Du erhältst die Punkte zurück.",
          )
        ) {
          this.respecPrestigeUpgrades();
        }
      });
    }
  }

  respecPrestigeUpgrades(): void {
    let refundedPoints = 0;
    this.gameState.prestigeUpgradeStatus.forEach((bought, id) => {
      if (bought) {
        const upgrade = prestigeUpgrades.find((u) => u.id === id);
        if (upgrade) {
          refundedPoints += upgrade.cost;
        }
      }
    });

    if (refundedPoints > 0) {
      if (
        !confirm(
          "Möchtest du wirklich alle investierten Prestige-Punkte zurücksetzen?",
        )
      ) {
        return;
      }
      this.gameState.activePet = null;
      this.gameState.prestige_punkte_verfügbar += refundedPoints;
      this.gameState.prestigeUpgradeStatus.fill(false);
      this.game.applyAllBoni();
      this.saveSystem.save();
      this.updatePrestigeUI();
      this.renderPrestigeTree();
      this.game.updateUI();
      this.game.showNotification(
        `Reset erfolgreich! ${refundedPoints} Punkte erstattet.`,
        "success",
      );
    } else {
      this.game.showNotification("Du hast noch keine Punkte investiert.", "info");
    }
  }

  updatePrestigeUIView(): void {
    const prestigeAvailable = this.game.getById("prestige_punkte_verfügbar");
    const prestigeTotal = this.game.getById("gesamt_prestige_punkte");
    const currentSmileys = this.game.getById("aktuelle_smileys_prestige");
    const nextPoint = this.game.getById("next_prestige_point");
    const multiDisplay = this.game.getById("prestige_view_multi");

    if (prestigeAvailable)
      prestigeAvailable.innerText = formatNumber(
        this.gameState.prestige_punkte_verfügbar || 0,
      );
    if (prestigeTotal)
      prestigeTotal.innerText = formatNumber(
        this.gameState.gesamt_prestige_punkte || 0,
      );
    if (currentSmileys)
      currentSmileys.innerText = formatNumber(
        this.gameState.lifetime_smileys || 0,
      );
    if (multiDisplay)
      multiDisplay.innerText = `x${this.gameState.globalerPrestigeMultiplikator.toFixed(2)}`;

    const pointsToGain = this.calculatePrestigeGain();
    const currentTotalLevel =
      (this.gameState.gesamt_prestige_punkte || 0) + pointsToGain;
    const nextLevel = currentTotalLevel + 1;
    const nextPointRequirement = prestigeThreshold(nextLevel);

    if (nextPoint)
      nextPoint.innerText = formatNumber(nextPointRequirement);
  }

  triggerBigBang(): void {
    const overlay = this.game.getById("big-bang-overlay");
    if (!overlay) return;

    // 1. Sound (falls vorhanden)
    if (typeof this.game.playLevelUpSound === "function") {
      this.game.playLevelUpSound();
    }

    // 2. Visueller Flash (CSS Klasse hinzufügen)
    overlay.classList.add("flash-bang");

    // 3. Heftiges Wackeln
    document.body.classList.add("shake-effect");

    // 4. Dramatische Nachrichten
    setTimeout(() => {
      this.game.showNotification(
        "🌌 DAS UNIVERSUM WIRD NEU GESCHRIEBEN...",
        "success",
      );
    }, 200);

    setTimeout(() => {
      this.game.showNotification("🚀 PRODUKTION VERVIELFACHT!", "success");
      // Shake beenden
      document.body.classList.remove("shake-effect");
    }, 2000);

    // 5. Aufräumen (Klasse entfernen für nächsten Reset)
    setTimeout(() => {
      overlay.classList.remove("flash-bang");
    }, 3500);
  }
}

// Der Mixin hängt seine Methoden zur Laufzeit an PrestigeSystem; die
// Interface-Zusammenführung sagt TypeScript, welche Methoden dadurch da sind.
export interface PrestigeSystem extends PrestigeTreeMixin, PrestigeNavigationMixin, PrestigeChainMixin {}

applyMixin(PrestigeSystem, PrestigeTreeMixin);
applyMixin(PrestigeSystem, PrestigeNavigationMixin);
applyMixin(PrestigeSystem, PrestigeChainMixin);
