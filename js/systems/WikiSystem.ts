import {
  buildingsData,
  globalUpgrades,
  prestigeUpgrades,
  petsData,
  achievementsData,
} from "../data";
import type {
  Achievement,
  GameState,
  GlobalUpgrade,
  Pet,
  PetStat,
} from "../types";

/** Was WikiSystem vom Spiel braucht (SmileyGame erfüllt das). */
interface WikiHost {
  gameState: GameState;
  utils: { formatNumber(num: number): string };
  gemSystem: { renderGemShop(containerId: string): void };
  getById(id: string): HTMLElement | null;
  openModal(id: string): void;
  closeModal(id: string): void;
  getBuildingIcon(index: number): string;
  getUpgradeIcon(type: string): string;
  getGlobalUpgradeCost(upgrade: GlobalUpgrade): number;
  getClickStrength(): number;
  calculatePrestigeEffects(): { costReduction: number };
  getPointEfficiency(): number;
  calculatePetStat(pet: Pet, level: number): PetStat;
  renderMuseum(container: HTMLElement): void;
  createBuildingInfoElements(): void;
  createInfoGlobalUpgradeElements(): void;
  createPrestigeInfoList(): void;
  createInfoAchievementElements(): void;
  createInfoPetsElements(): void;
  createInfoStatsElements(): void;
}

interface StatEntry {
  label: string;
  value: string | number;
  detail?: string;
  highlight?: boolean;
}

export class WikiSystem {
  game: WikiHost;

  constructor(game: WikiHost) {
    this.game = game;
  }

  openWiki(): void {
    const modal = document.getElementById("wiki-modal");
    if (modal) {
      // ✅ RICHTIG: openModal verwenden (setzt is-open Klasse)
      this.game.openModal("wiki-modal");
      this.openWikiPage("buildings");

      // Close Button Event
      const closeBtn = document.getElementById("close-wiki-button");
      if (closeBtn) {
        // removeEventListener trick um doppelte Events zu vermeiden
        const newBtn = closeBtn.cloneNode(true) as HTMLElement;
        closeBtn.parentNode?.replaceChild(newBtn, closeBtn);
        newBtn.onclick = () => this.game.closeModal("wiki-modal"); // ✅ Auch closeModal verwenden
      }
    }
  }

  openWikiPage(pageName: string): void {
    const container = document.getElementById("wiki-content-area");
    if (!container) return;

    // 1. Sidebar Buttons aktualisieren (Highlight setzen)
    document.querySelectorAll(".wiki-nav-btn").forEach((btn) => {
      btn.classList.remove("active");
      if (btn.getAttribute("onclick")?.includes(pageName)) {
        btn.classList.add("active");
      }
    });

    // 2. Container leeren
    container.innerHTML = "";

    // 3. Temporären Wrapper erstellen
    const wrapper = document.createElement("div");
    wrapper.className = "info-grid";

    // Switch: Welcher Inhalt soll rein?
    switch (pageName) {
      case "buildings":
        wrapper.id = "info_buildings_container";
        container.appendChild(wrapper);
        this.game.createBuildingInfoElements();
        break;
      case "upgrades":
        wrapper.id = "info_global_upgrades_container";
        container.appendChild(wrapper);
        this.game.createInfoGlobalUpgradeElements();
        break;
      case "prestige":
        wrapper.id = "info_prestige_container";
        container.appendChild(wrapper);
        this.game.createPrestigeInfoList();
        break;
      case "achievements":
        wrapper.id = "info_achievements_container";
        container.appendChild(wrapper);
        this.game.createInfoAchievementElements();
        break;
      case "pets":
        wrapper.id = "info_pets_container";
        container.appendChild(wrapper);
        this.game.createInfoPetsElements();
        break;
      case "stats":
        wrapper.id = "info_stats_container";
        container.appendChild(wrapper);
        this.game.createInfoStatsElements();
        break;
      case "museum":
        wrapper.id = "museum_grid"; // WICHTIG: Die ID, die renderMuseum sucht
        container.appendChild(wrapper);
        this.game.renderMuseum(wrapper); // Ruft die Museum-Logik auf
        break;
      case "gem_empire":
        wrapper.id = "gem_shop_container";
        container.appendChild(wrapper);
        this.game.gemSystem.renderGemShop("gem_shop_container");
        break;
    }
  }

  setupInfoPageEventListeners(): void {
    // Veraltete Listener entfernt.
    // Das Wiki wird jetzt über openWiki() gesteuert.
    console.log("ℹ️ Info-System auf Smileypedia umgestellt.");

    // Listener für das Museum (falls noch nötig)
    const museumModal = this.game.getById("museum_modal");
    const closeMuseumBtn = this.game.getById("close_museum_button");
    if (closeMuseumBtn && museumModal) {
      closeMuseumBtn.onclick = () => (museumModal.style.display = "none");
    }
  }

  createBuildingInfoElements(): void {
    const container = this.game.getById("info_buildings_container");
    if (!container) return;

    container.innerHTML = "";
    container.className = "info-grid";

    // Wir nutzen die Standard-Liste
    const allBuildings = buildingsData;
    const globalMulti = this.game.gameState.globalerPrestigeMultiplikator;

    allBuildings.forEach((building, index) => {
      const item = document.createElement("div");
      item.className = "info-upgrade-item";

      // Icon & Besitz abrufen
      const icon = this.game.getBuildingIcon(index);
      const count = this.game.gameState.buildingCounts[index] || 0;

      // Werte berechnen
      const baseSPSPerUnit = building.baseSPS * (building.prestigeMulti || 1);
      const scaledSPSPerUnit = baseSPSPerUnit * globalMulti;
      const totalSPSFromBuilding = scaledSPSPerUnit * count;

      // Layout analog zum Hauptmenü, aber mit mehr Details
      item.innerHTML = `
                <div style="display:flex; align-items:center; gap:15px; margin-bottom:10px;">
                    <div style="font-size: 2.5rem; filter: drop-shadow(0 0 5px rgba(0,0,0,0.5)); min-width: 50px; text-align:center;">
                        ${icon}
                    </div>
                    <div style="flex:1;">
                        <h4 style="margin:0; font-size:1.1rem; color:var(--color-accent-blue);">${building.name}</h4>
                        <div style="font-size:0.85em; color:#FFD700; margin-top:2px;">
                            Im Besitz: <strong>${this.game.utils.formatNumber(count)}</strong>
                        </div>
                    </div>
                </div>

                <div style="font-size:0.85em; color:#ccc; border-top:1px solid #444; padding-top:8px; margin-top:5px;">
                    <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                        <span style="color:#888;">Basis SPS:</span>
                        <span>${this.game.utils.formatNumber(baseSPSPerUnit)}</span>
                    </div>
                     <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                        <span>Aktuell (Buffed):</span>
                        <span style="color:#fff; font-weight:bold;">${this.game.utils.formatNumber(scaledSPSPerUnit)}</span>
                    </div>
                    <div style="display:flex; justify-content:space-between; border-top:1px dashed #555; padding-top:4px; margin-top:4px; color:#4CAF50;">
                        <span>Gesamt-Ertrag:</span>
                        <strong>${this.game.utils.formatNumber(totalSPSFromBuilding)} SPS</strong>
                    </div>
                </div>
            `;
      container.appendChild(item);
    });
  }

  createInfoGlobalUpgradeElements(): void {
    const container = this.game.getById("info_global_upgrades_container");
    if (!container) return;

    container.innerHTML = "";
    container.className = "info-grid";

    globalUpgrades.forEach((u) => {
      const bought = this.game.gameState.researchStatus[u.id];

      // 1. Passendes Icon holen
      const icon = this.game.getUpgradeIcon(u.type);

      // 2. Name Fallback (Falls in js/data kein Name steht)
      let name = u.name;
      if (!name || name === "Unbekanntes Upgrade") {
        // Versuch, einen Namen aus der Beschreibung zu erraten oder generisch zu benennen
        if (u.type.includes("click")) name = "Klick-Booster";
        else if (u.type.includes("sps")) name = "Produktions-Boost";
        else name = "Technologie";
      }

      // 3. Karte erstellen
      const item = document.createElement("div");
      item.className = `info-upgrade-item ${bought ? "purchased" : "locked"}`;

      // Styling für Status
      const statusColor = bought ? "#4CAF50" : "#ff5252";
      const statusText = bought ? "ERFORSCHT" : "OFFEN";

      if (bought) {
        item.style.borderColor = "#4CAF50";
        item.style.background = "rgba(76, 175, 80, 0.05)";
      } else {
        item.style.borderColor = "#555";
        item.style.opacity = "0.8";
      }

      item.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:10px;">
                    <div style="font-size:2em;">${icon}</div>
                    <div style="font-size:0.7em; font-weight:bold; color:${statusColor}; border:1px solid ${statusColor}; padding:2px 6px; border-radius:4px;">
                        ${statusText}
                    </div>
                </div>
                
                <h4 style="margin:0 0 5px 0; font-size:1rem; color:#fff; min-height:1.2em;">
                    ${name}
                </h4>
                
                <p style="font-size:0.85em; color:#ccc; min-height:40px; margin-bottom:10px;">
                    ${u.description}
                </p>
                
                ${
                  !bought
                    ? `
                <div style="border-top:1px solid rgba(255,255,255,0.1); padding-top:8px; font-size:0.9em; color:#FFD700; display:flex; justify-content:space-between;">
                    <span>Kosten:</span>
                    <strong>${this.game.utils.formatNumber(this.game.getGlobalUpgradeCost(u))}</strong>
                </div>`
                    : ""
                }
            `;
      container.appendChild(item);
    });
  }

  createInfoAchievementElements(): void {
    const container = this.game.getById("info_achievements_container");
    if (!container) return;

    container.innerHTML = "";
    container.className = "info-grid"; // <--- WICHTIG

    achievementsData.forEach((a, i) => {
      const unlocked = this.game.gameState.achievementsUnlocked[i];
      const item = document.createElement("div");
      item.className = `info-upgrade-item ${unlocked ? "purchased" : "locked"}`;
      if (!unlocked) item.style.opacity = "0.5";

      item.innerHTML = `
                <h4 style="color:${unlocked ? "#FFD700" : "#888"}">${unlocked ? "🏆" : "🔒"} ${a.name}</h4>
                <p>${a.description}</p>
                ${unlocked ? '<span style="color:#4CAF50; font-size:0.8em">Freigeschaltet!</span>' : ""}
            `;
      container.appendChild(item);
    });
  }

  createPrestigeInfoList(): void {
    const container = this.game.getById("info_prestige_container");
    if (!container) return;
    container.className = "info-grid";
    container.innerHTML = "";
    prestigeUpgrades.forEach((upgrade) => {
      const isPurchased = this.game.gameState.prestigeUpgradeStatus[upgrade.id];
      let icon = "★";
      if (upgrade.type === "unlock_pets") icon = "🐾";
      if (upgrade.type === "unlock_mine") icon = "💎";
      if (upgrade.type === "unlock_guilds") icon = "⚔️";
      if (upgrade.type === "click_mult") icon = "👆";
      if (upgrade.type === "sps_mult") icon = "⚡";

      const item = document.createElement("div");
      item.className = `info-upgrade-item ${isPurchased ? "bought-upgrade" : ""}`;
      if (!isPurchased) {
        item.style.borderColor = "#555";
        item.style.opacity = "0.9";
      }
      item.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                    <h3 style="margin:0; font-size:1.1rem; color:${isPurchased ? "#fff" : "#aaa"};">
                        ${icon} ${upgrade.name}
                    </h3>
                    ${isPurchased ? '<span style="color:#4CAF50;">✔ Gekauft</span>' : ""}
                </div>
                <p style="min-height:40px;">${upgrade.description}</p>
                <div style="border-top:1px solid rgba(255,255,255,0.1); padding-top:5px; margin-top:5px; font-size:0.9em;">
                    <strong>Kosten:</strong> <span style="color:#FFD700;">${this.game.utils.formatNumber(upgrade.cost)}</span> Punkte
                </div>
            `;
      container.appendChild(item);
    });
  }

  createInfoStatsElements(): void {
    const container = this.game.getById("info_stats_container");
    if (!container) return;

    container.innerHTML = "";
    container.className = "info-grid"; // Grid Layout beibehalten

    // --- BERECHNUNGEN (Bleiben gleich) ---
    const prestige = this.game.calculatePrestigeEffects();
    const globalRed = this.game.gameState.globalCostReduction || 0;
    const guildRed = this.game.gameState.guildCostReduction || 0;
    const prestigeRed = prestige.costReduction || 0;
    let petBuildingRed = 0;
    let petUpgradeRed = 0;
    let activePetName = "Keins";

    if (this.game.gameState.activePet) {
      const pet = petsData.find((p) => p.id === this.game.gameState.activePet);
      if (pet) {
        activePetName = pet.name;
        const level = this.game.gameState.petLevels[pet.id] || 0;
        const stats = this.game.calculatePetStat(pet, level);
        if (pet.effectType === "cost_reduction_buildings")
          petBuildingRed = stats.currentEffect;
        if (pet.effectType === "cost_reduction_upgrades")
          petUpgradeRed = stats.currentEffect;
      }
    }

    const totalBuildingMult =
      (1 - globalRed) *
      (1 - guildRed) *
      (1 - prestigeRed) *
      (1 - petBuildingRed);
    const totalUpgradeMult =
      (1 - globalRed) *
      (1 - guildRed) *
      (1 - prestigeRed) *
      (1 - petUpgradeRed);
    const totalBuildingRed = (1 - totalBuildingMult) * 100;
    const totalUpgradeRed = (1 - totalUpgradeMult) * 100;

    const eff = this.game.getPointEfficiency();
    const points = this.game.gameState.gesamt_prestige_punkte || 0;
    const multPoints = 1 + points * eff;
    const resets = this.game.gameState.prestigeResets || 0;
    const resetBonusVal = this.game.gameState.prestigeResetBonus || 0.01;
    const multResets = 1 + resets * resetBonusVal;
    const multGuild = 1 + (this.game.gameState.guildSPSMultiplier || 0);
    const totalGlobal = this.game.gameState.globalerPrestigeMultiplikator || 1;

    // Versuchen, den reinen Upgrade-Multiplikator zu isolieren
    const divisor = multPoints * multResets * multGuild || 1;
    const multUpgrades = totalGlobal / divisor;

    const fmt = (val: number) => (val * 100).toFixed(1) + "%";
    const xFmt = (val: number) => "x" + val.toFixed(2);

    // --- LISTE DER STATS ---
    const stats: StatEntry[] = [
      {
        label: "💰 Aktuelle Smileys",
        value: this.game.utils.formatNumber(this.game.gameState.aktuelle_smileys),
      },
      {
        label: "🏦 Lifetime Smileys",
        value: this.game.utils.formatNumber(this.game.gameState.lifetime_smileys),
      },
      {
        label: "💎 Diamanten",
        value: this.game.utils.formatNumber(this.game.gameState.diamanten),
      },
      {
        label: "⚡ Smileys pro Sekunde",
        value: this.game.utils.formatNumber(this.game.gameState.totalSPS),
        highlight: true,
      },
      {
        label: "👆 Klick-Stärke",
        value: this.game.utils.formatNumber(this.game.getClickStrength()),
      },
      {
        label: "🔥 Kritische Treffer",
        value: `${fmt(this.game.gameState.critChance)} Chance / ${this.game.gameState.critDamageMult}x Schaden`,
      },
      {
        label: "📉 Gebäude-Rabatt",
        value: totalBuildingRed.toFixed(2) + "%",
        detail: `Prestige: ${fmt(prestigeRed)} | Gilde: ${fmt(guildRed)} | Shop: ${fmt(globalRed)} | Pet: ${fmt(petBuildingRed)}`,
        highlight: totalBuildingRed > 0,
      },
      {
        label: "📉 Upgrade-Rabatt",
        value: totalUpgradeRed.toFixed(2) + "%",
        detail: `Prestige: ${fmt(prestigeRed)} | Gilde: ${fmt(guildRed)} | Shop: ${fmt(globalRed)} | Pet: ${fmt(petUpgradeRed)}`,
        highlight: totalUpgradeRed > 0,
      },
      {
        label: "🚀 Produktions-Bonus",
        value: xFmt(totalGlobal),
        detail: `Punkte: ${xFmt(multPoints)} | Resets: ${xFmt(multResets)} | Upgrades: ${xFmt(multUpgrades)} | Gilde: ${xFmt(multGuild)}`,
        highlight: true,
      },
      {
        label: "🌟 Prestige Effizienz",
        value: fmt(eff),
        detail: `Bonus pro Prestige-Punkt (Basis + Upgrades)`,
      },
      { label: "🏆 Prestige Resets", value: this.game.gameState.prestigeResets },
      { label: "🐶 Aktives Pet", value: activePetName },
    ];

    // --- RENDERING ---
    stats.forEach((stat) => {
      const item = document.createElement("div");
      item.className = "info-upgrade-item";
      if (stat.highlight) item.style.borderColor = "#009ffd";

      let html = `
                <h4 style="margin:0 0 5px 0; color:#aaa; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 1px;">
                    ${stat.label}
                </h4>
                <div style="font-size:1.3rem; font-weight:bold; color:${stat.highlight ? "#009ffd" : "#fff"};">
                    ${stat.value}
                </div>
            `;
      if (stat.detail) {
        html += `<div style="font-size:0.75rem; color:#888; margin-top:3px;">${stat.detail}</div>`;
      }
      item.innerHTML = html;
      container.appendChild(item);
    });

    // HIER WURDE DER TEIL MIT DEN BALKEN ENTFERNT
  }

  getAchievementBonusText(bonus: Achievement["bonus"]): string {
    switch (bonus.type) {
      case "sps_mult":
        return `+${bonus.value * 100}% SPS`;
      case "click_mult":
        return `+${bonus.value * 100}% Klickkraft`;
      case "global_mult":
        return `+${bonus.value * 100}% auf Alles`;
      case "prestige_efficiency":
        return `+${bonus.value * 100}% Prestige-Effekt`;
      // 👇 DAS HIER IST NEU 👇
      case "mine_boost":
        return `+${bonus.value * 100}% Minen-Ertrag`;
      case "cost_reduction_global":
        return `-${bonus.value * 100}% Kosten`;
      default:
        return "Permanenter Bonus";
    }
  }
}
