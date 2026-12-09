// js/systems/ProgressSystem.ts

import { formatNumber } from "../../core/format";
import { describeAchievementBonus } from "../../core/Mechanicalc";
import { globalUpgrades, petsData, achievementsData } from "../../data";
import type { GlobalUpgrade } from "../../core/types";
import type { SmileyGame } from "../../core/SG";

export class ProgressSystem {
  game: SmileyGame;

  constructor(game: SmileyGame) {
    this.game = game;
  }

  getGlobalUpgradeCost(upgrade: GlobalUpgrade): number {
    let price = upgrade.cost;
    let discount = 0;

    discount += this.game.calculatePrestigeEffects().costReduction || 0;
    if (this.game.gameState.activePet) {
      const pet = petsData.find((p) => p.id === this.game.gameState.activePet);
      if (pet && pet.effectType === "cost_reduction_upgrades") {
        const level = this.game.gameState.petLevels[pet.id] || 0;
        if (level > 0) {
          const stats = this.game.calculatePetStat(pet, level);
          discount += stats.currentEffect;
        }
      }
    }
    if (discount > 0.9) discount = 0.9;
    return Math.ceil(price * (1 - discount));
  }

  /**
   * Zeigt immer nur EIN Upgrade: das günstigste, das gerade verfügbar ist
   * (global oder für ein Gebäude, das man besitzt). Dadurch gibt es keine
   * Auswahl und keine Reihenfolge nach Typ – nach jedem Kauf rückt das
   * nächstgünstigste nach. Der Eintrag wird nur neu aufgebaut, wenn sich das
   * Upgrade ändert; sonst werden Kosten und Leistbarkeit direkt aktualisiert.
   */
  getNextGlobalUpgrade(): GlobalUpgrade | null {
    let next: GlobalUpgrade | null = null;
    let nextCost = Infinity;
    for (const upgrade of globalUpgrades) {
      if (this.game.gameState.researchStatus[upgrade.id]) continue;
      const bIndex = upgrade.buildingIndex ?? -1;
      if (bIndex >= 0 && !(this.game.gameState.buildingCounts[bIndex] > 0)) continue;
      const cost = this.getGlobalUpgradeCost(upgrade);
      if (
        cost < nextCost ||
        (cost === nextCost && next && upgrade.id < next.id)
      ) {
        next = upgrade;
        nextCost = cost;
      }
    }
    return next;
  }

  updateGlobalUpgradeUI() {
    const container = this.game.getById("global-upgrades-container");
    if (!container) return;

    const upgrade = this.getNextGlobalUpgrade();
    if (!upgrade) {
      container.dataset.upgradeId = "";
      container.innerHTML =
        '<div style="padding:20px; color:#888; text-align:center;">Alle Upgrades erforscht!</div>';
      return;
    }

    const finalCost = this.getGlobalUpgradeCost(upgrade);
    const canAfford = this.game.gameState.aktuelle_smileys >= finalCost;

    // Gleiches Upgrade wie zuletzt: nur Kosten und Zustand nachziehen
    const existing = container.querySelector<HTMLElement>(".research-item");
    if (existing && container.dataset.upgradeId === String(upgrade.id)) {
      existing.classList.toggle("affordable", canAfford);
      const costEl = existing.querySelector<HTMLElement>(".research-cost");
      if (costEl) {
        costEl.innerText = formatNumber(finalCost);
        costEl.style.color = canAfford ? "#4CAF50" : "#ff5252";
      }
      const btn =
        existing.querySelector<HTMLButtonElement>(".btn-buy-research");
      if (btn) btn.disabled = !canAfford;
      return;
    }

    container.dataset.upgradeId = String(upgrade.id);
    container.innerHTML = "";

    const div = document.createElement("div");
    div.className = `research-item ${canAfford ? "affordable" : ""}`;
    div.innerHTML = `
                <div class="research-content">
                    <div class="research-title-row">
                        <span class="research-name">✨ ${upgrade.name || "Upgrade"}</span>
                    </div>
                    <div class="research-desc">${upgrade.description}</div>
                </div>
                <div class="research-action">
                    <span class="research-cost" style="color: ${canAfford ? "#4CAF50" : "#ff5252"};">
                        ${formatNumber(finalCost)}
                    </span>
                    <button class="btn-buy-research" ${canAfford ? "" : "disabled"}>
                        Kaufen
                    </button>
                </div>
            `;
    const btn = div.querySelector<HTMLButtonElement>(".btn-buy-research");
    if (btn) btn.onclick = () => this.kaufeGlobalUpgrade(upgrade.id);
    container.appendChild(div);
  }

  kaufeGlobalUpgrade(id: number): void {
    const upgrade = globalUpgrades.find((u) => u.id === id);
    if (!upgrade) return;
    if (this.game.gameState.researchStatus[upgrade.id]) {
      this.game.showNotification("Bereits gekauft!", "info");
      return;
    }
    let finalCost = this.getGlobalUpgradeCost(upgrade);
    if (this.game.gameState.aktuelle_smileys >= finalCost) {
      this.game.gameState.aktuelle_smileys -= finalCost;
      this.game.gameState.researchStatus[upgrade.id] = true;
      this.game.applyAllBoni();
      this.game.saveSystem.save();
      this.game.updateUI();
      this.updateGlobalUpgradeUI();
      this.game.showNotification(
        `✅ Upgrade gekauft: ${upgrade.name || "Upgrade"}`,
        "success",
      );
    } else {
      this.game.showNotification("❌ Nicht genug Smileys!", "error");
    }
  }

  checkAchievements() {
    achievementsData.forEach((achievement, index) => {
      // Wenn schon freigeschaltet, überspringen
      if (this.game.gameState.achievementsUnlocked[index]) return;

      let isMet = false;
      const req = achievement.requirement;
      const value = Number(req.value);
      const target = req.target ?? 0;

      switch (req.type) {
        // --- BASIS ---
        case "building_count":
          if (this.game.gameState.buildingCounts[target] >= value) isMet = true;
          break;
        case "total_clicks":
          if (this.game.gameState.totalClicksLifetime >= value) isMet = true;
          break;
        case "lifetime_smileys":
          if (this.game.gameState.lifetime_smileys >= value) isMet = true;
          break;

        // --- FORTSCHRITT ---
        case "sps_reach":
          if (this.game.gameState.totalSPS >= value) isMet = true;
          break;
        case "total_buildings": // Summe aller Gebäude
          const total = this.game.gameState.buildingCounts.reduce(
            (a, b) => a + b,
            0,
          );
          if (total >= value) isMet = true;
          break;

        // --- PRESTIGE & DIAMANTEN ---
        case "prestige_count":
          if (this.game.gameState.prestigeResets >= value) isMet = true;
          break;
        case "prestige_points_held": // Punkte auf der Hand
          if (this.game.gameState.prestige_punkte_verfügbar >= value) isMet = true;
          break;
        case "diamond_count":
          if (this.game.gameState.diamanten >= value) isMet = true;
          break;

        // --- GILDE ---
        case "guild_joined":
          if (this.game.gameState.guildName !== null) isMet = true;
          break;
        case "guild_level":
          if (this.game.gameState.guildLevel >= value) isMet = true;
          break;

        // --- STATS ---
        case "crit_chance_reach": // Kritische Chance
          if (this.game.gameState.critChance >= value) isMet = true;
          break;
        // --- GEHEIMNISSE ---
        case "artifact_count":
          if (
            this.game.gameState.collectedArtifacts &&
            this.game.gameState.collectedArtifacts.length >= value
          )
            isMet = true;
          break;
        case "blackmarket_purchases":
          let gemUpsCount = 0;
          if (this.game.gameState.gemUpgrades) {
            gemUpsCount = Object.values(this.game.gameState.gemUpgrades).reduce(
              (a, b) => a + b,
              0,
            );
          }
          if (gemUpsCount >= value) isMet = true;
          break;

        // --- SÖLDNER ---
        case "mercenary_count":
          if (
            this.game.gameState.guildMercenaries &&
            this.game.gameState.guildMercenaries.length >= value
          )
            isMet = true;
          break;
        case "mercenary_level":
          if (
            this.game.gameState.guildMercenaries &&
            this.game.gameState.guildMercenaries.some((m) => m.level >= value)
          )
            isMet = true;
          break;
      }

      if (isMet) {
        this.game.gameState.achievementsUnlocked[index] = true;
        this.game.showNotification(
          `🏆 ERFOLG: ${achievement.name} (${describeAchievementBonus(achievement.bonus)})`,
          "success",
        );
        this.game.triggerShake("show_achievements_button");
        this.game.applyAllBoni();
        this.game.saveSystem.save();
      }
    });
  }

  checkFeatureUnlocks() {
    const hasPets = this.game.gameState.petsUnlocked;
    const hasMine = this.game.gameState.diamondMineUnlocked;
    const hasGuilds = this.game.gameState.guildsUnlocked;

    // Pet Shop Button (Unterstrich!)
    const btnPets = document.getElementById("open_pet_shop_button");
    if (btnPets) {
      // Wenn freigeschaltet -> flex, sonst none
      btnPets.style.display = hasPets ? "flex" : "none";
    }

    // Mine Button
    const btnMine = document.getElementById("open_diamond_mine_button");
    if (btnMine) {
      btnMine.style.display = hasMine ? "flex" : "none";
    }

    // Guilds Button
    const btnGuilds = document.getElementById("open_guilds_button");
    if (btnGuilds) {
      btnGuilds.style.display = hasGuilds ? "flex" : "none";
    }

    // HINWEIS: Market, Skins und Erfolge sind IMMER sichtbar,
    // daher müssen sie hier nicht behandelt werden.
  }
}
