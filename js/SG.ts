// js/SG.ts

import { createInitialGameState } from "./GameState";
import { GameInitializer } from "./GameInitializer";
import type { Utils } from "./Utils";
import type { Mechanicalc } from "./Mechanicalc";
import type { SaveSystem } from "./systems/SaveSystem";
import type { InputSystem } from "./systems/InputSystem";
import type { ModalSystem } from "./systems/ModalSystem";
import type { DiamondMine } from "./systems/DiamondMine";
import type { GuildSystem } from "./systems/GuildSystem";
import type { PetSystem } from "./systems/PetSystem";
import type { ChatSystem } from "./systems/ChatSystem";
import type { SoundSystem } from "./systems/SoundSystem";
import type { GemSystem } from "./systems/GemSystem";
import type { SkinSystem } from "./systems/SkinSystem";
import type { WikiSystem } from "./systems/WikiSystem";
import type { PrestigeSystem } from "./systems/PrestigeSystem";
import type { ListenerSystem } from "./systems/ListenerSystem";
import type { RandomEventSystem } from "./systems/RandomEventSystem";
import type { NewsTickerSystem } from "./systems/NewsTickerSystem";
import type { ActiveSkillSystem } from "./systems/ActiveSkillSystem";
import type { BuildingSystem } from "./systems/BuildingSystem";
import type { GameState, PrestigeUpgrade, Artifact, GlobalUpgrade } from "./types";
import {
  buildingsData,
  uniqueBuildingsData,
  globalUpgrades,
  prestigeUpgrades,
  petsData,
  achievementsData,
  artifactsData,
} from "./data";

// ================================================================================================================
// === SmileyGame.js: Hauptspielklasse (Final & Friendly Version) ===
// ================================================================================================================

// Cloud/Firebase getrennt laden: Fällt die CDN aus (offline, blockiert), läuft das Spiel trotzdem.
import("../firebase-logic").catch((err) =>
  console.warn("Cloud-Funktionen nicht verfügbar:", err.message),
);

export interface GameSystems {
  save: SaveSystem;
  input: InputSystem;
  modal: ModalSystem;
  buildings: BuildingSystem;
  mine: DiamondMine;
  guild: GuildSystem;
  chat: ChatSystem;
  pet: PetSystem;
  sound: SoundSystem;
  gem: GemSystem;
  skin: SkinSystem;
  wiki: WikiSystem;
  prestige: PrestigeSystem;
  listeners: ListenerSystem;
  randomEvents: RandomEventSystem;
  newsTicker: NewsTickerSystem;
  activeSkills: ActiveSkillSystem;
}

declare global {
  interface Window {
    gameInstance?: SmileyGame;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (window.gameInstance) return;

  const game = new SmileyGame();
  window.gameInstance = game;

  await game.init();
});

export class SmileyGame {
  // --- Systeme (legt GameInitializer an) ---
  utils!: Utils;
  mechanicalc!: Mechanicalc;
  systems = {} as GameSystems;
  initializer: GameInitializer;
  saveSystem!: SaveSystem;
  inputSystem!: InputSystem;
  modalSystem!: ModalSystem;
  buildingSystem!: BuildingSystem;
  mineSystem!: DiamondMine;
  guildSystem!: GuildSystem;
  chatSystem!: ChatSystem;
  petSystem!: PetSystem;
  soundSystem!: SoundSystem;
  gemSystem!: GemSystem;
  skinSystem!: SkinSystem;
  wikiSystem!: WikiSystem;
  prestigeSystem!: PrestigeSystem;
  listenerSystem!: ListenerSystem;
  randomEventSystem!: RandomEventSystem;
  newsTickerSystem!: NewsTickerSystem;
  activeSkillSystem!: ActiveSkillSystem;

  // --- Zustand ---
  gameState: GameState;
  prestigeUpgrades: PrestigeUpgrade[];
  artifactsData: Artifact[];
  currentBuyAmount: number;
  selectedBuyAmount: number;
  activeModals: Set<string>;
  productionInterval: ReturnType<typeof setInterval> | null;
  uiInterval: ReturnType<typeof setInterval> | null;
  saveInterval: ReturnType<typeof setInterval> | null;

  // Skill-Tree-Ansicht und Ziehen
  treeX: number;
  treeY: number;
  treeZoom: number;
  isDragging = false;
  startX = 0;
  startY = 0;

  // Combo
  comboCount = 0;
  comboMulti = 1;
  comboTimer: ReturnType<typeof setTimeout> | undefined;

  /** Aktiver Reiter der Diamantmine */
  diamondMineView?: string;
  /** Einstellungen aus dem Settings-Dialog */
  settingsToasts = true;
  settingsDesktop = false;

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

    this.initializer = new GameInitializer(this);
  }

  async init() {
    this.initializer = new GameInitializer(this);
    await this.initializer.init();
  }

  getById(id: string): HTMLElement | null {
    return document.getElementById(id);
  }

  // ================================================================================================================
  // 2. ÜBERGANGS AUFRUFE
  // ================================================================================================================

  formatNumber(...args: Parameters<Utils["formatNumber"]>) {
    return this.utils.formatNumber(...args);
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

  loadGame(saveData?: Parameters<SaveSystem["applySaveData"]>[0]) {
    if (!saveData) return;
    this.saveSystem.applySaveData(saveData);
    this.skinSystem.updateSmileyAppearance();
    this.updateUI();
  }

  // --- Berechnungen (Mechanicalc) ---
  applyAllBoni(...args: Parameters<Mechanicalc["applyAllBoni"]>) {
    return this.mechanicalc.applyAllBoni(...args);
  }

  calculatePrestigeEffects(...args: Parameters<Mechanicalc["calculatePrestigeEffects"]>) {
    return this.mechanicalc.calculatePrestigeEffects(...args);
  }

  getPointEfficiency(...args: Parameters<Mechanicalc["getPointEfficiency"]>) {
    return this.mechanicalc.getPointEfficiency(...args);
  }

  computeTotalSPS(...args: Parameters<Mechanicalc["computeTotalSPS"]>) {
    return this.mechanicalc.computeTotalSPS(...args);
  }

  getSmileysPerSecond(...args: Parameters<Mechanicalc["getSmileysPerSecond"]>) {
    return this.mechanicalc.getSmileysPerSecond(...args);
  }

  // --- Hintergrundprozesse (Utils) ---
  startIntervals(...args: Parameters<Utils["startIntervals"]>) {
    return this.utils.startIntervals(...args);
  }

  checkOfflineProgress(...args: Parameters<Utils["checkOfflineProgress"]>) {
    return this.utils.checkOfflineProgress(...args);
  }

  // --- Modals ---
  openModal(id: string): void {
    this.modalSystem.open(id);
  }

  closeModal(id: string): void {
    this.modalSystem.close(id);
  }

  // --- Wiki ---
  openWiki(...args: Parameters<WikiSystem["openWiki"]>) {
    return this.wikiSystem.openWiki(...args);
  }

  openWikiPage(...args: Parameters<WikiSystem["openWikiPage"]>) {
    return this.wikiSystem.openWikiPage(...args);
  }

  // --- Sound ---
  playClickSound(...args: Parameters<SoundSystem["playClickSound"]>) {
    return this.soundSystem.playClickSound(...args);
  }

  playLevelUpSound(...args: Parameters<SoundSystem["playLevelUpSound"]>) {
    return this.soundSystem.playLevelUpSound(...args);
  }

  playBuySound(...args: Parameters<SoundSystem["playBuySound"]>) {
    return this.soundSystem.playBuySound(...args);
  }


  // --- Prestige ---
  calculatePrestigeGain(...args: Parameters<PrestigeSystem["calculatePrestigeGain"]>) {
    return this.prestigeSystem.calculatePrestigeGain(...args);
  }



  prestigeReset(...args: Parameters<PrestigeSystem["prestigeReset"]>) {
    return this.prestigeSystem.prestigeReset(...args);
  }

  zeigePrestigeDetails(...args: Parameters<PrestigeSystem["zeigePrestigeDetails"]>) {
    return this.prestigeSystem.zeigePrestigeDetails(...args);
  }

  createBuildingElements(...args: Parameters<BuildingSystem["createBuildingElements"]>) {
    return this.buildingSystem.createBuildingElements(...args);
  }

  updateBuildingUI(...args: Parameters<BuildingSystem["updateBuildingUI"]>) {
    return this.buildingSystem.updateBuildingUI(...args);
  }

  getBuildingCost(...args: Parameters<BuildingSystem["getBuildingCost"]>) {
    return this.buildingSystem.getBuildingCost(...args);
  }

  getBuildingIcon(...args: Parameters<BuildingSystem["getBuildingIcon"]>) {
    return this.buildingSystem.getBuildingIcon(...args);
  }

  kaufeMehrereGebaeude(...args: Parameters<BuildingSystem["kaufeMehrereGebaeude"]>) {
    return this.buildingSystem.kaufeMehrereGebaeude(...args);
  }

  // ================================================================================================================
  // 2. SPEICHERUNG & HILFSFUNKTIONEN
  // ================================================================================================================

  syncGuildStats(...args: Parameters<ChatSystem["syncGuildStats"]>) {
    return this.chatSystem.syncGuildStats(...args);
  }

  addSmileys(menge: number): void {
    if (!menge || menge <= 0) return;
    this.gameState.aktuelle_smileys += menge;
    if (!this.gameState.lifetime_smileys) this.gameState.lifetime_smileys = 0;
    this.gameState.lifetime_smileys += menge;
  }

  getGlobalUpgradeCost(upgrade: GlobalUpgrade): number {
    let price = upgrade.cost;
    let discount = 0;

    discount += this.calculatePrestigeEffects().costReduction || 0;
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

  spawnFloatingText(
    event: MouseEvent | null,
    amount: number,
    type = "normal",
    label?: string,
  ): void {
    let x = event ? event.clientX : window.innerWidth / 2;
    let y = event ? event.clientY : window.innerHeight / 2;
    const randomX = (Math.random() - 0.5) * 40;
    const randomY = (Math.random() - 0.5) * 40;
    const el = document.createElement("div");
    el.className = `floating-text ${type}`;
    if (label) {
      el.innerText = label;
    } else if (type === "boss-damage") {
      el.innerText = `-${this.utils.formatNumber(amount)}`;
    } else {
      el.innerText = `+${this.utils.formatNumber(amount)}`;
    }
    el.style.left = `${x + randomX}px`;
    el.style.top = `${y + randomY}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  triggerShake(elementId: string): void {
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

  triggerBigBang(...args: Parameters<PrestigeSystem["triggerBigBang"]>) {
    return this.prestigeSystem.triggerBigBang(...args);
  }

  // ================================================================================================================
  // 3. KERNLOGIK (Kauf & Reset)
  // ================================================================================================================

  klickeSmiley(e?: MouseEvent | null): void {
    // --- 1. COMBO LOGIK & PRESTIGE CHECKS ---
    let maxCombo = 3.0;
    let comboTime = 2000;
    const comboGain = 1; // 1 Klick = 1 Combo-Punkt

    // Combo-Upgrades aus der Forschung (Typ combo_time / combo_max)
    globalUpgrades.forEach((upgrade) => {
      if (!this.gameState.researchStatus[upgrade.id]) return;
      if (upgrade.type === "combo_time") comboTime = upgrade.value;
      if (upgrade.type === "combo_max") maxCombo = upgrade.value;
    });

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
    const baseClick = this.getClickStrength();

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
        this.spawnFloatingText(e, 1, "glitch", "+1 👾");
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

  createClickParticles(e: MouseEvent): void {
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

    // (godModeMultiplier steckt schon in globalerPrestigeMultiplikator)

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
      if (this.gameState.researchStatus[upgrade.id]) continue;
      const bIndex = upgrade.buildingIndex ?? -1;
      if (bIndex >= 0 && !(this.gameState.buildingCounts[bIndex] > 0)) continue;
      const cost = this.getGlobalUpgradeCost(upgrade);
      if (cost < nextCost || (cost === nextCost && next && upgrade.id < next.id)) {
        next = upgrade;
        nextCost = cost;
      }
    }
    return next;
  }

  updateGlobalUpgradeUI() {
    const container = this.getById("global-upgrades-container");
    if (!container) return;

    const upgrade = this.getNextGlobalUpgrade();
    if (!upgrade) {
      container.dataset.upgradeId = "";
      container.innerHTML =
        '<div style="padding:20px; color:#888; text-align:center;">Alle Upgrades erforscht!</div>';
      return;
    }

    const finalCost = this.getGlobalUpgradeCost(upgrade);
    const canAfford = this.gameState.aktuelle_smileys >= finalCost;

    // Gleiches Upgrade wie zuletzt: nur Kosten und Zustand nachziehen
    const existing = container.querySelector<HTMLElement>(".research-item");
    if (existing && container.dataset.upgradeId === String(upgrade.id)) {
      existing.classList.toggle("affordable", canAfford);
      const costEl = existing.querySelector<HTMLElement>(".research-cost");
      if (costEl) {
        costEl.innerText = this.utils.formatNumber(finalCost);
        costEl.style.color = canAfford ? "#4CAF50" : "#ff5252";
      }
      const btn = existing.querySelector<HTMLButtonElement>(".btn-buy-research");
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
                        ${this.utils.formatNumber(finalCost)}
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


  checkAchievements() {
    achievementsData.forEach((achievement, index) => {
      // Wenn schon freigeschaltet, überspringen
      if (this.gameState.achievementsUnlocked[index]) return;

      let isMet = false;
      const req = achievement.requirement;
      const value = Number(req.value);
      const target = req.target ?? 0;

      switch (req.type) {
        // --- BASIS ---
        case "building_count":
          if (this.gameState.buildingCounts[target] >= value)
            isMet = true;
          break;
        case "total_clicks":
          if (this.gameState.totalClicksLifetime >= value) isMet = true;
          break;
        case "lifetime_smileys":
          if (this.gameState.lifetime_smileys >= value) isMet = true;
          break;

        // --- FORTSCHRITT ---
        case "sps_reach":
          if (this.gameState.totalSPS >= value) isMet = true;
          break;
        case "total_buildings": // NEU: Summe aller Gebäude
          const total = this.gameState.buildingCounts.reduce(
            (a, b) => a + b,
            0,
          );
          if (total >= value) isMet = true;
          break;

        // --- PRESTIGE & DIAMANTEN ---
        case "prestige_count":
          if (this.gameState.prestigeResets >= value) isMet = true;
          break;
        case "prestige_points_held": // NEU: Punkte auf der Hand
          if (this.gameState.prestige_punkte_verfügbar >= value)
            isMet = true;
          break;
        case "diamond_count":
          if (this.gameState.diamanten >= value) isMet = true;
          break;

        // --- GILDE ---
        case "guild_joined":
          if (this.gameState.guildName !== null) isMet = true;
          break;
        case "guild_level":
          if (this.gameState.guildLevel >= value) isMet = true;
          break;

        // --- STATS ---
        case "crit_chance_reach": // NEU: Kritische Chance
          if (this.gameState.critChance >= value) isMet = true;
          break;
        // --- GEHEIMNISSE (NEU) ---
        case "artifact_count":
          if (
            this.gameState.collectedArtifacts &&
            this.gameState.collectedArtifacts.length >= value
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
          if (gemUpsCount >= value) isMet = true;
          break;

        // --- SÖLDNER (NEU) ---
        case "mercenary_count":
          if (
            this.gameState.guildMercenaries &&
            this.gameState.guildMercenaries.length >= value
          )
            isMet = true;
          break;
        case "mercenary_level":
          if (
            this.gameState.guildMercenaries &&
            this.gameState.guildMercenaries.some((m) => m.level >= value)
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



  updatePetInterval(...args: Parameters<PetSystem["updatePetInterval"]>) {
    return this.petSystem.updatePetInterval(...args);
  }

  renderPetShop(...args: Parameters<PetSystem["renderPetShop"]>) {
    return this.petSystem.renderPetShop(...args);
  }

  updatePetButtons(...args: Parameters<PetSystem["updatePetButtons"]>) {
    return this.petSystem.updatePetButtons(...args);
  }

  createInfoPetsElements(...args: Parameters<PetSystem["createInfoPetsElements"]>) {
    return this.petSystem.createInfoPetsElements(...args);
  }

  calculatePetStat(...args: Parameters<PetSystem["calculatePetStat"]>) {
    return this.petSystem.calculatePetStat(...args);
  }

  // ================================================================================================================
  // 5. DIAMANTEN MINE LOGIK (Delegation an MineSystem)
  // ================================================================================================================






  // ================================================================================================================
  // 6. GILDEN LOGIK + weiter Leitung an die Guild Class
  // ================================================================================================================

  addGuildXP(...args: Parameters<GuildSystem["addGuildXP"]>) {
    return this.guildSystem.addGuildXP(...args);
  }

  // Schaltet zwischen Chat und Liste um

  // ================================================================================================================
  // 7. RENDERING & UI-UPDATES
  // ================================================================================================================

  renderMuseum(...args: Parameters<DiamondMine["renderMuseum"]>) {
    return this.mineSystem.renderMuseum(...args);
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
    const totalClickPower = this.getClickStrength();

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

    // Aktive Crit-Werte (Crit-Sturm = jeder Klick ein Crit)
    const critStorm = this.gameState.skills.critStorm?.active;
    const critChance = critStorm ? 1 : Math.min(1, this.gameState.critChance);
    const critMult = this.gameState.critDamageMult;

    // === NEU: Click-Werte Box aktualisieren ===
    const clickDamageEl = this.getById("click_damage_anzeige");
    if (clickDamageEl) {
      // Durchschnitt pro Klick mit aktueller Combo und Crit-Chance
      const avgDamage =
        totalClickPower * this.comboMulti * (1 + critChance * (critMult - 1));
      clickDamageEl.innerText = this.utils.formatNumber(avgDamage);
    }

    const critChanceEl = this.getById("crit_chance_anzeige");
    if (critChanceEl) critChanceEl.innerText = (critChance * 100).toFixed(1);
    const critDamageEl = this.getById("crit_damage_anzeige");
    if (critDamageEl) critDamageEl.innerText = String(critMult);
    // === ENDE NEU ===

    this.updateBuildingUI();
    this.checkFeatureUnlocks();

    const klickMultiDisplay = this.getById("klick_multiplikator_anzeige");
    if (klickMultiDisplay) {
      klickMultiDisplay.innerText = this.comboMulti.toFixed(2);
    }

    const globalMultiDisplay = this.getById("globaler_multiplikator_anzeige");
    if (globalMultiDisplay) {
      // Aktiver Gesamtfaktor inkl. laufender Skills und Zufalls-Buffs
      const tempF = this.mechanicalc.getTemporarySpsMultiplier();
      globalMultiDisplay.innerText = `x${(this.gameState.globalerPrestigeMultiplikator * tempF).toFixed(2)}`;
      const pF =
        1 +
          this.gameState.gesamt_prestige_punkte *
            this.mechanicalc.getPointEfficiency() || 1;
      const rF =
        1 + this.gameState.prestigeResets * this.gameState.prestigeResetBonus ||
        1;
      const uF = this.gameState.globalSPSMultiplier || 1;
      const gF = 1 + this.gameState.guildSPSMultiplier || 1;
      globalMultiDisplay.title = `Prestige: x${pF.toFixed(2)} | Resets: x${rF.toFixed(2)} | Upgrades: x${uF.toFixed(2)} | Gilden: x${gF.toFixed(2)} | Skills/Events: x${tempF.toFixed(2)}`;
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
    this.activeSkillSystem.checkSkillUnlocks();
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
    this.prestigeSystem.updatePrestigeUI();
  }

  renderSkillUI(...args: Parameters<PrestigeSystem["renderSkillUI"]>) {
    return this.prestigeSystem.renderSkillUI(...args);
  }

  showNotification(message: string, type = "info"): void {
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


  updateDiamondMineStatus(...args: Parameters<DiamondMine["updateDiamondMineStatus"]>) {
    return this.mineSystem.updateDiamondMineStatus(...args);
  }

  updateGuildsButton(...args: Parameters<GuildSystem["updateGuildsButton"]>) {
    return this.guildSystem.updateGuildsButton(...args);
  }

  showClickEffect(event: MouseEvent, amount: string, type = "normal"): void {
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
    if (this.randomEventSystem.checkBuffExpiration()) {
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
  getBadgeHtml(title: string, value: string, type: string): string {
    return `
        <div class="buff-badge ${type}">
            <span>${title}</span> 
            <small style="opacity:0.8; margin-left:6px; font-family:monospace; font-size:0.9em;">${value}</small>
        </div>`;
  }


  // ================================================================================================================
  // 8. CONTENT RENDERING
  // ================================================================================================================

  renderPrestigeTree(...args: Parameters<PrestigeSystem["renderPrestigeTree"]>) {
    return this.prestigeSystem.renderPrestigeTree(...args);
  }

  setupSkillTreeControls(...args: Parameters<PrestigeSystem["setupSkillTreeControls"]>) {
    return this.prestigeSystem.setupSkillTreeControls(...args);
  }

  drawPrestigeLines(...args: Parameters<PrestigeSystem["drawPrestigeLines"]>) {
    return this.prestigeSystem.drawPrestigeLines(...args);
  }

  getUpgradeIcon(...args: Parameters<PrestigeSystem["getUpgradeIcon"]>) {
    return this.prestigeSystem.getUpgradeIcon(...args);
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

  renderGuildsContent(...args: Parameters<GuildSystem["renderGuildsContent"]>) {
    return this.guildSystem.renderGuildsContent(...args);
  }

  createPrestigeUpgradeElements(...args: Parameters<PrestigeSystem["createPrestigeUpgradeElements"]>) {
    return this.prestigeSystem.createPrestigeUpgradeElements(...args);
  }

  // ================================================================================================================
  // 9. EVENT LISTENERS
  // ================================================================================================================

  openPrestigeConfirmModal(...args: Parameters<PrestigeSystem["openPrestigeConfirmModal"]>) {
    return this.prestigeSystem.openPrestigeConfirmModal(...args);
  }

  // ================================================================================================================
  // 10. INFO SEITEN RENDERING
  // ================================================================================================================

  createBuildingInfoElements(...args: Parameters<WikiSystem["createBuildingInfoElements"]>) {
    return this.wikiSystem.createBuildingInfoElements(...args);
  }

  createInfoGlobalUpgradeElements(...args: Parameters<WikiSystem["createInfoGlobalUpgradeElements"]>) {
    return this.wikiSystem.createInfoGlobalUpgradeElements(...args);
  }

  createInfoAchievementElements(...args: Parameters<WikiSystem["createInfoAchievementElements"]>) {
    return this.wikiSystem.createInfoAchievementElements(...args);
  }
  createPrestigeInfoList(...args: Parameters<WikiSystem["createPrestigeInfoList"]>) {
    return this.wikiSystem.createPrestigeInfoList(...args);
  }

  createInfoStatsElements(...args: Parameters<WikiSystem["createInfoStatsElements"]>) {
    return this.wikiSystem.createInfoStatsElements(...args);
  }


  switchView(viewName: string): void {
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
      this.openWikiPage("buildings");
    }

    // --- OPTIONEN / SETTINGS ---
    else if (viewName === "settings") {
      this.saveSystem.save();
      const textArea = document.getElementById("save-data-textarea") as HTMLTextAreaElement | null;
      if (textArea)
        textArea.value = localStorage.getItem("smileyGameSave") || "";
      this.openModal("settings-modal");
    }
  }
  updatePrestigeUIView(...args: Parameters<PrestigeSystem["updatePrestigeUIView"]>) {
    return this.prestigeSystem.updatePrestigeUIView(...args);
  }

  // =========================================================
  // 11.🎲 RNG EVENT SYSTEM (Buffs & Debuffs)
  // =========================================================

  // =========================================================
  // 12.News Middle Colum Top
  // // =========================================================

  // =========================================================
  // 13. ACTIVE SKILLS SYSTEM
  // =========================================================

  initChat(...args: Parameters<ChatSystem["initChat"]>) {
    return this.chatSystem.initChat(...args);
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

