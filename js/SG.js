// js/SG.js

import { createInitialGameState } from "./GameState.js";
import { Utils } from "./Utils.js";
import { GameInitializer } from "./GameInitializer.js";
import {
  buildingsData,
  uniqueBuildingsData,
  globalUpgrades,
  prestigeUpgrades,
  petsData,
  achievementsData,
  artifactsData,
} from "../data.js";

// ================================================================================================================
// === SmileyGame.js: Hauptspielklasse (Final & Friendly Version) ===
// ================================================================================================================

// Cloud/Firebase getrennt laden: Fällt die CDN aus (offline, blockiert), läuft das Spiel trotzdem.
import("../firebase-logic.js").catch((err) =>
  console.warn("Cloud-Funktionen nicht verfügbar:", err.message),
);

document.addEventListener("DOMContentLoaded", async () => {
  if (window.gameInstance) {
    console.log("Spiel läuft bereits.");
    return;
  }

  console.log("Starte SmileyGame...");

  const game = new SmileyGame();
  window.gameInstance = game;

  await game.init();

  console.log(
    "✅ SmileyGame gestartet und global als 'gameInstance' verfügbar!",
  );
});

class SmileyGame {
  // ================================================================================================================
  // 0. KLASSE & CONSTRUCTOR
  // ================================================================================================================

  constructor() {
    this.prestigeUpgrades = prestigeUpgrades;
    this.artifactsData = artifactsData;

    this.currentBuyAmount = 1;
    this.selectedBuyAmount = 1;

    this.activeModals = new Set();

    this.gameState = createInitialGameState({
      buildingsData,
      uniqueBuildingsData,
      globalUpgrades,
      prestigeUpgrades: this.prestigeUpgrades,
      achievementsData,
    });

    this.productionInterval = null;
    this.uiInterval = null;
    this.saveInterval = null;

    this.treeX = 0;
    this.treeY = 0;
    this.treeZoom = 1;

    this.systems = {};
    this.initializer = new GameInitializer(this);
  }

  async init() {
    this.initializer = new GameInitializer(this);
    await this.initializer.init();
  }

  getById(id) {
    return document.getElementById(id);
  }

  // ================================================================================================================
  // 2. ÜBERGANGS AUFRUFE
  // ================================================================================================================

  formatNumber(num) {
    return this.utils.formatNumber(num);
  }

  // --- Speichern & Laden (SaveSystem) ---
  speichereSpiel() {
    this.saveSystem.save();
    this.syncGuildStats();
  }

  saveGame(returnOnly = false) {
    if (returnOnly) return this.saveSystem.createSaveData();
    this.saveSystem.save();
  }

  loadGame(saveData) {
    if (!saveData) return;
    this.saveSystem.applySaveData(saveData);
    this.skinSystem.updateSmileyAppearance();
    this.updateUI();
  }

  // --- Berechnungen (Mechanicalc) ---
  applyAllBoni() {
    this.mechanicalc.applyAllBoni();
  }

  calculatePrestigeEffects() {
    return this.mechanicalc.calculatePrestigeEffects();
  }

  computeTotalSPS() {
    return this.mechanicalc.computeTotalSPS();
  }

  getSmileysPerSecond() {
    return this.mechanicalc.getSmileysPerSecond();
  }

  // --- Hintergrundprozesse (Utils) ---
  startIntervals() {
    this.utils.startIntervals();
  }

  checkOfflineProgress() {
    this.utils.checkOfflineProgress();
  }

  // --- Modals ---
  openModal(id) {
    this.modalSystem.open(id);
  }

  closeModal(id) {
    this.modalSystem.close(id);
  }

  // --- Wiki ---
  openWiki() {
    this.wikiSystem.openWiki();
  }

  openWikiPage(pageName) {
    this.wikiSystem.openWikiPage(pageName);
  }

  // --- Sound ---
  playClickSound() {
    this.soundSystem.playClickSound();
  }

  playLevelUpSound() {
    this.soundSystem.playLevelUpSound();
  }

  playBuySound() {
    this.soundSystem.playBuySound();
  }

  playAchievementSound() {
    this.soundSystem.playAchievementSound();
  }

  // --- Prestige ---
  calculatePrestigeGain() {
    return this.prestigeSystem.calculatePrestigeGain();
  }

  canBuyPrestigeUpgrade(upgrade) {
    return this.prestigeSystem.canBuyPrestigeUpgrade(upgrade);
  }

  tryBuyPrestigeUpgrade(upgrade) {
    return this.prestigeSystem.tryBuyPrestigeUpgrade(upgrade);
  }

  prestigeReset() {
    this.prestigeSystem.prestigeReset();
  }

  zeigePrestigeDetails(...args) {
    return this.prestigeSystem.zeigePrestigeDetails(...args);
  }

  createBuildingElements() {
    this.buildingSystem.createBuildingElements();
  }

  updateBuildingUI() {
    this.buildingSystem.updateBuildingUI();
  }

  getBuildingCost(index, count) {
    return this.buildingSystem.getBuildingCost(index, count);
  }

  getBuildingIcon(index) {
    return this.buildingSystem.getBuildingIcon(index);
  }

  kaufeMehrereGebaeude(index, amount) {
    this.buildingSystem.kaufeMehrereGebaeude(index, amount);
  }

  // ================================================================================================================
  // 2. SPEICHERUNG & HILFSFUNKTIONEN
  // ================================================================================================================

  syncGuildStats() {
    this.chatSystem.syncGuildStats();
  }

  addSmileys(menge) {
    if (!menge || menge <= 0) return;
    this.gameState.aktuelle_smileys += menge;
    if (!this.gameState.lifetime_smileys) this.gameState.lifetime_smileys = 0;
    this.gameState.lifetime_smileys += menge;
  }

  getGlobalUpgradeCost(upgrade) {
    let price = upgrade.cost;
    let discount = 0;

    const prestigeEffects =
      typeof this.calculatePrestigeEffects === "function"
        ? this.calculatePrestigeEffects()
        : { costReduction: 0 };

    if (prestigeEffects && prestigeEffects.costReduction) {
      discount += prestigeEffects.costReduction;
    }
    if (this.gameState.activePet) {
      const pet = petsData.find((p) => p.id === this.gameState.activePet);
      if (pet && pet.effectType === "cost_reduction_upgrades") {
        const level = this.gameState.petLevels[pet.id] || 0;
        if (level > 0) {
          const stats = this.calculatePetStat(pet, level);
          discount += stats.currentEffect;
        }
      }
    }
    if (discount > 0.9) discount = 0.9;
    return Math.ceil(price * (1 - discount));
  }

  spawnFloatingText(event, amount, type = "normal") {
    let x = event ? event.clientX : window.innerWidth / 2;
    let y = event ? event.clientY : window.innerHeight / 2;
    const randomX = (Math.random() - 0.5) * 40;
    const randomY = (Math.random() - 0.5) * 40;
    const el = document.createElement("div");
    el.className = `floating-text ${type}`;
    if (type === "boss-damage") {
      el.innerText = `-${this.utils.formatNumber(amount)}`;
    } else {
      el.innerText = `+${this.utils.formatNumber(amount)}`;
    }
    el.style.left = `${x + randomX}px`;
    el.style.top = `${y + randomY}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  triggerShake(elementId) {
    const el = this.getById(elementId);
    if (!el) return;

    el.classList.remove("shake-effect");
    el.classList.remove("boss-hit-effect");
    void el.offsetWidth;

    if (elementId === "guilds-content") {
      el.classList.add("boss-hit-effect");
    } else {
      el.classList.add("shake-effect");
    }

    setTimeout(() => {
      if (el) {
        el.classList.remove("shake-effect");
        el.classList.remove("boss-hit-effect");
      }
    }, 300);
  }

  triggerBigBang() {
    return this.prestigeSystem.triggerBigBang();
  }

  // ================================================================================================================
  // 3. KERNLOGIK (Kauf & Reset)
  // ================================================================================================================

  klickeSmiley(e) {
    // --- 1. COMBO LOGIK & PRESTIGE CHECKS ---
    if (!this.comboCount) this.comboCount = 0;

    let maxCombo = 3.0;
    let comboTime = 2000;
    let comboGain = 1; // Basis: 1 Klick = 1 Combo-Punkt

    // Check: Prestige ID 15 (Combo-Rausch) -> Combo steigt 50% schneller
    if (
      this.gameState.prestigeUpgradeStatus &&
      this.gameState.prestigeUpgradeStatus[15]
    )
      comboGain = 1.5;

    // Check: Global Upgrade IDs (aus data.js)
    if (this.gameState.researchStatus && this.gameState.researchStatus[110])
      comboTime = 4000;
    if (this.gameState.researchStatus && this.gameState.researchStatus[111])
      maxCombo = 5.0;

    // Check: Prestige ID 17 (Ewige Combo) -> +2 Sek Zeitfenster
    if (
      this.gameState.prestigeUpgradeStatus &&
      this.gameState.prestigeUpgradeStatus[17]
    )
      comboTime += 2000;

    this.comboCount += comboGain;
    this.comboMulti = Math.min(maxCombo, 1 + Math.sqrt(this.comboCount) * 0.15);

    // Combo-Reset Timer
    clearTimeout(this.comboTimer);
    this.comboTimer = setTimeout(() => {
      this.comboCount = 0;
      this.comboMulti = 1.0;
      this.updateUI();
    }, comboTime);

    // --- 2. BERECHNUNG ---
    let baseClick = this.getClickStrength();

    // Check: Prestige ID 5 (Synergie) -> 1% der SPS zum Klick addieren
    if (
      this.gameState.prestigeUpgradeStatus &&
      this.gameState.prestigeUpgradeStatus[5]
    ) {
      baseClick += this.gameState.totalSPS * 0.01;
    }

    let damage = baseClick * this.comboMulti;
    let isCrit = false;

    // Crit Check
    if (
      this.gameState.skills &&
      this.gameState.skills.critStorm &&
      this.gameState.skills.critStorm.active
    ) {
      isCrit = true;
      damage *= this.gameState.critDamageMult;
    } else if (
      this.gameState.critChance > 0 &&
      Math.random() < this.gameState.critChance
    ) {
      damage *= this.gameState.critDamageMult;
      isCrit = true;
    }

    // --- 3. GUTSCHRIFT ---
    this.addSmileys(damage);
    this.gameState.totalClicksLifetime++;
    this.playClickSound();

    // ====================================================
    // 👾 NEU: GLITCH DROP CHANCE (Corrupted Smileys)
    // ====================================================
    // 0.2% Chance (1 zu 500) bei jedem Klick
    if (Math.random() < 0.002) {
      this.gameState.gems = (this.gameState.gems || 0) + 1;

      // Kleines visuelles Feedback
      if (e) {
        // Zeigt "+1 👾" in Neon-Lila an der Mausposition
        this.spawnFloatingText("+1 👾", "glitch");
      }
      this.showNotification(
        "SYSTEM GLITCH! Corrupted Smiley gefunden.",
        "success",
      );
    }
    // ====================================================

    // --- 4. ANIMATIONEN & EFFEKTE ---
    if (e) {
      this.animateSmiley();
      this.createClickParticles(e);
      let text = this.utils.formatNumber(damage);
      this.showClickEffect(e, text, isCrit ? "crit" : "normal");
      if (isCrit) this.triggerShake("smiley_button");
    }

    this.checkAchievements();
    this.updateUI();
  }

  createClickParticles(e) {
    // Deine Branding-Farben: Rot (#6b0504), Hellblau (#009ffd), Dunkelblau (#011638)
    const colors = ["#6b0504", "#009ffd", "#011638", "#ffffff"];
    const particleCount = 6; // Anzahl der Teilchen pro Klick

    for (let i = 0; i < particleCount; i++) {
      const p = document.createElement("div");
      p.className = "click-particle";

      // Zufälliges Icon (Punkt, kleiner Smiley oder Stern)
      const icons = ["•", "😊", "✨"];
      p.innerText = icons[Math.floor(Math.random() * icons.length)];

      // Zufällige Flugrichtung berechnen
      const angle = Math.random() * Math.PI * 2;
      const dist = 40 + Math.random() * 80;
      const tx = Math.cos(angle) * dist + "px";
      const ty = Math.sin(angle) * dist + "px";

      // CSS Variablen setzen
      p.style.setProperty("--tw-x", tx);
      p.style.setProperty("--tw-y", ty);

      // Startposition am Mauszeiger
      p.style.left = e.clientX + "px";
      p.style.top = e.clientY + "px";
      p.style.color = colors[Math.floor(Math.random() * colors.length)];

      document.body.appendChild(p);

      // Nach der Animation löschen
      setTimeout(() => p.remove(), 800);
    }
  }

  getClickStrength() {
    let strength =
      this.gameState.klickKraft * this.gameState.klickKraftMultiplier;
    const prestigeEffects = this.calculatePrestigeEffects();

    if (prestigeEffects) {
      strength *= prestigeEffects.clickMultiplier;
    }
    if (this.gameState.globalerPrestigeMultiplikator > 1) {
      strength *= this.gameState.globalerPrestigeMultiplikator;
    }

    strength *= this.gameState.godModeMultiplier;

    // --- SKILL BOOSTS FÜR KLICKS ---
    if (this.gameState.skills && this.gameState.skills.frenzy.active) {
      strength *= 5;
    }

    if (this.gameState.skills && this.gameState.skills.shards.active) {
      strength += this.gameState.totalSPS * 0.2;
    }

    if (this.gameState.clickSPSRatio > 0) {
      strength += this.gameState.totalSPS * this.gameState.clickSPSRatio;
    }

    // --- NEU: Hype-Train (Building Synergy) ---
    // ID 17: Je mehr Gebäude, desto stärker der Klick
    if (prestigeEffects.buildingSynergy > 0) {
      const totalBuildings = this.gameState.buildingCounts.reduce(
        (a, b) => a + b,
        0,
      );
      const synergyMult = 1 + totalBuildings * prestigeEffects.buildingSynergy;
      strength *= synergyMult;
    }

    return Math.floor(strength);
  }

  updateGlobalUpgradeUI() {
    const container = this.getById("global-upgrades-container");
    if (!container) return;
    container.innerHTML = "";

    // Wir sammeln alle noch nicht gekauften Upgrades
    const upgradesToRender = [];

    globalUpgrades.forEach((upgrade) => {
      // Prüfen, ob das Upgrade noch NICHT gekauft wurde
      if (!this.gameState.researchStatus[upgrade.id]) {
        const bIndex = upgrade.buildingIndex;

        // Logik: Anzeigen wenn global (-1/undefined) ODER wenn man das Gebäude besitzt
        const isGlobal = bIndex === undefined || bIndex === -1;
        const hasBuilding =
          bIndex >= 0 && this.gameState.buildingCounts[bIndex] > 0;

        if (isGlobal || hasBuilding) {
          upgradesToRender.push(upgrade);
        }
      }
    });

    // Wenn gar nichts da ist
    if (upgradesToRender.length === 0) {
      container.innerHTML =
        '<div style="padding:20px; color:#888; text-align:center;">Alle Upgrades erforscht!</div>';
      return;
    }

    // Nur die ersten 5 anzeigen
    upgradesToRender.slice(0, 5).forEach((upgrade) => {
      const finalCost = this.getGlobalUpgradeCost(upgrade);
      const canAfford = this.gameState.aktuelle_smileys >= finalCost;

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
                        ${this.utils.formatNumber(finalCost)}
                    </span>
                    <button class="btn-buy-research" ${canAfford ? "" : "disabled"}>
                        Kaufen
                    </button>
                </div>
            `;

      // WICHTIG: Klick-Event hier anhängen!
      const btn = div.querySelector(".btn-buy-research");
      if (btn) {
        btn.onclick = () => this.kaufeGlobalUpgrade(upgrade.id);
      }

      container.appendChild(div);
    });
  }

  kaufeGlobalUpgrade(id) {
    const upgrade = globalUpgrades.find((u) => u.id === id);
    if (!upgrade) return;
    if (this.gameState.researchStatus[upgrade.id]) {
      this.showNotification("Bereits gekauft!", "info");
      return;
    }
    let finalCost = this.getGlobalUpgradeCost(upgrade);
    if (this.gameState.aktuelle_smileys >= finalCost) {
      this.gameState.aktuelle_smileys -= finalCost;
      this.gameState.researchStatus[upgrade.id] = true;
      this.applyAllBoni();
      this.saveSystem.save();
      this.updateUI();
      this.updateGlobalUpgradeUI();
      this.showNotification(
        `✅ Upgrade gekauft: ${upgrade.name || "Upgrade"}`,
        "success",
      );
    } else {
      this.showNotification("❌ Nicht genug Smileys!", "error");
    }
  }

  buyDiamondShopUpgrade(id) {
    return this.mineSystem.buyDiamondShopUpgrade(id);
  }

  checkAchievements() {
    achievementsData.forEach((achievement, index) => {
      // Wenn schon freigeschaltet, überspringen
      if (this.gameState.achievementsUnlocked[index]) return;

      let isMet = false;
      const req = achievement.requirement;

      switch (req.type) {
        // --- BASIS ---
        case "building_count":
          if (this.gameState.buildingCounts[req.target] >= req.value)
            isMet = true;
          break;
        case "total_clicks":
          if (this.gameState.totalClicksLifetime >= req.value) isMet = true;
          break;
        case "lifetime_smileys":
          if (this.gameState.lifetime_smileys >= req.value) isMet = true;
          break;

        // --- FORTSCHRITT ---
        case "sps_reach":
          if (this.gameState.totalSPS >= req.value) isMet = true;
          break;
        case "total_buildings": // NEU: Summe aller Gebäude
          const total = this.gameState.buildingCounts.reduce(
            (a, b) => a + b,
            0,
          );
          if (total >= req.value) isMet = true;
          break;

        // --- PRESTIGE & DIAMANTEN ---
        case "prestige_count":
          if (this.gameState.prestigeResets >= req.value) isMet = true;
          break;
        case "prestige_points_held": // NEU: Punkte auf der Hand
          if (this.gameState.prestige_punkte_verfügbar >= req.value)
            isMet = true;
          break;
        case "diamond_count":
          if (this.gameState.diamanten >= req.value) isMet = true;
          break;

        // --- GILDE ---
        case "guild_joined":
          if (this.gameState.guildName !== null) isMet = true;
          break;
        case "guild_level":
          if (this.gameState.guildLevel >= req.value) isMet = true;
          break;

        // --- STATS ---
        case "crit_chance_reach": // NEU: Kritische Chance
          if (this.gameState.critChance >= req.value) isMet = true;
          break;
        // --- GEHEIMNISSE (NEU) ---
        case "artifact_count":
          if (
            this.gameState.collectedArtifacts &&
            this.gameState.collectedArtifacts.length >= req.value
          )
            isMet = true;
          break;
        case "blackmarket_purchases":
          let gemUpsCount = 0;
          if (this.gameState.gemUpgrades) {
            gemUpsCount = Object.values(this.gameState.gemUpgrades).reduce(
              (a, b) => a + b,
              0,
            );
          }
          if (gemUpsCount >= req.value) isMet = true;
          break;

        // --- SÖLDNER (NEU) ---
        case "mercenary_count":
          if (
            this.gameState.guildMercenaries &&
            this.gameState.guildMercenaries.length >= req.value
          )
            isMet = true;
          break;
        case "mercenary_level":
          if (
            this.gameState.guildMercenaries &&
            this.gameState.guildMercenaries.some((m) => m.level >= req.value)
          )
            isMet = true;
          break;
      }

      if (isMet) {
        this.gameState.achievementsUnlocked[index] = true;
        this.showNotification(`🏆 ERFOLG: ${achievement.name}`, "success");
        this.triggerShake("show_achievements_button");
        this.applyAllBoni();
        this.saveSystem.save();
      }
    });
  }

  // ================================================================================================================
  // 4. PETS LOGIK
  // ================================================================================================================

  levelUpPet(petId) {
    this.petSystem.levelUpPet(petId);
  }

  activatePet(petId) {
    this.petSystem.activatePet(petId);
  }

  updatePetInterval() {
    this.petSystem.updatePetInterval();
  }

  renderPetShop() {
    this.petSystem.renderPetShop();
  }

  updatePetButtons() {
    this.petSystem.updatePetButtons();
  }

  createInfoPetsElements() {
    this.petSystem.createInfoPetsElements();
  }

  calculatePetStat(pet, currentLevel) {
    // WICHTIG: Hier fehlte das 'return' in deinem Code!
    return this.petSystem.calculatePetStat(pet, currentLevel);
  }

  // ================================================================================================================
  // 5. DIAMANTEN MINE LOGIK (Delegation an MineSystem)
  // ================================================================================================================

  renderDiamondMineContent() {
    this.mineSystem.renderDiamondMineContent();
  }

  switchMineTab(tabName) {
    this.mineSystem.switchMineTab(tabName);
  }

  renderDiamondMinigame(targetContainer) {
    this.mineSystem.renderDiamondMinigame(targetContainer);
  }

  updateMineVisuals() {
    this.mineSystem.updateMineVisuals();
  }

  handleMineClick(index) {
    this.mineSystem.handleMineClick(index);
  }

  // ================================================================================================================
  // 6. GILDEN LOGIK + weiter Leitung an die Guild Class
  // ================================================================================================================

  addGuildXP(amount) {
    this.guildSystem.addGuildXP(amount);
  }

  // Schaltet zwischen Chat und Liste um
  toggleGuildView() {
    this.chatSystem.toggleGuildView();
  }

  // ================================================================================================================
  // 7. RENDERING & UI-UPDATES
  // ================================================================================================================

  renderMuseum(targetContainer = null) {
    return this.mineSystem.renderMuseum(targetContainer);
  }

  getArtifactIcon(id) {
    return this.mineSystem.getArtifactIcon(id);
  }

  updateUI() {
    document.title = `${this.utils.formatNumber(this.gameState.aktuelle_smileys)} Smileys - Idle Game`;

    this.computeTotalSPS();

    const diamantenEl = this.getById("diamanten_anzeige");
    if (diamantenEl)
      diamantenEl.innerText = this.utils.formatNumber(
        this.gameState.diamanten,
      );

    const aktuelleSmileysEl = this.getById("aktuelle_smileys");
    if (aktuelleSmileysEl)
      aktuelleSmileysEl.innerText = this.utils.formatNumber(
        this.gameState.aktuelle_smileys,
      );

    // Klick-Werte berechnen
    const totalClickPower =
      this.gameState.klickKraft * this.gameState.klickKraftMultiplier;

    const smileysProKlickEl = this.getById("smileys_pro_klick_anzeige");
    if (smileysProKlickEl) {
      smileysProKlickEl.innerText =
        this.utils.formatNumber(totalClickPower);
    }

    const smileysProSekundeEl = this.getById("smileys_pro_sekunde_anzeige");
    if (smileysProSekundeEl)
      smileysProSekundeEl.innerText = this.utils.formatNumber(
        this.gameState.totalSPS,
      );

    const smileysProMinuteEl = this.getById("smileys_pro_minute_anzeige");
    if (smileysProMinuteEl)
      smileysProMinuteEl.innerText = this.utils.formatNumber(
        this.gameState.totalSPS * 60,
      );

    // === NEU: Click-Werte Box aktualisieren ===
    const clickDamageEl = this.getById("click_damage_anzeige");
    if (clickDamageEl) {
      // Gesamter Click-Schaden mit allen Multiplikatoren
      const totalDamage = totalClickPower;
      clickDamageEl.innerText = this.utils.formatNumber(totalDamage);
    }

    const critChanceEl = this.getById("crit_chance_anzeige");
    if (critChanceEl) {
      const critPercent = (this.gameState.critChance * 100).toFixed(1);
      critChanceEl.innerText = critPercent;
    }
    // === ENDE NEU ===

    this.updateBuildingUI();
    this.checkFeatureUnlocks();

    const klickMultiDisplay = this.getById("klick_multiplikator_anzeige");
    if (klickMultiDisplay) {
      klickMultiDisplay.innerText = `x${this.gameState.klickKraftMultiplier.toFixed(2)}`;
    }

    const globalMultiDisplay = this.getById("globaler_multiplikator_anzeige");
    if (globalMultiDisplay) {
      globalMultiDisplay.innerText = `x${this.gameState.globalerPrestigeMultiplikator.toFixed(2)}`;
      const pF =
        1 +
          this.gameState.gesamt_prestige_punkte *
            this.gameState.prestigePointMultiplier || 1;
      const rF =
        1 + this.gameState.prestigeResets * this.gameState.prestigeResetBonus ||
        1;
      const uF = this.gameState.globalSPSMultiplier || 1;
      const gF = 1 + this.gameState.guildSPSMultiplier || 1;
      globalMultiDisplay.title = `Prestige: x${pF.toFixed(2)} | Resets: x${rF.toFixed(2)} | Upgrades: x${uF.toFixed(2)} | Gilden: x${gF.toFixed(2)}`;
    }

    const prestigePointThreshold = 100000;
    const lifetime = this.gameState.lifetime_smileys || 0;
    const pointsToGain = this.calculatePrestigeGain();
    const currentTotalLevel =
      (this.gameState.gesamt_prestige_punkte || 0) + pointsToGain;
    const nextLevelTarget = currentTotalLevel + 1;
    const smileysForNext =
      Math.pow(nextLevelTarget, 3) * prestigePointThreshold;
    const smileysForCurrent =
      Math.pow(nextLevelTarget - 1, 3) * prestigePointThreshold;
    const progressInLevel = lifetime - smileysForCurrent;
    const totalNeededForLevel = smileysForNext - smileysForCurrent;

    let percentage = 0;
    if (totalNeededForLevel > 0)
      percentage = (progressInLevel / totalNeededForLevel) * 100;
    percentage = Math.max(0, Math.min(100, percentage));

    const bar = this.getById("prestige-progress-bar");
    const textNext = this.getById("next-prestige-threshold");
    const textPercent = this.getById("prestige-percent-text");

    if (bar) bar.style.width = percentage + "%";
    if (textNext)
      textNext.innerText = this.utils.formatNumber(smileysForNext);

    if (textPercent) {
      if (pointsToGain > 0) {
        textPercent.innerText = `+${pointsToGain} Punkte!`;
        textPercent.style.color = "#00ff00";
        textPercent.style.textShadow = "0 0 5px rgba(0, 255, 0, 0.5)";
      } else {
        textPercent.innerText = percentage.toFixed(2) + "%";
        textPercent.style.color = "#ffffff";
        textPercent.style.textShadow = "none";
      }
    }

    const prestigeView = document.getElementById("view-prestige");
    if (prestigeView && prestigeView.classList.contains("active")) {
      if (typeof this.updatePrestigeUIView === "function")
        this.updatePrestigeUIView();
    }

    this.updatePetButtons();
    this.updateDiamondMineStatus();

    const mineModal = this.getById("diamond-mine-modal");
    if (mineModal && mineModal.style.display === "flex") {
      this.mineSystem.renderDiamondMineContent();
    }

    this.updateGuildsButton();
    const guildsModal = this.getById("guilds-modal");
    if (guildsModal && guildsModal.style.display === "flex") {
      if (
        this.guildSystem.guildView === "quests" ||
        (this.guildSystem.guildView === "boss" && this.gameState.guildBossFighting)
      ) {
        this.renderGuildsContent();
      }
    }
    this.checkSkillUnlocks();
    this.updateGlobalUpgradeUI();
    this.renderBuffs();

    const comboEl = document.getElementById("combo-display");
    const comboVal = document.getElementById("combo-value");

    if (comboEl && comboVal) {
      if (this.comboCount >= 5) {
        comboEl.classList.add("active");
        comboVal.innerText = `x${this.comboMulti.toFixed(2)}`;
      } else {
        comboEl.classList.remove("active");
      }
    }
  }

  updatePrestigeUI() {
    if (this.prestigeSystem && this.prestigeSystem.updatePrestigeUI) {
      this.prestigeSystem.updatePrestigeUI();
    }
  }

  renderSkillUI() {
    return this.prestigeSystem.renderSkillUI();
  }

  showNotification(message, type = "info") {
    // --- KORREKTUR START ---
    // Wir prüfen zuerst, ob der Spieler Popups deaktiviert hat.
    // Wenn settingsToasts 'false' ist, brechen wir sofort ab.
    if (this.settingsToasts === false) return;
    // --- KORREKTUR ENDE ---

    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = "toast";
    if (type === "success") toast.style.borderLeftColor = "#4CAF50";
    if (type === "error") toast.style.borderLeftColor = "#f44336";

    toast.innerText = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add("show");
    });

    setTimeout(() => {
      toast.classList.remove("show");
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3000);
  }

  showSkillTooltip(upgrade, e) {
    return this.prestigeSystem.showSkillTooltip(upgrade, e);
  }

  updateDiamondMineStatus() {
    return this.mineSystem.updateDiamondMineStatus();
  }

  updateGuildsButton() {
    return this.guildSystem.updateGuildsButton();
  }

  showClickEffect(event, amount, type = "normal") {
    const effect = document.createElement("div");
    effect.className = "click-effect";
    if (type === "crit") {
      effect.classList.add("crit-style");
      effect.innerText = "💥 " + amount;
    } else {
      effect.innerText = "+" + amount;
    }
    effect.style.left = `${event.clientX}px`;
    effect.style.top = `${event.clientY}px`;
    document.body.appendChild(effect);
    setTimeout(() => effect.remove(), 1000);
  }

  animateSmiley() {
    const smiley = this.getById("smiley_button");
    if (smiley) {
      smiley.classList.add("anim-squish");
      setTimeout(() => {
        smiley.classList.remove("anim-squish");
      }, 100);
    }
  }

  // ==========================================
  // 🛡️ BUFFS ANZEIGE (NEU)
  // ==========================================
  renderBuffs() {
    // Erst prüfen, ob was abgelaufen ist
    if (this.checkBuffExpiration()) {
      this.saveSystem.save(); // Speichern, wenn Buff endet
    }

    const container = document.getElementById("buffs-container");
    if (!container) return;

    // Wir nutzen einen String-Builder statt innerHTML='', um unnötige Layout-Reflows zu minimieren,
    // aber das Entfernen der CSS-Animation ist der wichtigste Schritt gegen das Flackern.
    let html = "";
    const now = Date.now();

    // 1. RNG SPS Effekte
    const spsMult = this.gameState.activeBuffs.spsMultiplier;
    const spsEnd = this.gameState.activeBuffs.spsEndTime;

    if (spsMult !== 1 && spsEnd) {
      const secondsLeft = Math.ceil((spsEnd - now) / 1000);
      if (secondsLeft > 0) {
        if (spsMult > 1) {
          html += this.getBadgeHtml(
            "⚡ Rausch",
            `x${spsMult} (${secondsLeft}s)`,
            "good",
          );
        } else {
          html += this.getBadgeHtml(
            "🐌 Drosselung",
            `x${spsMult} (${secondsLeft}s)`,
            "bad",
          );
        }
      }
    }

    // 2. RNG Kosten Effekte
    const costMult = this.gameState.activeBuffs.costMultiplier;
    const costEnd = this.gameState.activeBuffs.costEndTime;

    if (costMult !== 1 && costEnd) {
      const secondsLeft = Math.ceil((costEnd - now) / 1000);
      if (secondsLeft > 0) {
        if (costMult < 1) {
          html += this.getBadgeHtml(
            "📉 Rabatt",
            `-${Math.round((1 - costMult) * 100)}% (${secondsLeft}s)`,
            "good",
          );
        } else {
          html += this.getBadgeHtml(
            "💸 Inflation",
            `+${Math.round((costMult - 1) * 100)}% (${secondsLeft}s)`,
            "bad",
          );
        }
      }
    }

    // 3. Aktive Skills (Diese haben eigene Timer Logic, wir zeigen sie nur als Status)
    if (this.gameState.skills) {
      Object.entries(this.gameState.skills).forEach(([key, skill]) => {
        if (skill.active) {
          // Restzeit berechnen (Trick: readyAt - cooldown = ende der active phase)
          let timeLeft = "?";
          if (skill.readyAt) {
            const endActive = skill.readyAt - skill.cooldownTime;
            const s = Math.ceil((endActive - now) / 1000);
            if (s > 0) timeLeft = s + "s";
          }
          const name = key.charAt(0).toUpperCase() + key.slice(1);
          html += this.getBadgeHtml("★ " + name, timeLeft, "good");
        }
      });
    }

    // 4. God Mode
    if (this.gameState.godModeMultiplier > 1) {
      html += this.getBadgeHtml(
        "👼 GOD MODE",
        `x${this.gameState.godModeMultiplier}`,
        "good",
      );
    }

    container.innerHTML = html;
  }

  // Kleiner Helfer für sauberen HTML Code
  getBadgeHtml(title, value, type) {
    return `
        <div class="buff-badge ${type}">
            <span>${title}</span> 
            <small style="opacity:0.8; margin-left:6px; font-family:monospace; font-size:0.9em;">${value}</small>
        </div>`;
  }

  // Hilfsfunktion zum Bauen des HTML-Elements
  createBuffBadge(container, title, value, type) {
    const div = document.createElement("div");
    div.className = `buff-badge ${type}`;
    div.innerHTML = `<span>${title}</span> <small style="opacity:0.8; margin-left:3px;">| ${value}</small>`;
    container.appendChild(div);
  }

  // ================================================================================================================
  // 8. CONTENT RENDERING
  // ================================================================================================================

  renderPrestigeTree() {
    return this.prestigeSystem.renderPrestigeTree();
  }

  setupSkillTreeControls() {
    return this.prestigeSystem.setupSkillTreeControls();
  }

  drawPrestigeLines() {
    return this.prestigeSystem.drawPrestigeLines();
  }

  getUpgradeIcon(type) {
    return this.prestigeSystem.getUpgradeIcon(type);
  }

  showPrestigeTooltip(e, upgrade, isBought, isLocked) {
    return this.prestigeSystem.showPrestigeTooltip(e, upgrade, isBought, isLocked);
  }

  hidePrestigeTooltip() {
    return this.prestigeSystem.hidePrestigeTooltip();
  }

  buyPrestigeUpgrade(id) {
    return this.prestigeSystem.buyPrestigeUpgrade(id);
  }

  checkFeatureUnlocks() {
    const hasPets = this.gameState.petsUnlocked;
    const hasMine = this.gameState.diamondMineUnlocked;
    const hasGuilds = this.gameState.guildsUnlocked;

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

  renderGuildsContent() {
    this.guildSystem.renderGuildsContent();
  }

  createPrestigeUpgradeElements() {
    return this.prestigeSystem.createPrestigeUpgradeElements();
  }

  // ================================================================================================================
  // 9. EVENT LISTENERS
  // ================================================================================================================

  openPrestigeConfirmModal() {
    return this.prestigeSystem.openPrestigeConfirmModal();
  }

  setupMainEventListeners() {
    console.log("🔌 Starte Event-Listener Setup...");

    // --- 1. NAVBAR HANDLER ---
    const navHome = document.getElementById("nav-home");
    if (navHome) {
      navHome.addEventListener("click", (e) => {
        e.preventDefault();
        this.switchView("home");
      });
    }

    const navPrestige = document.getElementById("nav-prestige");
    if (navPrestige) {
      navPrestige.addEventListener("click", (e) => {
        e.preventDefault();
        this.openModal("prestige-shop-modal");
        this.updatePrestigeUI();
      });
    }

    // --- 2. GLOBALE LISTENER ---
    window.addEventListener("beforeunload", () => {
      this.saveSystem.save();
    });

    const smileyBtn = document.getElementById("smiley_button");
    if (smileyBtn)
      smileyBtn.addEventListener("click", (e) => this.klickeSmiley(e));

    // --- 3. FEATURE BUTTONS ---

    // Wiki / Smileypedia Button
    // Wiki / Smileypedia Button
    const btnWiki = document.getElementById("open_wiki_btn");
    if (btnWiki) {
      btnWiki.addEventListener("click", (e) => {
        e.preventDefault();
        console.log("📖 Wiki Button geklickt");
        this.openWiki();
      });
    } else {
      console.error("❌ Button open_wiki_btn nicht gefunden!");
    }

    // Wiki Close Button
    const closeWikiBtn = document.getElementById("close-wiki-button");
    if (closeWikiBtn) {
      closeWikiBtn.addEventListener("click", () => {
        console.log("📖 Wiki schließen");
        this.closeModal("wiki-modal");
      });
    } else {
      console.error("❌ Close-Button close-wiki-button nicht gefunden!");
    }

    // Pet Shop
    const btnPets = document.getElementById("open_pet_shop_button");
    if (btnPets) {
      btnPets.addEventListener("click", (e) => {
        e.preventDefault();
        this.updatePetButtons();
        this.openModal("pet-shop-modal");
      });
    } else {
      console.error("❌ Button open_pet_shop_button nicht gefunden!");
    }

    // Mine
    const btnMine = document.getElementById("open_diamond_mine_button");
    if (btnMine) {
      btnMine.addEventListener("click", (e) => {
        e.preventDefault();
        this.updateDiamondMineStatus();
        this.openModal("diamond-mine-modal");
      });
    }

    // Gilden
    const btnGuilds = document.getElementById("open_guilds_button");
    if (btnGuilds) {
      btnGuilds.addEventListener("click", (e) => {
        e.preventDefault();
        this.renderGuildsContent();
        this.openModal("guilds-modal");
      });
    }

    // Market (Schwarzmarkt) - JETZT ALS MODAL
    const btnMarket = document.getElementById("open_blackmarket_button");
    if (btnMarket) {
      btnMarket.addEventListener("click", (e) => {
        e.preventDefault();
        console.log("👾 Market Button geklickt");

        // Modal erstellen falls nicht vorhanden
        let bmModal = document.getElementById("blackmarket-modal");
        if (!bmModal) {
          bmModal = document.createElement("div");
          bmModal.id = "blackmarket-modal";
          bmModal.className = "modal";
          bmModal.innerHTML = `
          <div class="modal-content large" style="background:#05000a; border:1px solid #d500f9; box-shadow: 0 0 30px rgba(138, 43, 226, 0.3);">
            <span class="close-button" style="color:#fff; font-size:2rem;">&times;</span>
            <h2>👾 Schwarzmarkt</h2>
            <div id="gem_shop_container_main"></div>
          </div>
        `;
          document.body.appendChild(bmModal);

          // Close Button Listener
          const closeBtn = bmModal.querySelector(".close-button");
          if (closeBtn) {
            closeBtn.addEventListener("click", () => {
              this.closeModal("blackmarket-modal");
            });
          }

          // Overlay Click Listener
          bmModal.addEventListener("click", (e) => {
            if (e.target === bmModal) {
              this.closeModal("blackmarket-modal");
            }
          });
        }

        // Modal öffnen
        this.openModal("blackmarket-modal");

        // Inhalt rendern
        if (this.gemSystem) {
          this.gemSystem.renderGemShop("gem_shop_container_main");
        }
      });
    } else {
      console.error("❌ Button open_blackmarket_button nicht gefunden!");
    }

    // Settings Button
    const btnSettings = document.getElementById("open-settings-button");
    if (btnSettings) {
      btnSettings.addEventListener("click", (e) => {
        e.preventDefault();
        this.openModal("settings-modal");
      });
    }

    // Settings Close Button
    const closeSettingsBtn = document.getElementById("close-settings-button");
    if (closeSettingsBtn) {
      closeSettingsBtn.addEventListener("click", () => {
        this.closeModal("settings-modal");
      });
    }

    // Skins - JETZT ALS MODAL
    const btnSkins = document.getElementById("open_wardrobe_button");
    if (btnSkins) {
      btnSkins.addEventListener("click", (e) => {
        e.preventDefault();
        console.log("🎩 Skins Button geklickt");

        // Modal erstellen falls nicht vorhanden
        let wModal = document.getElementById("wardrobe-modal");
        if (!wModal) {
          wModal = document.createElement("div");
          wModal.id = "wardrobe-modal";
          wModal.className = "modal";
          wModal.innerHTML = `
          <div class="modal-content large" style="background:#111; border:1px solid #444;">
            <span class="close-button" style="color:#fff; font-size:2rem;">&times;</span>
            <h2>Kleiderschrank 🎩</h2>
            <p style="text-align:center; color:#aaa; font-size:0.9em;">Bezahle mit Corrupted Smileys (👾)</p>
            <div id="wardrobe-grid" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap:15px; margin-top:20px;"></div>
          </div>
        `;
          document.body.appendChild(wModal);

          // Close Button Listener
          const closeBtn = wModal.querySelector(".close-button");
          if (closeBtn) {
            closeBtn.addEventListener("click", () => {
              this.closeModal("wardrobe-modal");
            });
          }

          // Overlay Click Listener
          wModal.addEventListener("click", (e) => {
            if (e.target === wModal) {
              this.closeModal("wardrobe-modal");
            }
          });
        }

        // Modal öffnen
        this.openModal("wardrobe-modal");

        // Inhalt rendern
        if (this.skinSystem) {
          this.skinSystem.renderWardrobe();
        }
      });
    } else {
      console.error("❌ Button open_wardrobe_button nicht gefunden!");
    }

    // Achievements
    const btnAchieve = document.getElementById("show_achievements_button");
    if (btnAchieve) {
      btnAchieve.addEventListener("click", (e) => {
        e.preventDefault();
        this.createInfoAchievementElements();
        this.openModal("achievements_info_modal");
      });
    }

    // Skill Tree Button (im Prestige Shop)
    const btnSkillTree = document.getElementById("open_skill_tree_button");
    if (btnSkillTree) {
      btnSkillTree.addEventListener("click", () => {
        this.closeModal("prestige-shop-modal");
        this.openModal("skill_tree_modal");
      });
    }

    // Prestige Reset Button
    const btnPrestigeReset = document.getElementById(
      "prestige_reset_button_page",
    );
    if (btnPrestigeReset) {
      btnPrestigeReset.addEventListener("click", () => {
        this.openPrestigeConfirmModal();
      });
    }

    // --- 4. SCHLIESSEN-BUTTONS ---
    const closeMap = {
      "close-pet-shop-button": "pet-shop-modal",
      close_diamond_mine_button: "diamond-mine-modal",
      close_guilds_button: "guilds-modal",
      close_achievements_button: "achievements_info_modal",
    };

    Object.keys(closeMap).forEach((btnId) => {
      const btn = document.getElementById(btnId);
      if (btn) {
        btn.addEventListener("click", () => {
          this.closeModal(closeMap[btnId]);
        });
      }
    });

    // --- 5. TOGGLE BUTTONS (1x, 10x, 100x) ---
    const toggleContainer = document.getElementById("buy-amount-toggles");
    if (toggleContainer) {
      toggleContainer.addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;

        document
          .querySelectorAll(".btn-toggle")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");

        this.selectedBuyAmount = parseInt(btn.dataset.amount, 10);
        this.currentBuyAmount = this.selectedBuyAmount;
        this.updateBuildingUI();
      });
    }

    // --- 6. GEBÄUDE-KAUF (EVENT DELEGATION) ---
    const grid = document.getElementById("building-grid");
    if (grid) {
      grid.addEventListener("click", (e) => {
        const button = e.target.closest(".btn-buy");
        if (!button) return;
        const buildingItem = button.closest(".building-item");
        const index = parseInt(buildingItem.dataset.index, 10);
        if (!isNaN(index)) {
          this.kaufeMehrereGebaeude(index, this.currentBuyAmount || 1);
        }
      });
    }

    console.log("✅ Event-Listener fertig gesetzt");
  }

  setupPrestigeButtons() {
    return this.prestigeSystem.setupPrestigeButtons();
  }

  respecPrestigeUpgrades() {
    return this.prestigeSystem.respecPrestigeUpgrades();
  }

  setupInfoPageEventListeners() {
    return this.wikiSystem.setupInfoPageEventListeners();
  }

  setupSettingsModalListeners() {
    const settingsModal = this.getById("settings-modal");
    const openSettingsButton = this.getById("open-settings-button");
    const closeSettingsButton = this.getById("close-settings-button");
    const exportButton = this.getById("export-save-button");
    const importButton = this.getById("import-save-button");
    const saveDataTextarea = this.getById("save-data-textarea");

    // Audio Inputs
    const musicVolumeSlider = this.getById("music-volume");
    const soundVolumeSlider = this.getById("sound-volume");

    // --- NEU: Benachrichtigungs Inputs ---
    const toastCheck = this.getById("setting-toast-toggle");
    const desktopCheck = this.getById("setting-desktop-toggle");

    // 1. Audio Listener
    if (musicVolumeSlider) {
      musicVolumeSlider.addEventListener("input", (e) => {
        localStorage.setItem("musicVolume", e.target.value);
        this.soundSystem.setzeLautstaerke();
      });
    }
    if (soundVolumeSlider) {
      soundVolumeSlider.addEventListener("input", (e) => {
        localStorage.setItem("soundVolume", e.target.value);
        this.soundSystem.setzeLautstaerke();
      });
    }

    // 2. Benachrichtigungs Listener (NEU)
    if (toastCheck) {
      toastCheck.addEventListener("change", (e) => {
        this.settingsToasts = e.target.checked;
        localStorage.setItem("setting_toasts", e.target.checked);
        // Feedback nur wenn aktiviert (sonst sieht man es ja nicht)
        if (e.target.checked)
          this.showNotification("Popups aktiviert!", "success");
      });
    }

    if (desktopCheck) {
      desktopCheck.addEventListener("change", (e) => {
        const isActive = e.target.checked;
        this.settingsDesktop = isActive;
        localStorage.setItem("setting_desktop", isActive);

        if (isActive) {
          // Browser um Erlaubnis fragen
          if ("Notification" in window) {
            Notification.requestPermission().then((permission) => {
              if (permission === "granted") {
                new Notification("Smiley Clicker", {
                  body: "Desktop-Benachrichtigungen aktiviert!",
                  icon: "smiley.png",
                });
              } else {
                // Wenn abgelehnt, Haken wieder rausnehmen
                e.target.checked = false;
                this.settingsDesktop = false;
                localStorage.setItem("setting_desktop", false);
                this.showNotification("Berechtigung verweigert.", "error");
              }
            });
          } else {
            this.showNotification("Browser unterstützt keine Notis.", "error");
            e.target.checked = false;
          }
        }
      });
    }

    // 3. Modal & Speicher Buttons
    openSettingsButton?.addEventListener("click", (e) => {
      e.preventDefault();
      this.saveSystem.save();
      this.showNotification(
        "💾 Spielstand erfolgreich gespeichert.",
        "success",
      );
      const savedData = localStorage.getItem("smileyGameSave");
      if (saveDataTextarea) {
        saveDataTextarea.value = savedData || "";
      }
      if (settingsModal) settingsModal.style.display = "flex";
    });

    closeSettingsButton?.addEventListener("click", () => {
      if (settingsModal) settingsModal.style.display = "none";
    });

    exportButton?.addEventListener("click", () => {
      this.saveSystem.save();
      const saveData = localStorage.getItem("smileyGameSave");
      if (saveData && saveDataTextarea) {
        saveDataTextarea.value = saveData;
        try {
          navigator.clipboard.writeText(saveData).then(
            () => {
              this.showNotification(
                "Spielstand in Zwischenablage kopiert.",
                "success",
              );
            },
            () => {
              // Fallback
              if (document.execCommand && saveDataTextarea.select) {
                saveDataTextarea.select();
                document.execCommand("copy");
                this.showNotification("Spielstand kopiert.", "success");
              }
            },
          );
        } catch (err) {
          // Fallback 2
          if (document.execCommand && saveDataTextarea.select) {
            saveDataTextarea.select();
            document.execCommand("copy");
          }
        }
      }
    });

    importButton?.addEventListener("click", () => {
      const saveData = saveDataTextarea?.value.trim();
      if (
        saveData &&
        confirm(
          "Möchtest du diesen Spielstand wirklich importieren? Dein aktueller Fortschritt wird überschrieben.",
        )
      ) {
        if (this.saveSystem.load(saveData)) {
          this.saveSystem.save();
          location.reload();
        } else {
          console.error("Import fehlgeschlagen. Überprüfe den Code.");
          this.showNotification("Code ungültig!", "error");
        }
      }
    });
  }

  setupTooltips() {
    const tooltip = this.getById("custom-tooltip");
    if (!tooltip) return;

    // Event-Listener für das ganze Dokument delegieren
    document.body.addEventListener("mousemove", (e) => {
      if (tooltip.style.display === "block") {
        // Tooltip folgt der Maus (mit etwas Abstand)
        const offset = 15;
        let left = e.clientX + offset;
        let top = e.clientY + offset;

        // Verhindern, dass Tooltip aus dem Bildschirm ragt
        if (left + tooltip.offsetWidth > window.innerWidth) {
          left = e.clientX - tooltip.offsetWidth - offset;
        }
        if (top + tooltip.offsetHeight > window.innerHeight) {
          top = e.clientY - tooltip.offsetHeight - offset;
        }

        tooltip.style.left = left + "px";
        tooltip.style.top = top + "px";
      }
    });

    // Mouseover-Logik für Elemente mit 'data-tooltip' Attribut
    // Wir nutzen Event Delegation, das spart Performance
    document.body.addEventListener("mouseover", (e) => {
      const target = e.target.closest("[data-tooltip-type]");
      if (target) {
        const type = target.dataset.tooltipType;
        const index = target.dataset.index; // Optional, für Arrays
        this.showCustomTooltip(type, index);
      }
    });

    document.body.addEventListener("mouseout", (e) => {
      const target = e.target.closest("[data-tooltip-type]");
      if (target) {
        tooltip.style.display = "none";
      }
    });
  }

  showCustomTooltip(type, index) {
    const tooltip = this.getById("custom-tooltip");
    if (!tooltip) return;

    let htmlContent = "";

    // --- TYP 1: GEBÄUDE KAUFEN ---
    if (type === "building") {
      const i = parseInt(index);
      const building =
        i === 8
          ? uniqueBuildingsData.find((u) => u.id === "diamond_mine")
          : buildingsData[i];

      if (building) {
        const count = this.gameState.buildingCounts[i];
        const baseSPS = building.baseSPS * (building.prestigeMulti || 1);
        const totalSPS =
          baseSPS * count * this.gameState.globalerPrestigeMultiplikator;

        // Kosten berechnen
        let cost = 0;
        const amount = this.currentBuyAmount || 1;
        if (i === 8) {
          // Mine ist unique
          cost = this.getBuildingCost(i, count);
        } else {
          for (let k = 0; k < amount; k++)
            cost += this.getBuildingCost(i, count + k);
        }

        const canAfford = this.gameState.aktuelle_smileys >= cost;

        htmlContent = `
                    <h4>${building.name}</h4>
                    <div class="tooltip-stat"><span>Besitz:</span> <span class="highlight-gold">${count}</span></div>
                    <div class="tooltip-stat"><span>Produktion (Basis):</span> <span>${this.utils.formatNumber(baseSPS)} SPS</span></div>
                    <div class="tooltip-stat"><span>Gesamt-Beitrag:</span> <span class="highlight-green">+${this.utils.formatNumber(totalSPS)} SPS</span></div>
                    <hr style="border-color:#555; margin:5px 0;">
                    <div class="tooltip-stat">
                        <span>Kosten (${i === 8 ? "1x" : amount + "x"}):</span> 
                        <span class="${canAfford ? "highlight-green" : "highlight-red"}">${this.utils.formatNumber(cost)} Smileys</span>
                    </div>
                    <div style="font-size:0.75rem; color:#aaa; margin-top:5px; font-style:italic;">
                        ${i === 8 ? "Produziert Diamanten." : "Klicke zum Kaufen."}
                    </div>
                `;
      }
    }

    // --- TYP 2: STATS ---
    else if (type === "stats_sps") {
      htmlContent = `
                <h4>SPS Berechnung</h4>
                <p>Deine Smileys pro Sekunde setzen sich zusammen aus:</p>
                <div class="tooltip-stat"><span>1. Gebäude Basis:</span> <span>${this.utils.formatNumber(this.getSmileysPerSecond())}</span></div>
                <div class="tooltip-stat"><span>2. Globaler Multi:</span> <span class="highlight-gold">x${this.gameState.globalerPrestigeMultiplikator.toFixed(2)}</span></div>
                <hr style="border-color:#555; margin:5px 0;">
                <div style="font-size:0.8em; color:#ccc;">
                    Enthält Boni aus Prestige-Punkten, Resets, Upgrades, Gilden und Skills.
                </div>
            `;
    }

    if (htmlContent) {
      tooltip.innerHTML = htmlContent;
      tooltip.style.display = "block";
    }
  }

  // ================================================================================================================
  // 10. INFO SEITEN RENDERING
  // ================================================================================================================

  createBuildingInfoElements() {
    return this.wikiSystem.createBuildingInfoElements();
  }

  createInfoGlobalUpgradeElements() {
    return this.wikiSystem.createInfoGlobalUpgradeElements();
  }

  createInfoAchievementElements() {
    return this.wikiSystem.createInfoAchievementElements();
  }
  createPrestigeInfoList() {
    return this.wikiSystem.createPrestigeInfoList();
  }

  createInfoStatsElements() {
    return this.wikiSystem.createInfoStatsElements();
  }

  getAchievementBonusText(bonus) {
    return this.wikiSystem.getAchievementBonusText(bonus);
  }

  switchView(viewName) {
    // --- 1. NAVBAR UPDATE (Der blaue Strich) ---
    document
      .querySelectorAll(".navbar a")
      .forEach((el) => el.classList.remove("active"));

    if (viewName === "home") {
      const nav = document.getElementById("nav-home");
      if (nav) nav.classList.add("active");
    } else if (viewName === "prestige") {
      const nav = document.getElementById("nav-prestige");
      if (nav) nav.classList.add("active");
    }

    // --- 2. ALLE MODALS SCHLIEßEN (Reset) ---
    const modals = [
      "prestige-shop-modal",
      "wiki-modal",
      "settings-modal",
      "blackmarket-modal",
      "wardrobe-modal",
      "pet-shop-modal",
      "diamond-mine-modal",
      "guilds-modal",
      "achievements_info_modal",
    ];

    modals.forEach((id) => {
      this.closeModal(id); // NEU: closeModal statt style.display
    });

    // --- 3. ANSICHT WÄHLEN ---
    if (viewName === "home") {
      window.scrollTo(0, 0);
      this.updateUI();
    }

    // --- PRESTIGE SHOP ---
    else if (viewName === "prestige") {
      this.openModal("prestige-shop-modal");
      this.updatePrestigeUIView();
      this.renderPrestigeTree();
    }

    // --- INFO / WIKI ---
    else if (viewName === "info" || viewName === "wiki") {
      this.openModal("wiki-modal");
      if (typeof this.openWikiPage === "function") {
        this.openWikiPage("buildings");
      }
    }

    // --- OPTIONEN / SETTINGS ---
    else if (viewName === "settings") {
      this.saveSystem.save();
      const textArea = document.getElementById("save-data-textarea");
      if (textArea)
        textArea.value = localStorage.getItem("smileyGameSave") || "";
      this.openModal("settings-modal");
    }
  }
  updatePrestigeUIView() {
    return this.prestigeSystem.updatePrestigeUIView();
  }

  // =========================================================
  // 11.🎲 RNG EVENT SYSTEM (Buffs & Debuffs)
  // =========================================================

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

  checkBuffExpiration() {
    const now = Date.now();
    let changed = false;

    // Prüfe SPS Buffs/Debuffs
    if (
      this.gameState.activeBuffs.spsEndTime &&
      now > this.gameState.activeBuffs.spsEndTime
    ) {
      this.gameState.activeBuffs.spsMultiplier = 1;
      delete this.gameState.activeBuffs.spsEndTime; // Zeitstempel löschen
      this.showNotification("System wieder normal (SPS).", "info");
      changed = true;
    }

    // Prüfe Kosten Inflation/Rabatt
    if (
      this.gameState.activeBuffs.costEndTime &&
      now > this.gameState.activeBuffs.costEndTime
    ) {
      this.gameState.activeBuffs.costMultiplier = 1;
      delete this.gameState.activeBuffs.costEndTime;
      this.showNotification("Preise haben sich normalisiert.", "info");
      changed = true;
    }

    return changed;
  }

  // =========================================================
  // 12.News Middle Colum Top
  // // =========================================================

  updateNewsTicker(manualText = null) {
    const ticker = document.getElementById("news-ticker-text");
    if (!ticker) return;

    // 1. Priorität: Manuelle Events (z.B. "Inflation!")
    if (manualText) {
      ticker.innerText = manualText;
      ticker.style.color = "#ff5252"; // Alarm-Rot
      return;
    }

    // 2. Nachrichten-Pool basierend auf Fortschritt sammeln
    let newsOptions = [
      "Eilmeldung: Smileys zur neuen Weltwährung erklärt!",
      "Wissenschaftler bestätigen: Lächeln verlängert das Leben, Klicken verkürzt die Maus-Lebensdauer.",
      "Lokaler Spieler bekommt Finger-Krampf – verklagt Maushersteller.",
      "Börsen-Crash: Investoren verkaufen Gold und kaufen gelbe Pixel.",
      "Gerücht: Gibt es ein geheimes Kuh-Level? Der Entwickler schweigt.",
      "Wettervorhersage: Heiter bis wolkig mit Aussicht auf Diamanten.",
      "Vermisst: Ein trauriges Gesicht. Wurde zuletzt in der Mine gesehen.",
      "Studie: 9 von 10 Zahnärzten empfehlen, mehr Smileys zu sammeln.",
      "Breaking: Unbekanntes Artefakt im Museum fängt an zu leuchten!",
      "Tipp: Iss zwischendurch mal einen Apfel. Das ist gesund.",
    ];

    const smileys = this.gameState.aktuelle_smileys;
    const sps = this.gameState.totalSPS;
    const clicks = this.gameState.totalClicksLifetime;

    // --- Phase 1: Der Anfang (Armut) ---
    if (smileys < 100) {
      newsOptions.push("Spieler sucht Kleingeld unter dem Sofa.");
      newsOptions.push("Nachbarn beschweren sich über Klick-Geräusche.");
    }

    // --- Phase 2: Der Aufstieg ---
    if (smileys > 10000) {
      newsOptions.push("Lokale Wirtschaft boomt dank Smiley-Export.");
      newsOptions.push("Smiley-Aktienkurs steigt um 500%.");
    }

    // --- Phase 3: Reichtum ---
    if (smileys > 1000000) {
      // 1 Million
      newsOptions.push("Spieler kauft sich eine eigene Insel.");
      newsOptions.push("Forbes Liste: Du bist jetzt unter den Top 100.");
      newsOptions.push("Regierung erwägt Smiley-Steuer.");
    }

    // --- Phase 4: Gebäude-Spezifisch ---
    // Cursor (Index 0)
    if (this.gameState.buildingCounts[0] > 50) {
      newsOptions.push("Autonomer Mauszeiger entwickelt Bewusstsein.");
    }
    // Oma (Index 1)
    if (this.gameState.buildingCounts[1] > 0) {
      newsOptions.push("Omas backen Kekse... äh, Smileys.");
      newsOptions.push("Keks-Markt bricht ein, Smiley-Markt steigt.");
    }
    // Fabrik (Index 4 - Beispiel)
    if (this.gameState.buildingCounts[4] > 10) {
      newsOptions.push("Rauchwolken über der Smiley-Fabrik gesichtet.");
      newsOptions.push("Gewerkschaft der Smileys fordert Urlaub.");
    }

    // --- Phase 5: Prestige ---
    if (this.gameState.prestigeResets > 0) {
      newsOptions.push("Déjà-vu? Wir haben das doch schon mal gemacht...");
      newsOptions.push("Zeitreisen verursachen Kopfschmerzen, sagen Experten.");
      newsOptions.push("Das Universum fühlt sich heute anders an.");
    }

    // 3. Zufällige Nachricht auswählen und anzeigen
    const randomNews =
      newsOptions[Math.floor(Math.random() * newsOptions.length)];

    // Sanfter Übergang (Fade Effect Simulation via CSS opacity wäre ideal, hier direkt Text)
    ticker.style.opacity = 0;
    setTimeout(() => {
      ticker.innerText = randomNews;
      ticker.style.color = "#009FFD"; // Standard Blau/Cyan
      ticker.style.opacity = 1;
    }, 500);
  }

  // =========================================================
  // 13. ACTIVE SKILLS SYSTEM
  // =========================================================

  useSkill(skillKey) {
    const skill = this.gameState.skills[skillKey];
    if (!skill || skill.active || skill.cooldown) return;

    // --- NEU: Sicherheitsspeicherung (Anti-Cheat) ---
    // Wir speichern den exakten Zeitpunkt, wann der Skill wieder bereit ist.
    skill.readyAt = Date.now() + skill.duration + skill.cooldownTime;
    this.saveSystem.save();
    // ------------------------------------------------

    const btn = this.getById(`btn-skill-${skillKey}`);
    const timerText = this.getById(`timer-${skillKey}`);

    // --- AKTIVIERUNG ---
    skill.active = true;
    if (btn) {
      btn.classList.remove("ready");
      btn.classList.add("is-active");
    }

    this.handleImmediateSkillEffects(skillKey);
    this.applyAllBoni();
    this.updateUI();

    let timeLeft = Math.ceil(skill.duration / 1000);
    if (timerText) timerText.innerText = timeLeft + "s";

    const activeInterval = setInterval(() => {
      timeLeft--;
      if (timerText) timerText.innerText = timeLeft + "s";

      if (timeLeft <= 0) {
        clearInterval(activeInterval);

        // --- COOLDOWN START ---
        skill.active = false;
        skill.cooldown = true;
        if (btn) {
          btn.classList.remove("is-active");
          btn.disabled = true;
        }

        this.applyAllBoni();
        this.updateUI();
        this.startCooldownLogic(skillKey, skill.cooldownTime);
      }
    }, 1000);
  }

  startCooldownLogic(skillKey, cooldownTime) {
    const timerText = this.getById(`timer-${skillKey}`);
    const bar = this.getById(`cooldown-${skillKey}`);
    const btn = this.getById(`btn-skill-${skillKey}`);

    let cdLeft = Math.ceil(cooldownTime / 1000);
    if (timerText) timerText.innerText = cdLeft + "s";

    const cdInterval = setInterval(() => {
      cdLeft--;
      if (timerText) timerText.innerText = cdLeft + "s";

      let progress = (cdLeft / (cooldownTime / 1000)) * 100;
      if (bar) bar.style.width = progress + "%";

      if (cdLeft <= 0) {
        clearInterval(cdInterval);
        this.gameState.skills[skillKey].cooldown = false;
        if (btn) {
          btn.disabled = false;
          btn.classList.add("ready"); // Wieder Blau machen
        }
        if (timerText) timerText.innerText = "BEREIT";
        if (bar) bar.style.width = "0%";
        this.showNotification(
          `⭐ ${skillKey.toUpperCase()} wieder einsatzbereit!`,
          "success",
        );
      }
    }, 1000);
  }

  handleImmediateSkillEffects(skillKey) {
    if (skillKey === "goldRush") {
      const gain = this.gameState.totalSPS * 60 * 15;
      this.addSmileys(gain);
    }
    if (skillKey === "diamondPulse") {
      const dGain = (this.gameState.buildingCounts[8] || 0) * 5 + 10;
      this.gameState.diamanten += dGain;
    }
  }

  startCooldownVisual(skillKey, time) {
    const bar = this.getById(`cooldown-${skillKey}`);
    const btn = this.getById(`btn-skill-${skillKey}`);
    if (btn) btn.disabled = true;

    const start = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const progress = (elapsed / time) * 100;
      if (bar) bar.style.width = 100 - progress + "%";
      if (elapsed >= time) {
        clearInterval(interval);
        this.gameState.skills[skillKey].cooldown = false;
        if (btn) btn.disabled = false;
        if (bar) bar.style.width = "0%";
      }
    }, 100);
  }
  // Prüft, ob Skills basierend auf Resets freigeschaltet sind
  checkSkillUnlocks() {
    const resets = this.gameState.prestigeResets || 0;

    // Liste: Welcher Skill braucht wie viele Resets?
    const unlockMap = {
      frenzy: 1,
      overdrive: 2,
      critStorm: 3,
      goldRush: 5,
      diamondPulse: 7,
      efficiency: 10,
      shards: 15,
      hyperMinute: 20,
    };

    Object.keys(unlockMap).forEach((skillKey) => {
      const btn = this.getById(`btn-skill-${skillKey}`);
      const container = btn ? btn.parentElement : null;

      if (container) {
        if (resets >= unlockMap[skillKey]) {
          container.style.opacity = "1";
          container.style.pointerEvents = "auto";
          if (btn) btn.title = btn.title.replace("Gesperrt! ", ""); // Titel säubern
        } else {
          container.style.opacity = "0.3";
          container.style.pointerEvents = "none";
          // Hinweis im Tooltip, warum es gesperrt ist
          if (btn && !btn.title.startsWith("Gesperrt")) {
            btn.title =
              `Gesperrt! Benötigt Prestige Level ${unlockMap[skillKey]} - ` +
              btn.title;
          }
        }
      }
    });
  }

  // Stellt Cooldowns nach dem Neuladen der Seite wieder her
  restoreCooldowns() {
    const now = Date.now();
    Object.keys(this.gameState.skills).forEach((key) => {
      const skill = this.gameState.gameState?.skills
        ? this.gameState.skills[key]
        : this.gameState.skills[key];
      // Fallback falls Struktur leicht abweicht, aber hier sollte this.gameState.skills[key] reichen.

      if (skill.readyAt && skill.readyAt > now) {
        // Cooldown läuft noch
        const remaining = skill.readyAt - now;
        skill.cooldown = true;
        skill.active = false;

        const btn = this.getById(`btn-skill-${key}`);
        const timerText = this.getById(`timer-${key}`);

        if (btn) {
          btn.disabled = true;
          btn.classList.remove("is-active", "ready");
        }
        // Starte den visuellen Timer genau dort, wo er aufgehört hat
        this.startCooldownLogic(key, remaining);
      } else {
        // Skill ist bereit
        skill.cooldown = false;
        skill.active = false;
        const btn = this.getById(`btn-skill-${key}`);
        const timerText = this.getById(`timer-${key}`);

        if (btn) {
          btn.disabled = false;
          btn.classList.add("ready");
        }
        if (timerText) timerText.innerText = "BEREIT";
      }
    });
  }

  initChat() {
    this.chatSystem.initChat();
  }

  // Prüft alle wichtigen Zahlen und repariert sie notfalls
  sanityCheck() {
    const s = this.gameState;

    // Währungen prüfen
    if (isNaN(s.aktuelle_smileys) || s.aktuelle_smileys < 0)
      s.aktuelle_smileys = 0;
    if (isNaN(s.diamanten) || s.diamanten < 0) s.diamanten = 0;
    if (isNaN(s.gems) || s.gems < 0) s.gems = 0;
    if (isNaN(s.totalSPS)) s.totalSPS = 0;

    // Söldner prüfen
    if (s.guildMercenaries) {
      s.guildMercenaries.forEach((m) => {
        if (isNaN(m.level)) m.level = 1;
        if (isNaN(m.xp)) m.xp = 0;
      });
    }
  }
}
