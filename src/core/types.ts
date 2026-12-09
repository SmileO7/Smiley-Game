// js/types.ts – gemeinsame Typen für Spieldaten und Spielstand

// ------------------------------------------------------------------ Daten

export interface Building {
  name: string;
  basePrice: number;
  growthRate: number;
  baseSPS: number;
  prestigeMulti: number;
}

export interface UniqueBuilding {
  id: string;
  name: string;
  basePrice: number;
  growthRate: number;
  isSpecial: boolean;
  maxCount: number;
  baseDPS: number;
  diamondMultiplier: number;
}

type GlobalUpgradeType =
  | "click_mult"
  | "building_mult"
  | "cost_reduction_buildings"
  | "combo_time"
  | "combo_max";

export interface GlobalUpgrade {
  id: number;
  cost: number;
  description: string;
  type: GlobalUpgradeType;
  value: number;
  buildingIndex?: number;
  name?: string;
}

export type PrestigeUpgradeType =
  | "sps_mult"
  | "click_mult"
  | "crit_chance"
  | "cost_reduction"
  | "offline_boost"
  | "unlock_pets"
  | "global_mult"
  | "unlock_guilds"
  | "building_synergy"
  | "prestige_efficiency"
  | "unlock_mine"
  | "crit_damage"
  | "mine_boost";

export interface PrestigeUpgrade {
  id: number;
  name: string;
  cost: number;
  description: string;
  type: PrestigeUpgradeType;
  value: number;
  /** Position im Skill-Tree */
  x: number;
  y: number;
  /** IDs der Upgrades, die vorher gekauft sein müssen */
  requirements: number[];
  /** Pfad im Skill-Tree (färbt den Knoten ein), optional */
  category?: string;
  /** Größe des Knotens; ohne Angabe richtet sie sich nach den Kosten (Grundbaum) */
  tier?: "small" | "notable" | "keystone";
}

type PetEffectType =
  | "click_mult"
  | "auto_click"
  | "sps_mult"
  | "cost_reduction_buildings"
  // Werden von Mechanicalc/WikiSystem abgefragt, kommen in den Daten aktuell nicht vor
  | "prestige_point_eff"
  | "cost_reduction_upgrades";

export interface Pet {
  id: string;
  name: string;
  icon: string;
  description: string;
  effectType: PetEffectType;
  baseEffect: number;
  costGrowth: number;
  levelCost: number;
  maxLevel: number;
}

/** Ergebnis von calculatePetStat */
export interface PetStat {
  nextCost: number;
  currentEffect: number;
  isMaxLevel: boolean;
}

type AchievementRequirementType =
  | "total_clicks"
  | "crit_chance_reach"
  | "lifetime_smileys"
  | "building_count"
  | "total_buildings"
  | "sps_reach"
  | "prestige_count"
  | "prestige_points_held"
  | "diamond_count"
  | "guild_joined"
  | "guild_level"
  | "artifact_count"
  | "blackmarket_purchases"
  | "mercenary_count"
  | "mercenary_level";

type AchievementBonusType =
  | "click_mult"
  | "sps_mult"
  | "prestige_efficiency"
  | "global_mult"
  | "cost_reduction_global"
  | "mine_boost";

export interface Achievement {
  id: number;
  name: string;
  description: string;
  requirement: {
    type: AchievementRequirementType;
    /** bei guild_joined nur ein Marker (true), sonst die Zielzahl */
    value: number | boolean;
    /** nur bei building_count: Index des Gebäudes */
    target?: number;
  };
  bonus: { type: AchievementBonusType; value: number };
  color: string;
}

type ArtifactRarity = "common" | "rare" | "epic" | "legendary";

type ArtifactBonusType =
  | "sps_mult"
  | "click_mult"
  | "prestige_efficiency"
  | "mine_cost"
  | "cooldown_red"
  | "offline_boost"
  | "cost_reduction_global";

export interface Artifact {
  id: string;
  name: string;
  desc: string;
  rarity: ArtifactRarity;
  bonusType: ArtifactBonusType;
  value: number;
}

type DiamondShopUpgradeType =
  | "click_mult_static"
  | "sps_mult_static"
  | "prestige_point_eff"
  | "auto_diamond_mine"
  | "crit_chance"
  | "crit_damage"
  | "mine_boost"
  | "cost_reduction_global"
  | "click_sps_link"
  | "global_god_mode";

export interface DiamondShopUpgrade {
  id: number;
  name: string;
  description: string;
  cost: number;
  value: number;
  type: DiamondShopUpgradeType;
  maxPurchases: number;
}

// ------------------------------------------------------------------ Gilde

export type MercenaryClassKey = "fighter" | "scout" | "miner";

export interface Mercenary {
  id: string;
  name: string;
  level: number;
  xp: number;
  maxXp: number;
  type: MercenaryClassKey;
  status: string;
  questId: number | null;
  /** Nur bei status "recovering" */
  recoveryUntil?: number;
  talents: {
    availablePoints: number;
    spentPoints: number;
    choices: Record<string, string>;
  };
}

interface QuestRarity {
  name: string;
  multi: number;
  color: string;
  chance: number;
  failRisk: number;
}

export interface GuildQuest {
  id: number;
  name: string;
  rarity: QuestRarity;
  duration: number;
  baseDuration: number;
  failRisk: number;
  /** gold | gems | exp */
  focus: string;
  rewards: {
    smileys: number;
    diamonds: number;
    gems: number;
    guildXP: number;
    mercXP: number;
  };
  assignedMerc: string | null;
  startTime: number | null;
  notified?: boolean;
}

export interface GuildQuestData {
  locations: string[];
  actions: string[];
  classes: Record<
    MercenaryClassKey,
    { name: string; icon: string; bonusText: string }
  >;
}

export interface GuildUpgradeDefinition {
  name: string;
  desc: string;
  baseCost: number;
  costFactor: number;
  bonusPerLevel: number;
  icon: string;
}

export type MercenaryTalentType =
  | "time"
  | "risk"
  | "gxp"
  | "mxp"
  | "emerald"
  | "tools"
  | "diamonds"
  | "gems"
  | "gold"
  | "items";

interface MercenaryTalent {
  id: string;
  name: string;
  icon: string;
  desc: string;
  value: number;
  type: MercenaryTalentType;
}

export interface MercenaryTalents {
  level5: MercenaryTalent[];
  level10: MercenaryTalent[];
}

// -------------------------------------------------------------------- Chat

interface ChatSettings {
  muteGlobal: boolean;
  muteGuild: boolean;
}

export interface ChatMessage {
  /** Systemnachrichten haben stattdessen `sender` */
  user?: string;
  sender?: string;
  userId?: string | null;
  text: string;
  timestamp?: unknown;
  isSystem?: boolean;
}

// ------------------------------------------------------------------- Skins

export interface Skin {
  id: string;
  name: string;
  icon: string;
  /** Preis in Corrupted Smileys (gems) */
  cost: number;
  desc: string;
  /** Zusätzliche CSS-Klasse für Effekte (leer = keine) */
  css: string;
}

// ------------------------------------------------------------ Schwarzmarkt

export interface GemUpgradeDefinition {
  name: string;
  desc: string;
  baseCost: number;
  costFactor: number;
  /** passive: dauerhaft (stufenweise), consumable: Einmalkauf mit Effekt */
  type: "passive" | "consumable";
  icon: string;
  category: "permanent" | "consumable";
  maxLevel?: number;
}

// -------------------------------------------------------------- Spielstand

export interface Skill {
  active: boolean;
  cooldown: boolean;
  duration: number;
  cooldownTime: number;
  color: string;
  /** Laufzeit-Felder, die erst beim Benutzen gesetzt werden */
  endTime?: number;
  cooldownEnd?: number;
  readyAt?: number;
}

export type SkillKey =
  | "frenzy"
  | "overdrive"
  | "critStorm"
  | "goldRush"
  | "diamondPulse"
  | "efficiency"
  | "shards"
  | "hyperMinute";

interface ActiveBuffs {
  spsMultiplier: number;
  costMultiplier: number;
  timerSPS: number;
  timerCost: number;
  spsEndTime: number | null;
  costEndTime: number | null;
}

type MineTool = "pickaxe" | "tnt" | "drill";

export type MineTileType =
  | "stone"
  | "emerald"
  | "diamond"
  | "gold"
  | "treasure"
  | "passage"
  | "secret_passage"
  | "tool_tnt"
  | "tool_drill"
  | "fossil"
  | "artifact"; // content = Artefakt-ID

export interface MineTile {
  id: number;
  type: MineTileType;
  revealed: boolean;
  /** Zahl (Menge) oder Text-Label ("ABSTIEG", "RAUS", "GEHEIMNIS", "GIFT" ...) */
  content: number | string;
}

export interface GameState {
  // Währungen
  aktuelle_smileys: number;
  lifetime_smileys: number;
  diamanten: number;
  gems: number;

  playerName: string;
  playerId: string | null;

  // Prestige
  prestige_punkte_verfügbar: number;
  gesamt_prestige_punkte: number;
  prestigeResets: number;

  // Klicks & Multiplikatoren
  klickKraft: number;
  klickKraftMultiplier: number;
  globalerPrestigeMultiplikator: number;

  // Gebäude & Forschung
  buildingCounts: number[];
  buildingPrices: number[];
  researchStatus: boolean[];
  prestigeUpgradeStatus: boolean[];

  // Pets
  petLevels: Record<string, number>;
  activePet: string | null;

  totalSPS: number;
  globalSPSMultiplier: number;
  prestigePointMultiplier: number;
  prestigeResetBonus: number;

  critChance: number;
  critDamageMult: number;
  diamondMineBoost: number;
  globalCostReduction: number;
  clickSPSRatio: number;
  godModeMultiplier: number;

  // Mine
  mineGrid: MineTile[];
  mineDepth: number;
  mineInventory: Record<MineTool, number>;
  fossilien: number;
  mineResearch: {
    durable_picks: number;
    explosive_yield: number;
    fossil_scanner: number;
  };
  selectedTool: MineTool;
  isTreasureRoom: boolean;
  diamondShopPurchases: Record<string, number>;

  // Freischaltungen
  diamondMineUnlocked: boolean;
  petsUnlocked: boolean;
  guildsUnlocked: boolean;

  petAutoClickTimer: number;
  achievementsUnlocked: boolean[];
  totalClicksLifetime: number;

  // Gilde
  guildName: string | null;
  guildLevel: number;
  guildXP: number;
  guildXPReq: number;
  guildSPSMultiplier: number;
  guildCostReduction: number;
  guildPrestigeBonus: number;
  guildGlobalMultiplier: number;

  lastBossDefeatTime: number;
  guildBossLevel: number;
  guildBossHP: number;
  guildBossMaxHP: number;
  guildBossFighting: boolean;
  guildBossTimer: number;

  guildAvailableQuests: GuildQuest[];
  guildActiveQuests: GuildQuest[];
  guildMercenaries: Mercenary[];

  activeBuffs: ActiveBuffs;
  skills: Record<SkillKey, Skill>;

  // Felder, die erst im Spielverlauf oder durch Spielstände entstehen
  collectedArtifacts?: string[];
  unlockedSkins?: string[];
  activeSkin?: string;
  guildUpgradeStatus?: unknown;
  /** Level je Upgrade; alte Spielstände speichern eine Zahl, neue ein Objekt */
  guildServerUpgrades?: Record<
    string,
    number | { level?: number; invested?: number }
  >;
  lastQuestFolderRefresh?: number;
  gemUpgrades?: Record<string, number>;
  gemOfflineBonus?: number;
  artifactMineCostRed?: number;
  /** Cooldown-Reduktion der aktiven Skills durch Artefakte (0.05 = -5 %) */
  artifactCooldownRed?: number;
  /** Zusätzlicher Offline-Ertrag durch Artefakte (1 = +100 %) */
  artifactOfflineBoost?: number;
  autoDiamondMineUnlocked?: boolean;
  chatSettings?: ChatSettings;
  lastSaveTime?: number;
}
