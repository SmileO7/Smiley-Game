import {
  buildingsData,
  globalUpgrades,
  prestigeUpgrades,
  prestigeConstellations,
  petsData,
  diamondShopUpgrades,
  achievementsData,
} from "../data";
import { compressPrestigeMultiplier } from "../systems/prestige/economy";
import { completedConstellations } from "../systems/prestige/constellations";
import type { Achievement, Artifact, GameState, Pet, PetStat, PrestigeUpgradeType } from "./types";

/**
 * Erfolge geben ihren SPS-Bonus (sps_mult, global_mult) nur zur Hälfte weiter. Alle
 * Erfolge zusammen wären sonst ca. x13,75 – das lässt das Spätspiel abheben.
 */
const ACHIEVEMENT_SPS_WEIGHT = 0.5;

/** Kurztext für die Belohnung eines Erfolgs (zeigt den tatsächlich wirkenden Wert). */
export function describeAchievementBonus(bonus: Achievement["bonus"]): string {
  const pct = (v: number) => `${+(v * 100).toFixed(2)}%`;
  switch (bonus.type) {
    case "click_mult":
      return `+${pct(bonus.value)} Klick-Stärke`;
    case "sps_mult":
      return `+${pct(bonus.value * ACHIEVEMENT_SPS_WEIGHT)} SPS`;
    case "global_mult":
      return `+${pct(bonus.value * ACHIEVEMENT_SPS_WEIGHT)} Globale Macht (SPS & Klicks)`;
    case "prestige_efficiency":
      return `+${+bonus.value.toFixed(3)} Prestige-Effizienz`;
    case "cost_reduction_global":
      return `-${pct(bonus.value)} Kosten`;
    case "mine_boost":
      return `+${pct(bonus.value)} Minen-Ertrag`;
    default:
      return "";
  }
}

/** Was Mechanicalc vom Spiel braucht (SmileyGame erfüllt das). */
interface MechanicalcHost {
  gameState: GameState;
  artifactsData: Artifact[];
  petSystem: { calculatePetStat(pet: Pet, level: number): PetStat };
  calculatePetStat(pet: Pet, level: number): PetStat;
}

export interface PrestigeEffects {
  spsMultiplier: number;
  clickMultiplier: number;
  costReduction: number;
  pointEfficiency: number;
  petsUnlocked: boolean;
  mineUnlocked: boolean;
  guildsUnlocked: boolean;
  critChanceBonus: number;
  offlineBoost: number;
  buildingSynergy: number;
  /** Zusätzlicher Faktor auf Krit-Treffer (Grundwert 3x) */
  critDamageBonus: number;
  /** Zusätzlicher Minen-Ertrag (wie diamondMineBoost) */
  mineBoost: number;
}

export class Mechanicalc {
  game: MechanicalcHost;

  constructor(game: MechanicalcHost) {
    this.game = game;
  }

  get gameState(): GameState {
    return this.game.gameState;
  }

  get artifactsData(): Artifact[] {
    return this.game.artifactsData;
  }

  calculatePetStat(pet: Pet, currentLevel: number) {
    return this.game.petSystem.calculatePetStat(pet, currentLevel);
  }

  calculatePrestigeEffects(): PrestigeEffects {
    const effects: PrestigeEffects = {
      spsMultiplier: 1.0,
      clickMultiplier: 1.0,
      costReduction: 0.0,
      pointEfficiency: 0.1,
      petsUnlocked: false,
      mineUnlocked: false,
      guildsUnlocked: false,
      critChanceBonus: 0.0,
      offlineBoost: 1.0,
      buildingSynergy: 0.0,
      critDamageBonus: 0.0,
      mineBoost: 0.0,
    };

    const applyEffect = (type: PrestigeUpgradeType, value: number) => {
      switch (type) {
        case "sps_mult":
          effects.spsMultiplier *= 1 + value;
          break;
        case "click_mult":
          effects.clickMultiplier *= 1 + value;
          break;
        case "cost_reduction":
          effects.costReduction += value;
          break;
        case "prestige_efficiency":
          effects.pointEfficiency += value;
          break;
        case "unlock_pets":
          effects.petsUnlocked = true;
          break;
        case "unlock_mine":
          effects.mineUnlocked = true;
          break;
        case "unlock_guilds":
          effects.guildsUnlocked = true;
          break;
        case "global_mult":
          // Wirkt auf Klicks über spsMultiplier (siehe getClickStrength)
          effects.spsMultiplier *= 1 + value;
          break;
        case "crit_chance":
          effects.critChanceBonus += value;
          break;
        case "offline_boost":
          effects.offlineBoost += value;
          break;
        case "building_synergy":
          effects.buildingSynergy += value;
          break;
        case "crit_damage":
          effects.critDamageBonus += value;
          break;
        case "mine_boost":
          effects.mineBoost += value;
          break;
      }
    };

    prestigeUpgrades.forEach((upgrade) => {
      if (this.gameState.prestigeUpgradeStatus[upgrade.id]) {
        applyEffect(upgrade.type, upgrade.value);
      }
    });

    // Sternbild vollständig: Zusatzeffekt
    const done = completedConstellations(this.gameState.prestigeUpgradeStatus);
    prestigeConstellations.forEach((c) => {
      if (done.has(c.category)) applyEffect(c.bonus.type, c.bonus.value);
    });
    return effects;
  }

  applyAllBoni(): void {
    // 1. Reset der Basis-Werte
    this.gameState.globalSPSMultiplier = 1;
    this.gameState.prestigePointMultiplier = 0.05;
    this.gameState.prestigeResetBonus = 0;
    this.gameState.guildSPSMultiplier = 0;
    this.gameState.autoDiamondMineUnlocked = false;

    // Feature Flags zurücksetzen
    this.gameState.petsUnlocked = false;
    this.gameState.diamondMineUnlocked = false;
    this.gameState.guildsUnlocked = false;

    let baseClickMultiplier = 1;
    let prestigeClickMultiplier = 0;

    // Gebäude-Multiplikatoren zurücksetzen
    buildingsData.forEach((b) => {
      b.prestigeMulti = 1;
    });

    // 2. Globale Upgrades (Research) anwenden. Gekauft wird über die Upgrade-ID
    // (researchStatus[id]), die IDs sind nicht lückenlos – also nie über die
    // Array-Position gehen. Kosten-Upgrades (cost_reduction_buildings) wirken in
    // BuildingSystem.getBuildingCostMultiplier, Combo-Upgrades in klickeSmiley.
    globalUpgrades.forEach((upgrade) => {
      if (!this.gameState.researchStatus[upgrade.id]) return;
      switch (upgrade.type) {
        case "click_mult":
          prestigeClickMultiplier += upgrade.value;
          break;
        case "building_mult":
          // Gebäude-Upgrade: nur das eine Gebäude, sonst für alle
          if (
            upgrade.buildingIndex !== undefined &&
            upgrade.buildingIndex >= 0
          ) {
            if (buildingsData[upgrade.buildingIndex]) {
              buildingsData[upgrade.buildingIndex].prestigeMulti *=
                1 + upgrade.value;
            }
          } else {
            this.gameState.globalSPSMultiplier += upgrade.value;
          }
          break;
      }
    });

    // 3. Prestige Upgrades (Unlocks prüfen)
    this.gameState.prestigeUpgradeStatus.forEach((bought, id) => {
      if (bought) {
        const upgrade = prestigeUpgrades.find((u) => u.id === id);
        if (upgrade) {
          switch (upgrade.type) {
            case "unlock_pets":
              this.gameState.petsUnlocked = true;
              break;
            case "unlock_mine":
              this.gameState.diamondMineUnlocked = true;
              break;
            case "unlock_guilds":
              this.gameState.guildsUnlocked = true;
              break;
          }
        }
      }
    });

    // 4. Aktives Pet berechnen
    if (this.gameState.activePet) {
      const pet = petsData.find((p) => p.id === this.gameState.activePet);
      if (pet) {
        const currentLevel = this.gameState.petLevels[pet.id] || 0;
        if (currentLevel > 0) {
          const stats = this.game.calculatePetStat(pet, currentLevel);
          const scaledEffect = stats.currentEffect;
          switch (pet.effectType) {
            case "click_mult":
              prestigeClickMultiplier += scaledEffect;
              break;
            case "sps_mult":
              this.gameState.globalSPSMultiplier += scaledEffect;
              break;
            case "prestige_point_eff":
              this.gameState.prestigePointMultiplier += scaledEffect;
              break;
          }
        }
      }
    }

    // 5. Prestige Effekte aus dem Tree holen (für die Berechnung am Ende)
    const prestigeTreeEffects = this.calculatePrestigeEffects();

    // Stats aus dem Tree übernehmen
    this.gameState.critChance = 0 + (prestigeTreeEffects.critChanceBonus || 0);
    this.gameState.critDamageMult = 3 + (prestigeTreeEffects.critDamageBonus || 0);
    this.gameState.diamondMineBoost = prestigeTreeEffects.mineBoost || 0;
    this.gameState.globalCostReduction = 0;
    this.gameState.clickSPSRatio = 0;
    this.gameState.godModeMultiplier = 1;

    // 6. Diamanten-Shop Boni
    let diamondStaticClick = 1;
    let diamondStaticSPS = 1;

    diamondShopUpgrades.forEach((upgrade) => {
      // Einmalkäufe: alte Spielstände mit Mehrfachkäufen zählen nur einmal
      const count = Math.min(
        this.gameState.diamondShopPurchases[upgrade.id] || 0,
        upgrade.maxPurchases,
      );
      if (count > 0) {
        switch (upgrade.type) {
          case "click_mult_static":
            diamondStaticClick *= upgrade.value * count;
            break;
          case "sps_mult_static":
            diamondStaticSPS += upgrade.value * count;
            break;
          case "prestige_point_eff":
            this.gameState.prestigePointMultiplier += upgrade.value * count;
            break;
          case "auto_diamond_mine":
            this.gameState.autoDiamondMineUnlocked = true;
            break;
          case "crit_chance":
            this.gameState.critChance += upgrade.value * count;
            break;
          case "crit_damage":
            this.gameState.critDamageMult += upgrade.value * count;
            break;
          case "mine_boost":
            this.gameState.diamondMineBoost += upgrade.value * count;
            break;
          case "cost_reduction_global":
            this.gameState.globalCostReduction += upgrade.value * count;
            break;
          case "click_sps_link":
            this.gameState.clickSPSRatio += upgrade.value * count;
            break;
          case "global_god_mode":
            this.gameState.godModeMultiplier *= 1 + upgrade.value;
            break;
        }
      }
    });

    // Diamanten-Boni anwenden
    prestigeClickMultiplier += diamondStaticClick - 1;
    this.gameState.globalSPSMultiplier *= diamondStaticSPS;
    this.gameState.globalSPSMultiplier *= this.gameState.godModeMultiplier;

    // 7. Gilden Boni (Basierend auf Gilden-Level!)
    this.gameState.guildCostReduction = 0;
    this.gameState.guildPrestigeBonus = 0;
    this.gameState.guildGlobalMultiplier = 1;
    this.gameState.guildSPSMultiplier = 0;

    const gLevel = this.gameState.guildLevel || 1;

    // Automatische Boni pro Level
    if (gLevel >= 2) this.gameState.guildSPSMultiplier += 0.1; // Lv 2: +10% SPS
    if (gLevel >= 3) prestigeClickMultiplier += 0.1; // Lv 3: +10% Klick
    if (gLevel >= 5) this.gameState.guildCostReduction += 0.05; // Lv 5: -5% Kosten
    if (gLevel >= 7) this.gameState.guildPrestigeBonus += 0.1; // Lv 7: +10% Prestige Punkte
    if (gLevel >= 10) this.gameState.guildGlobalMultiplier *= 2.0; // Lv 10: VERDOPPELUNG (x2)
    if (gLevel >= 15) this.gameState.guildSPSMultiplier += 0.5; // Lv 15: +50% SPS
    if (gLevel >= 20) this.gameState.guildGlobalMultiplier *= 5.0; // Lv 20: x5 Global!

    // Gilden-Effekte final verrechnen
    this.gameState.prestigePointMultiplier += this.gameState.guildPrestigeBonus;
    this.gameState.globalSPSMultiplier *= this.gameState.guildGlobalMultiplier;

    // 8. Achievements Boni
    // SPS-Boni von Erfolgen und Artefakten werden addiert und danach als
    // Faktor (1 + Summe) verrechnet, sonst verpuffen sie bei großen Multiplikatoren.
    let bonusSps = 0;
    achievementsData.forEach((achievement, index) => {
      if (this.gameState.achievementsUnlocked[index]) {
        const bonus = achievement.bonus;
        switch (bonus.type) {
          case "sps_mult":
            bonusSps += bonus.value * ACHIEVEMENT_SPS_WEIGHT;
            break;
          case "click_mult":
            prestigeClickMultiplier += bonus.value;
            break;
          case "prestige_efficiency":
            this.gameState.prestigePointMultiplier += bonus.value;
            break;
          case "global_mult":
            // Klicks bekommen das über globalSPSMultiplier mit
            bonusSps += bonus.value * ACHIEVEMENT_SPS_WEIGHT;
            break;
          case "cost_reduction_global":
            this.gameState.globalCostReduction += bonus.value;
            break;
          case "mine_boost":
            this.gameState.diamondMineBoost += bonus.value;
            break;
        }
      }
    });

    // 8.5 Artefakt Boni
    this.gameState.artifactMineCostRed = 0; // Spezieller Stat für Mine
    this.gameState.artifactCooldownRed = 0;
    this.gameState.artifactOfflineBoost = 0;

    // Sicherstellen, dass das Array existiert
    if (this.gameState.collectedArtifacts && this.artifactsData) {
      this.gameState.collectedArtifacts.forEach((artId) => {
        const art = this.artifactsData.find((a) => a.id === artId);
        if (art) {
          switch (art.bonusType) {
            case "sps_mult":
              bonusSps += art.value;
              break;
            case "click_mult":
              prestigeClickMultiplier += art.value;
              break;
            case "prestige_efficiency":
              this.gameState.prestigePointMultiplier += art.value;
              break;
            case "mine_cost":
              this.gameState.artifactMineCostRed =
                (this.gameState.artifactMineCostRed ?? 0) + art.value;
              break;
            case "cost_reduction_global":
              this.gameState.globalCostReduction += art.value;
              break;
            case "cooldown_red":
              this.gameState.artifactCooldownRed =
                (this.gameState.artifactCooldownRed ?? 0) + art.value;
              break;
            case "offline_boost":
              // Wirkt beim Laden (OfflineSystem.checkOfflineProgress)
              this.gameState.artifactOfflineBoost =
                (this.gameState.artifactOfflineBoost ?? 0) + art.value;
              break;
          }
        }
      });
    }
    this.gameState.globalSPSMultiplier *= 1 + bonusSps;

    // 8.6 Gilden-Projekt Boni (SPS, Klick, Söldner)
    const gUpgrades = this.gameState.guildServerUpgrades || {};

    // Hilfsfunktion: Holt das Level, egal ob alte (Zahl) oder neue (Objekt) Datenstruktur
    const getGuildLvl = (key: string): number =>
      typeof gUpgrades[key] === "object"
        ? gUpgrades[key].level || 0
        : gUpgrades[key] || 0;

    // Synergie-Netzwerk: +1% SPS pro Level
    this.gameState.guildSPSMultiplier += getGuildLvl("guild_sps") * 0.01;

    // Schwarm-Intelligenz: +2% Klick-Stärke pro Level
    prestigeClickMultiplier += getGuildLvl("guild_click") * 0.02;
    // --- 8.7 GEM KONZERN BONI (Final Balanced) ---
    const gemUps = this.gameState.gemUpgrades || {};

    // 1. Rabatt-Karte (-2% Kosten pro Level)
    if (gemUps["gem_discount"]) {
      this.gameState.globalCostReduction += gemUps["gem_discount"] * 0.02;
    }

    // 2. Prestige-Magnet (+5% Prestige Punkte pro Level) -> VORHER 10%
    if (gemUps["gem_prestige"]) {
      this.gameState.prestigePointMultiplier += gemUps["gem_prestige"] * 0.05;
    }

    // 3. Gewinn-Verdoppler (x2 Global, Max 1 Level)
    if (gemUps["gem_double"]) {
      // Da Max Level = 1 ist, einfach * 2 rechnen
      const doubleMulti = 2;
      // Klicks bekommen das über globalSPSMultiplier mit
      this.gameState.globalSPSMultiplier *= doubleMulti;
    }

    // 4. Offline Bonus (Zeit-Dehner)
    this.gameState.gemOfflineBonus = (gemUps["gem_offline"] || 0) * 0.1;

    // 5. Gieriger Blick (Mine) - Bereits beim Kauf angewendet, aber hier zur Sicherheit für Neuberechnung
    // Hinweis: diamondMineBoost wird oft beim Laden gesetzt, daher addieren wir hier nur den dynamischen Teil,
    // oder wir verlassen uns auf den Wert im State. Besser ist es, den Wert hier sauber neu zu berechnen:
    // (diamondMineBoost wird oben in Abschnitt 5 zurückgesetzt und von
    // Diamanten-Shop und Erfolgen befüllt – hier nur den Gem-Anteil addieren.)
    if (gemUps["gem_greed"]) {
      this.gameState.diamondMineBoost += gemUps["gem_greed"] * 0.05;
    }

    // 6. Schicksals-Politur (Crit): addiert auf Skill-Tree und Diamanten-Shop
    if (gemUps["gem_luck"]) {
      this.gameState.critChance += gemUps["gem_luck"] * 0.01;
    }

    // 9. Finale Berechnung
    this.gameState.klickKraftMultiplier =
      baseClickMultiplier + prestigeClickMultiplier;

    const prestigeBonus =
      1 + this.gameState.gesamt_prestige_punkte * this.getPointEfficiency();
    const resetBonus =
      1 + this.gameState.prestigeResets * this.gameState.prestigeResetBonus;

    // WICHTIG: Hier wird jetzt ALLES zusammengeführt
    // Global SPS * Gilden SPS * Prestige Punkte * Resets * Skill-Tree (Urknall etc.)
    this.gameState.globalerPrestigeMultiplikator =
      compressPrestigeMultiplier(
        prestigeBonus * resetBonus * prestigeTreeEffects.spsMultiplier,
      ) *
      this.gameState.globalSPSMultiplier *
      (1 + this.gameState.guildSPSMultiplier);
  }

  /**
   * Prestige-Effizienz: Basis + Skill-Tree (pointEfficiency) plus alle Zusatzboni aus
   * Diamanten-Shop, Gems, Erfolgen, Artefakten, Gilde und Pet (prestigePointMultiplier
   * startet bei 0.05 und wird in applyAllBoni nur erhöht).
   */
  getPointEfficiency(): number {
    const extra = Math.max(0, this.gameState.prestigePointMultiplier - 0.05);
    return this.calculatePrestigeEffects().pointEfficiency + extra;
  }

  computeTotalSPS(): number {
    let baseSPS = this.getSmileysPerSecond();
    const prestigeEffects = this.calculatePrestigeEffects();
    const points = this.gameState.gesamt_prestige_punkte || 0;
    const pointsBonus = 1 + points * this.getPointEfficiency();
    const resets = this.gameState.prestigeResets || 0;
    const resetBonus = 1 + resets * 0.01;

    // Global Multiplier enthält jetzt ALLES (siehe applyAllBoni)
    this.gameState.globalerPrestigeMultiplikator =
      compressPrestigeMultiplier(
        prestigeEffects.spsMultiplier * pointsBonus * resetBonus,
      ) *
      this.gameState.globalSPSMultiplier *
      (1 + (this.gameState.guildSPSMultiplier || 0));

    this.gameState.totalSPS =
      baseSPS * this.gameState.globalerPrestigeMultiplikator;

    // Skills und Zufalls-Buffs
    this.gameState.totalSPS *= this.getTemporarySpsMultiplier();

    this.gameState.petsUnlocked = prestigeEffects.petsUnlocked;
    this.gameState.diamondMineUnlocked = prestigeEffects.mineUnlocked;
    this.gameState.guildsUnlocked = prestigeEffects.guildsUnlocked;

    return this.gameState.totalSPS;
  }

  /** Zeitlich begrenzte SPS-Faktoren: Skills (Overdrive, Hyper-Minute) und Zufalls-Events. */
  getTemporarySpsMultiplier(): number {
    const { skills, activeBuffs } = this.gameState;
    let mult = activeBuffs.spsMultiplier;
    if (skills.overdrive.active) mult *= 2;
    if (skills.hyperMinute.active) mult *= 5;
    return mult;
  }

  getSmileysPerSecond(): number {
    let baseSPS = 0;
    buildingsData.forEach((item, index) => {
      const buildingSPS =
        (item.baseSPS || 0) *
        (this.gameState.buildingCounts[index] || 0) *
        (item.prestigeMulti || 1);
      baseSPS += buildingSPS;
    });
    return baseSPS;
  }
}
