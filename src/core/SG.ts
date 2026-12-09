// js/SG.ts

import { createInitialGameState } from "./GameState";
import { GameInitializer } from "./GameInitializer";
import { formatNumber } from "./format";
import type { OfflineSystem } from "../systems/platform/OfflineSystem";
import type { GameLoopSystem } from "../systems/platform/GameLoopSystem";
import type { Mechanicalc } from "./Mechanicalc";
import type { SaveSystem } from "../systems/platform/SaveSystem";
import type { InputSystem } from "../ui/InputSystem";
import type { ModalSystem } from "../ui/ModalSystem";
import type { DiamondMine } from "../systems/mine/DiamondMine";
import type { GuildSystem } from "../systems/guild/GuildSystem";
import type { PetSystem } from "../systems/collection/PetSystem";
import type { ChatSystem } from "../systems/social/ChatSystem";
import type { SoundSystem } from "../systems/platform/SoundSystem";
import type { GemSystem } from "../systems/collection/GemSystem";
import type { SkinSystem } from "../systems/collection/SkinSystem";
import type { WikiSystem } from "../ui/WikiSystem";
import type { PrestigeSystem } from "../systems/prestige/PrestigeSystem";
import type { ListenerSystem } from "../ui/ListenerSystem";
import type { CloudSaveSystem } from "../systems/platform/CloudSaveSystem";
import type { RandomEventSystem } from "../systems/economy/RandomEventSystem";
import type { NewsTickerSystem } from "../ui/NewsTickerSystem";
import type { ActiveSkillSystem } from "../systems/economy/ActiveSkillSystem";
import type { BuildingSystem } from "../systems/economy/BuildingSystem";
import type { ClickSystem } from "../systems/economy/ClickSystem";
import type { ProgressSystem } from "../systems/economy/ProgressSystem";
import type { UISystem } from "../ui/UISystem";
import type { GameState, PrestigeUpgrade, Artifact } from "./types";
import {
  buildingsData,
  uniqueBuildingsData,
  globalUpgrades,
  prestigeUpgrades,
  achievementsData,
  artifactsData,
} from "../data";

// ================================================================================================================
// === SmileyGame.js: Hauptspielklasse (Final & Friendly Version) ===
// ================================================================================================================

// Cloud/Firebase getrennt laden: Fällt die CDN aus (offline, blockiert), läuft das Spiel trotzdem.
import("../cloud/firebase-logic").catch((err) =>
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
  cloudSave: CloudSaveSystem;
  randomEvents: RandomEventSystem;
  newsTicker: NewsTickerSystem;
  activeSkills: ActiveSkillSystem;
  click: ClickSystem;
  progress: ProgressSystem;
  ui: UISystem;
  offline: OfflineSystem;
  gameLoop: GameLoopSystem;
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
  cloudSaveSystem!: CloudSaveSystem;
  randomEventSystem!: RandomEventSystem;
  newsTickerSystem!: NewsTickerSystem;
  activeSkillSystem!: ActiveSkillSystem;
  clickSystem!: ClickSystem;
  progressSystem!: ProgressSystem;
  uiSystem!: UISystem;
  offlineSystem!: OfflineSystem;
  gameLoopSystem!: GameLoopSystem;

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

  // --- ClickSystem ---
  klickeSmiley(...args: Parameters<ClickSystem["klickeSmiley"]>) {
    return this.clickSystem.klickeSmiley(...args);
  }

  getClickStrength(...args: Parameters<ClickSystem["getClickStrength"]>) {
    return this.clickSystem.getClickStrength(...args);
  }

  spawnFloatingText(...args: Parameters<ClickSystem["spawnFloatingText"]>) {
    return this.clickSystem.spawnFloatingText(...args);
  }

  triggerShake(...args: Parameters<ClickSystem["triggerShake"]>) {
    return this.clickSystem.triggerShake(...args);
  }

  // --- ProgressSystem ---
  getGlobalUpgradeCost(...args: Parameters<ProgressSystem["getGlobalUpgradeCost"]>) {
    return this.progressSystem.getGlobalUpgradeCost(...args);
  }

  getNextGlobalUpgrade(...args: Parameters<ProgressSystem["getNextGlobalUpgrade"]>) {
    return this.progressSystem.getNextGlobalUpgrade(...args);
  }

  updateGlobalUpgradeUI(...args: Parameters<ProgressSystem["updateGlobalUpgradeUI"]>) {
    return this.progressSystem.updateGlobalUpgradeUI(...args);
  }

  kaufeGlobalUpgrade(...args: Parameters<ProgressSystem["kaufeGlobalUpgrade"]>) {
    return this.progressSystem.kaufeGlobalUpgrade(...args);
  }

  checkAchievements(...args: Parameters<ProgressSystem["checkAchievements"]>) {
    return this.progressSystem.checkAchievements(...args);
  }

  checkFeatureUnlocks(...args: Parameters<ProgressSystem["checkFeatureUnlocks"]>) {
    return this.progressSystem.checkFeatureUnlocks(...args);
  }

  // --- UISystem ---
  updateUI(...args: Parameters<UISystem["updateUI"]>) {
    return this.uiSystem.updateUI(...args);
  }

  showNotification(...args: Parameters<UISystem["showNotification"]>) {
    return this.uiSystem.showNotification(...args);
  }

  getById(id: string): HTMLElement | null {
    return document.getElementById(id);
  }

  // ================================================================================================================
  // 2. ÜBERGANGS AUFRUFE
  // ================================================================================================================

  formatNumber(num: number): string {
    return formatNumber(num);
  }

  // --- Speichern & Laden (SaveSystem) ---
  speichereSpiel() {
    this.saveSystem.save();
    this.syncGuildStats();
  }

  loadGame(saveData?: Parameters<SaveSystem["applySaveData"]>[0]) {
    if (!saveData) return;
    this.saveSystem.applySaveData(saveData);
    this.applyAllBoni();
    this.skinSystem.updateSmileyAppearance();
    this.updateUI();
  }

  // --- Berechnungen (Mechanicalc) ---
  applyAllBoni(...args: Parameters<Mechanicalc["applyAllBoni"]>) {
    return this.mechanicalc.applyAllBoni(...args);
  }

  calculatePrestigeEffects(
    ...args: Parameters<Mechanicalc["calculatePrestigeEffects"]>
  ) {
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

  // --- Hintergrundprozesse ---
  startIntervals() {
    return this.gameLoopSystem.startIntervals();
  }

  checkOfflineProgress() {
    return this.offlineSystem.checkOfflineProgress();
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
  calculatePrestigeGain(
    ...args: Parameters<PrestigeSystem["calculatePrestigeGain"]>
  ) {
    return this.prestigeSystem.calculatePrestigeGain(...args);
  }

  prestigeReset(...args: Parameters<PrestigeSystem["prestigeReset"]>) {
    return this.prestigeSystem.prestigeReset(...args);
  }

  zeigePrestigeDetails(
    ...args: Parameters<PrestigeSystem["zeigePrestigeDetails"]>
  ) {
    return this.prestigeSystem.zeigePrestigeDetails(...args);
  }

  createBuildingElements(
    ...args: Parameters<BuildingSystem["createBuildingElements"]>
  ) {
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

  kaufeMehrereGebaeude(
    ...args: Parameters<BuildingSystem["kaufeMehrereGebaeude"]>
  ) {
    return this.buildingSystem.kaufeMehrereGebaeude(...args);
  }

  // ================================================================================================================
  // 2. SPEICHERUNG & HILFSFUNKTIONEN
  // ================================================================================================================

  syncGuildStats(...args: Parameters<GuildSystem["syncGuildStats"]>) {
    return this.guildSystem.syncGuildStats(...args);
  }

  addSmileys(menge: number): void {
    if (!menge || menge <= 0) return;
    this.gameState.aktuelle_smileys += menge;
    if (!this.gameState.lifetime_smileys) this.gameState.lifetime_smileys = 0;
    this.gameState.lifetime_smileys += menge;
  }

  triggerBigBang(...args: Parameters<PrestigeSystem["triggerBigBang"]>) {
    return this.prestigeSystem.triggerBigBang(...args);
  }

  // ================================================================================================================
  // 3. KERNLOGIK (Kauf & Reset)
  // ================================================================================================================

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

  createInfoPetsElements(
    ...args: Parameters<PetSystem["createInfoPetsElements"]>
  ) {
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

  updatePrestigeUI() {
    this.prestigeSystem.updatePrestigeUI();
  }

  renderSkillUI(...args: Parameters<PrestigeSystem["renderSkillUI"]>) {
    return this.prestigeSystem.renderSkillUI(...args);
  }

  updateDiamondMineStatus(
    ...args: Parameters<DiamondMine["updateDiamondMineStatus"]>
  ) {
    return this.mineSystem.updateDiamondMineStatus(...args);
  }

  updateGuildsButton(...args: Parameters<GuildSystem["updateGuildsButton"]>) {
    return this.guildSystem.updateGuildsButton(...args);
  }

  // ================================================================================================================
  // 8. CONTENT RENDERING
  // ================================================================================================================

  renderPrestigeTree(
    ...args: Parameters<PrestigeSystem["renderPrestigeTree"]>
  ) {
    return this.prestigeSystem.renderPrestigeTree(...args);
  }

  setupSkillTreeControls(
    ...args: Parameters<PrestigeSystem["setupSkillTreeControls"]>
  ) {
    return this.prestigeSystem.setupSkillTreeControls(...args);
  }

  drawPrestigeLines(...args: Parameters<PrestigeSystem["drawPrestigeLines"]>) {
    return this.prestigeSystem.drawPrestigeLines(...args);
  }

  getUpgradeIcon(...args: Parameters<PrestigeSystem["getUpgradeIcon"]>) {
    return this.prestigeSystem.getUpgradeIcon(...args);
  }

  renderGuildsContent(...args: Parameters<GuildSystem["renderGuildsContent"]>) {
    return this.guildSystem.renderGuildsContent(...args);
  }

  createPrestigeUpgradeElements(
    ...args: Parameters<PrestigeSystem["createPrestigeUpgradeElements"]>
  ) {
    return this.prestigeSystem.createPrestigeUpgradeElements(...args);
  }

  // ================================================================================================================
  // 9. EVENT LISTENERS
  // ================================================================================================================

  openPrestigeConfirmModal(
    ...args: Parameters<PrestigeSystem["openPrestigeConfirmModal"]>
  ) {
    return this.prestigeSystem.openPrestigeConfirmModal(...args);
  }

  // ================================================================================================================
  // 10. INFO SEITEN RENDERING
  // ================================================================================================================

  createBuildingInfoElements(
    ...args: Parameters<WikiSystem["createBuildingInfoElements"]>
  ) {
    return this.wikiSystem.createBuildingInfoElements(...args);
  }

  createInfoGlobalUpgradeElements(
    ...args: Parameters<WikiSystem["createInfoGlobalUpgradeElements"]>
  ) {
    return this.wikiSystem.createInfoGlobalUpgradeElements(...args);
  }

  createInfoAchievementElements(
    ...args: Parameters<WikiSystem["createInfoAchievementElements"]>
  ) {
    return this.wikiSystem.createInfoAchievementElements(...args);
  }
  createPrestigeInfoList(
    ...args: Parameters<WikiSystem["createPrestigeInfoList"]>
  ) {
    return this.wikiSystem.createPrestigeInfoList(...args);
  }

  createInfoStatsElements(
    ...args: Parameters<WikiSystem["createInfoStatsElements"]>
  ) {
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
      this.closeModal(id); // closeModal statt style.display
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
      const textArea = document.getElementById(
        "save-data-textarea",
      ) as HTMLTextAreaElement | null;
      if (textArea)
        textArea.value = localStorage.getItem("smileyGameSave") || "";
      this.openModal("settings-modal");
    }
  }
  updatePrestigeUIView(
    ...args: Parameters<PrestigeSystem["updatePrestigeUIView"]>
  ) {
    return this.prestigeSystem.updatePrestigeUIView(...args);
  }

  // =========================================================
  // 12. ACTIVE SKILLS SYSTEM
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
