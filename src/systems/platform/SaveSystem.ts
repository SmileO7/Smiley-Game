// js/systems/SaveSystem.ts

import { prestigeUpgrades } from "../../data";
import type { GameState } from "../../core/types";

/** Was SaveSystem vom Spiel braucht (SmileyGame erfüllt das). */
interface SaveHost {
  gameState: GameState;
  showNotification(message: string, type?: string): void;
}

/** Das, was im localStorage landet. */
export type SaveData = Partial<GameState> & { version: string };

export class SaveSystem {
  game: SaveHost;
  saveKey: string;
  deviceKey: string;

  constructor(game: SaveHost) {
    this.game = game;
    this.saveKey = "smileyGameSave";
    this.deviceKey = "smiley_device_id";
  }

  init() {
    this.ensureDeviceId(); // ← ZUERST Device ID, dann laden
    this.load();
  }

  ensureDeviceId() {
    let deviceId = localStorage.getItem(this.deviceKey);

    if (!deviceId) {
      deviceId = ["uid", Date.now().toString(36), crypto.randomUUID()].join(
        "_",
      );

      localStorage.setItem(this.deviceKey, deviceId);
    }

    this.game.gameState.playerId = deviceId;
  }

  save() {
    const saveData = this.createSaveData(); // ← FIX: createSaveData, nicht createSaveDate

    try {
      localStorage.setItem(this.saveKey, this.encode(saveData));
    } catch (error) {
      console.error("Spielstand konnte nicht gespeichert werden:", error);
      this.game.showNotification("Fehler beim Speichern!", "error");
    }
  }

  // Emoji-sicheres Base64 (kompatibel zu älteren Spielständen und Cloud-Saves)
  encode(data: SaveData): string {
    const utf8 = encodeURIComponent(JSON.stringify(data)).replace(
      /%([0-9A-F]{2})/g,
      (_, hex) => String.fromCharCode(parseInt(hex, 16)),
    );
    return btoa(utf8);
  }

  decode(raw: string): Partial<GameState> & { gameState?: Partial<GameState> } {
    let str = raw;
    if (str.startsWith('"') && str.endsWith('"')) str = str.slice(1, -1);

    // Ältester Modus: reines JSON
    if (str.trim().startsWith("{")) return JSON.parse(str);

    const binary = atob(str);
    const json = decodeURIComponent(
      binary
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(json);
  }

  /** Lädt einen Spielstand (aus `raw` oder, ohne Argument, aus dem localStorage). */
  load(raw?: string): boolean {
    const rawSave = raw ?? localStorage.getItem(this.saveKey);
    if (!rawSave) return false;

    try {
      const parsed = this.decode(rawSave);
      this.applySaveData(parsed.gameState || parsed);
      return true;
    } catch (error) {
      console.error("Spielstand konnte nicht geladen werden:", error);
      return false;
    }
  }

  createSaveData() {
    // ← FIX: createSaveData, nicht createSaveDate
    const state = this.game.gameState;

    return {
      version: "1.0.0",
      aktuelle_smileys: state.aktuelle_smileys,
      lifetime_smileys: state.lifetime_smileys,
      diamanten: state.diamanten,
      totalClicksLifetime: state.totalClicksLifetime,
      playerName: state.playerName,

      buildingCounts: state.buildingCounts,
      researchStatus: state.researchStatus,

      prestigeResets: state.prestigeResets,
      prestige_punkte_verfügbar: state.prestige_punkte_verfügbar,
      gesamt_prestige_punkte: state.gesamt_prestige_punkte,
      prestigeUpgradeStatus: state.prestigeUpgradeStatus,

      achievementsUnlocked: state.achievementsUnlocked,

      petsUnlocked: state.petsUnlocked,
      petLevels: state.petLevels,
      activePet: state.activePet,

      guildsUnlocked: state.guildsUnlocked,
      guildName: state.guildName,
      guildLevel: state.guildLevel,
      guildXP: state.guildXP,
      guildUpgradeStatus: state.guildUpgradeStatus,
      guildBossLevel: state.guildBossLevel,
      guildMercenaries: state.guildMercenaries,
      guildActiveQuests: state.guildActiveQuests,

      diamondMineUnlocked: state.diamondMineUnlocked,
      diamondShopPurchases: state.diamondShopPurchases,
      mineDepth: state.mineDepth,
      mineGrid: state.mineGrid,
      mineInventory: state.mineInventory,
      isTreasureRoom: state.isTreasureRoom,
      fossilien: state.fossilien,
      mineResearch: state.mineResearch,
      collectedArtifacts: state.collectedArtifacts,

      unlockedSkins: state.unlockedSkins,
      activeSkin: state.activeSkin,

      lastSaveTime: Date.now(),
    };
  }

  applySaveData(saveData: Partial<GameState>) {
    const state = this.game.gameState;

    Object.assign(state, {
      ...saveData, // ← FIX: saveData, nicht saveDate
      buildingCounts: Array.isArray(saveData.buildingCounts)
        ? saveData.buildingCounts
        : state.buildingCounts,
      researchStatus: Array.isArray(saveData.researchStatus)
        ? saveData.researchStatus
        : state.researchStatus,
      // Ältere Spielstände kennen weniger Knoten: auf die aktuelle Länge auffüllen
      prestigeUpgradeStatus: Array.from(
        { length: prestigeUpgrades.length },
        (_, i) =>
          Array.isArray(saveData.prestigeUpgradeStatus)
            ? !!saveData.prestigeUpgradeStatus[i]
            : !!state.prestigeUpgradeStatus[i],
      ),
      achievementsUnlocked: Array.isArray(saveData.achievementsUnlocked)
        ? saveData.achievementsUnlocked // ← FIX: saveData, nicht saveDate
        : state.achievementsUnlocked,
    });
  }
}
