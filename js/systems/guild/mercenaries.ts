// js/systems/guild/mercenaries.ts – Söldner, Quests und Talente
// Methoden von GuildSystem (siehe applyMixin).

import { guildQuestData, MERCENARY_TALENTS } from "../../data";
import type {
  GuildQuest,
  Mercenary,
  MercenaryClassKey,
  MercenaryTalents,
  MercenaryTalentType,
} from "../../types";
import type { GuildSystem } from "../GuildSystem";
import { getTalentBonus } from "./talents";

/** So lange ist ein Söldner nach einer gescheiterten Mission verletzt. */
const RECOVERY_MS = 5 * 60 * 1000;
/** Basis-Chance auf ein Werkzeug (TNT/Bohrer) bei erfolgreicher Mission. */
const QUEST_ITEM_BASE_CHANCE = 0.1;

export class GuildMercenariesMixin {
  recruitMercenary(this: GuildSystem): void {
    const state = this.game.gameState;
    // Kosten: 1 Mrd * Anzahl Söldner
    const cost = 1000000000 * (state.guildMercenaries.length + 1);

    if (state.aktuelle_smileys < cost) {
      this.game.showNotification(
        "❌ Nicht genug Smileys zum Anheuern!",
        "error",
      );
      return;
    }
    if (state.guildMercenaries.length >= 5) {
      // Max 5 Söldner
      this.game.showNotification("Deine Kaserne ist voll (Max 5)!", "error");
      return;
    }

    state.aktuelle_smileys -= cost;

    const names = [
      "Geralt",
      "Xena",
      "Arthur",
      "Merlin",
      "Robin",
      "Buffy",
      "Conan",
      "Viking",
    ];
    const types: MercenaryClassKey[] = ["scout", "miner", "fighter"];

    const newMerc: Mercenary = {
      id: "merc_" + Date.now(),
      name: names[Math.floor(Math.random() * names.length)],
      level: 1,
      xp: 0,
      maxXp: 100,
      type: types[Math.floor(Math.random() * types.length)],
      status: "idle",
      questId: null,
      talents: {
        availablePoints: 0,
        spentPoints: 0,
        choices: {},
      },
    };

    // HIER WAR DER CODE - JETZT GELÖSCHT!

    state.guildMercenaries.push(newMerc);
    this.game.showNotification("⚔️ Neuer Söldner angeheuert!", "success");
    this.game.updateUI();
    this.renderGuildsContent();
    this.game.speichereSpiel();
  }

  // --- QUEST LOGIK (NEU) ---

  generateGuildQuests(this: GuildSystem, force = false): void {
    const state = this.game.gameState;
    if (!state.guildAvailableQuests) state.guildAvailableQuests = [];

    const now = Date.now();
    const COOLDOWN = 30 * 60 * 1000;

    const needsRefill = state.guildAvailableQuests.length === 0;
    const cooldownOver = now - (state.lastQuestFolderRefresh || 0) > COOLDOWN;

    if (!force && !needsRefill && !cooldownOver) return;

    state.lastQuestFolderRefresh = now;

    if (state.guildAvailableQuests.length > 5) {
      state.guildAvailableQuests = state.guildAvailableQuests.slice(0, 5);
    }
    if (state.guildAvailableQuests.length === 5) return;

    const rarities = [
      {
        name: "Gewöhnlich",
        multi: 1,
        color: "#fff",
        chance: 0.6,
        failRisk: 0.05,
      },
      {
        name: "Selten",
        multi: 3,
        color: "#009ffd",
        chance: 0.3,
        failRisk: 0.15,
      },
      {
        name: "Episch",
        multi: 8,
        color: "#9c27b0",
        chance: 0.09,
        failRisk: 0.3,
      },
      {
        name: "Legendär",
        multi: 20,
        color: "#ff9800",
        chance: 0.01,
        failRisk: 0.5,
      },
    ];

    // NEU: Unsere 3 Spezialisierungen
    const questFocuses = [
      { id: "gold", prefix: "💰", chance: 0.4 },
      { id: "gems", prefix: "💎", chance: 0.3 },
      { id: "exp", prefix: "⚔️", chance: 0.3 },
    ];

    while (state.guildAvailableQuests.length < 5) {
      // 1. Seltenheit auswürfeln
      const r = Math.random();
      let rarity = rarities[0];
      if (r > 0.99) rarity = rarities[3];
      else if (r > 0.9) rarity = rarities[2];
      else if (r > 0.6) rarity = rarities[1];

      // 2. Fokus auswürfeln
      const rFocus = Math.random();
      let focus = questFocuses[0];
      if (rFocus > 0.7) focus = questFocuses[2];
      else if (rFocus > 0.4) focus = questFocuses[1];

      const duration = Math.floor(Math.random() * 300) + 60; // 1 bis 6 Minuten
      const loc =
        guildQuestData.locations[
          Math.floor(Math.random() * guildQuestData.locations.length)
        ];
      const act =
        guildQuestData.actions[
          Math.floor(Math.random() * guildQuestData.actions.length)
        ];

      // Name bekommt jetzt ein passendes Icon davor!
      let name = `${focus.prefix} ${loc} ${act}`;

      // 3. BELOHNUNGEN VERTEILEN
      let r_smileys = 0;
      let r_diamonds = 0;
      let r_gems = 0;
      let r_guildXP = 10 * rarity.multi;
      let r_mercXP = 25 * rarity.multi;

      if (focus.id === "gold") {
        // MASSIV Smileys & Gilden-XP
        r_smileys = Math.max(
          100,
          Math.floor((state.totalSPS || 0) * duration * 0.8 * rarity.multi),
        );
        r_guildXP = Math.floor(r_guildXP * 1.5);
      } else if (focus.id === "gems") {
        // DIAMANTEN & GEMS (Keine Smileys)
        r_diamonds = Math.floor((Math.random() * 3 + 2) * rarity.multi);
        if (rarity.name === "Episch" || rarity.name === "Legendär") {
          r_gems = Math.floor((Math.random() * 2 + 1) * rarity.multi * 0.5); // Gems nur bei seltenen Quests!
        }
        r_smileys = Math.floor(
          (state.totalSPS || 0) * duration * 0.05 * rarity.multi,
        ); // Nur ein kleines Taschengeld
      } else if (focus.id === "exp") {
        // MASSIV SÖLDNER XP (Für Level-Ups)
        r_mercXP = Math.floor(r_mercXP * 3);
        r_smileys = Math.floor(
          (state.totalSPS || 0) * duration * 0.1 * rarity.multi,
        );
        if (Math.random() > 0.5) r_diamonds = rarity.multi; // Kleine Chance auf einen Dia
      }

      state.guildAvailableQuests.push({
        id: Date.now() + Math.random(),
        name: name,
        rarity: rarity,
        duration: duration,
        baseDuration: duration,
        failRisk: rarity.failRisk,
        focus: focus.id, // Speichern wir für spätere Nutzung
        rewards: {
          smileys: r_smileys,
          diamonds: r_diamonds,
          gems: r_gems,
          guildXP: r_guildXP,
          mercXP: r_mercXP,
        },
        assignedMerc: null,
        startTime: null,
      });
    }
  }

  assignMercenaryToQuest(this: GuildSystem, questId: number): void {
    const state = this.game.gameState;

    if (!this.selectedMercenaryId) {
      this.game.showNotification("Wähle erst einen Söldner aus!", "error");
      return;
    }

    const merc = state.guildMercenaries.find(
      (m) => m.id === this.selectedMercenaryId,
    );
    if (!merc || merc.status !== "idle") {
      this.game.showNotification("Dieser Söldner ist beschäftigt!", "error");
      return;
    }

    const questIndex = state.guildAvailableQuests.findIndex(
      (q) => q.id === questId,
    );
    if (questIndex === -1) return;

    // Quest-Objekt klonen
    const quest: GuildQuest = JSON.parse(
      JSON.stringify(state.guildAvailableQuests[questIndex]),
    );

    // --- BONI ANWENDEN (KLASSE + TALENTE) ---
    if (quest.rewards) {
      // 1. ZEIT-BERECHNUNG
      let timeMult = 1.0;
      if (merc.type === "fighter") timeMult *= 0.8; // Basis: Fighter sind 20% schneller
      // Talent-Check (z.B. Berserker oder Eilbote)
      timeMult *= this.getMercenaryTalentBonus(merc, "time");

      const baseDuration = quest.baseDuration || quest.duration;
      quest.duration = Math.floor(baseDuration * timeMult);

      // 2. GILDEN-XP
      let gxpMult = 1.0;
      if (merc.type === "scout") gxpMult = 1.5; // Basis: Scout +50% XP
      // Talent-Check (z.B. Diplomat)
      gxpMult *= this.getMercenaryTalentBonus(merc, "gxp");

      quest.rewards.guildXP = Math.floor(
        (quest.rewards.guildXP || 0) * gxpMult,
      );

      // 3. LOOT (DIAMANTEN & GEMS)
      let lootMult = 1.0;
      if (merc.type === "miner") lootMult = 1.2; // Basis: Miner +20% Loot

      // Spezifische Talent-Checks
      const diaTalent = this.getMercenaryTalentBonus(merc, "diamonds"); // z.B. Tiefengräber
      const gemTalent = this.getMercenaryTalentBonus(merc, "gems"); // z.B. Void-Gräber

      // Berechnung
      if (quest.rewards.diamonds > 0) {
        quest.rewards.diamonds = Math.ceil(
          quest.rewards.diamonds * lootMult * diaTalent,
        );
      }
      if (quest.rewards.gems > 0) {
        quest.rewards.gems = Math.ceil(
          quest.rewards.gems * lootMult * gemTalent,
        );
      }

      // 4. SMILEYS (GOLD) - z.B. durch "Händler"-Talent beim Scout
      const goldTalent = this.getMercenaryTalentBonus(merc, "gold");
      if (goldTalent !== 1.0) {
        quest.rewards.smileys = Math.floor(quest.rewards.smileys * goldTalent);
      }
    }

    // Quest-Metadaten setzen
    quest.assignedMerc = merc.id;
    quest.startTime = Date.now();
    quest.notified = false;

    // Söldner-Status updaten
    merc.status = "busy";
    merc.questId = quest.id;

    // Listen-Management
    if (!state.guildActiveQuests) state.guildActiveQuests = [];
    state.guildActiveQuests.push(quest);
    state.guildAvailableQuests.splice(questIndex, 1);

    this.selectedMercenaryId = null;

    // UI und Speicher
    this.renderGuildsContent();
    this.game.speichereSpiel();
    this.game.showNotification(`⚔️ ${merc.name} ist aufgebrochen!`, "success");
  }

  // Zahlt Gilden-XP und Währungen einer Quest aus (ohne Söldner-XP)
  applyQuestRewards(this: GuildSystem, rewards: GuildQuest["rewards"]): void {
    const state = this.game.gameState;
    this.addGuildXP(rewards.guildXP || 0);
    this.game.addSmileys(rewards.smileys || 0);
    state.diamanten += rewards.diamonds || 0;
    state.gems += rewards.gems || 0;
  }

  /** Würfelt ein Werkzeug-Fund (TNT/Bohrer) und legt es ins Minen-Inventar. */
  rollQuestItem(this: GuildSystem, merc: Mercenary): "tnt" | "drill" | null {
    const chance =
      QUEST_ITEM_BASE_CHANCE * this.getMercenaryTalentBonus(merc, "items");
    if (Math.random() >= chance) return null;
    const tool = Math.random() < 0.5 ? "tnt" : "drill";
    this.game.gameState.mineInventory[tool]++;
    return tool;
  }

  claimQuest(this: GuildSystem, questId: number): void {
    const state = this.game.gameState;
    const index = state.guildActiveQuests.findIndex((q) => q.id === questId);
    if (index === -1) return;

    const quest = state.guildActiveQuests[index];
    const merc = state.guildMercenaries.find(
      (m) => m.id === quest.assignedMerc,
    );

    // 1. Zeit-Check
    const elapsed = (Date.now() - (quest.startTime ?? 0)) / 1000;
    if (elapsed < quest.duration) return;

    // 2. Gelingt die Mission? Risiko der Quest, gesenkt durch das Talent "Leibwächter".
    const failChance = merc
      ? Math.min(
          1,
          (quest.failRisk || 0) * this.getMercenaryTalentBonus(merc, "risk"),
        )
      : 0;
    const failed = Math.random() < failChance;
    if (failed) {
      // Misserfolg: halbe Beute, keine Söldner-EP, Söldner ist kurz verletzt
      const r = quest.rewards;
      r.smileys = Math.floor((r.smileys || 0) / 2);
      r.diamonds = Math.floor((r.diamonds || 0) / 2);
      r.gems = Math.floor((r.gems || 0) / 2);
      r.guildXP = Math.floor((r.guildXP || 0) / 2);
      r.mercXP = 0;
    }

    // 3. EP Verteilung
    if (merc) {
      // Söldner-XP: Talent "Veteran" und Gilden-Projekt "Elite-Ausbildung"
      const gUp = state.guildServerUpgrades?.guild_mercs;
      const mercsLevel = typeof gUp === "object" ? gUp.level || 0 : gUp || 0;
      const mercsBonus =
        1 +
        mercsLevel * (this.upgradeDefinitions.guild_mercs?.bonusPerLevel ?? 0);
      merc.xp += Math.floor(
        quest.rewards.mercXP *
          this.getMercenaryTalentBonus(merc, "mxp") *
          mercsBonus,
      );
      // Level Up Check für Söldner
      if (merc.xp >= merc.maxXp) {
        merc.level++;
        merc.xp -= merc.maxXp;
        merc.maxXp = Math.floor(merc.maxXp * 1.8);
        this.game.showNotification(
          `${merc.name} ist nun Level ${merc.level}!`,
          "success",
        );
      }
      merc.questId = null;
      if (failed) {
        merc.status = "recovering";
        merc.recoveryUntil = Date.now() + RECOVERY_MS;
      } else {
        merc.status = "idle";
      }
    }

    // Beute-Funde: "Schatzsucher" erhöht die Chance auf ein Werkzeug
    const foundTool = !failed && merc ? this.rollQuestItem(merc) : null;

    // 4. Gilden-XP und Währungen auszahlen
    this.applyQuestRewards(quest.rewards);

    // 5. Feedback & Speichern
    const rewardText = `+${this.game.formatNumber(quest.rewards.smileys)} ☺, +${quest.rewards.diamonds} 💎, +${quest.rewards.gems || 0} ✨`;
    if (failed) {
      this.game.showNotification(
        `Mission fehlgeschlagen! ${merc?.name} ist verletzt. Trostpreis: ${rewardText}`,
        "error",
      );
    } else {
      this.game.showNotification(
        `Mission abgeschlossen! ${rewardText}${foundTool ? `, +1 ${foundTool === "tnt" ? "🧨" : "🔩"}` : ""}`,
        "success",
      );
    }

    state.guildActiveQuests.splice(index, 1);
    this.generateGuildQuests();
    this.renderGuildsContent();
    this.game.updateUI();
    this.game.speichereSpiel();
  }

  getMercenaryTalentBonus(
    this: GuildSystem,
    merc: Mercenary,
    type: MercenaryTalentType,
  ): number {
    return getTalentBonus(merc, type);
  }

  openTalentMenu(this: GuildSystem, mercId: string): void {
    const merc = this.game.gameState.guildMercenaries.find(
      (m) => m.id === mercId,
    );
    if (!merc || !merc.talents || merc.talents.availablePoints <= 0) return;

    // Welches Level-Paket ist als nächstes dran?
    // Wenn choices.level5 fehlt, zeige level5, sonst level10 etc.
    let targetLevelKey: keyof MercenaryTalents = "level5";
    if (merc.talents.choices.level5) targetLevelKey = "level10";
    // Erweitere dies, wenn du mehr Level hast!

    const options = MERCENARY_TALENTS[merc.type][targetLevelKey];
    if (!options) {
      this.game.showNotification(
        "Keine weiteren Talente auf dieser Stufe!",
        "info",
      );
      return;
    }

    const modal = document.getElementById("merc-talent-modal")!;
    const container = document.getElementById("talent-options-container")!;
    const title = document.getElementById("talent-modal-title")!;
    const desc = document.getElementById("talent-modal-desc")!;

    title.innerText = `${merc.name}: Stufe ${targetLevelKey.replace("level", "")}`;
    desc.innerText = `Wähle eine Spezialisierung. Diese Wahl ist permanent!`;
    container.innerHTML = "";

    options.forEach((opt) => {
      const card = document.createElement("div");
      card.className = "info-upgrade-item";
      card.style.cssText =
        "cursor:pointer; text-align:center; border: 1px solid #444; transition: transform 0.2s;";
      card.innerHTML = `
                <div style="font-size:3em; margin-bottom:10px;">${opt.icon}</div>
                <div style="font-weight:bold; color:#fff;">${opt.name}</div>
                <div style="font-size:0.8em; color:#aaa; margin:10px 0;">${opt.desc}</div>
                <button class="btn-confirm" style="width:100%; font-size:0.7em;">WÄHLEN</button>
            `;

      card.onclick = () => {
        this.selectTalent(mercId, targetLevelKey, opt.id);
        modal.style.display = "none";
      };
      container.appendChild(card);
    });

    modal.style.display = "flex";
  }

  selectTalent(
    this: GuildSystem,
    mercId: string,
    levelKey: string,
    talentId: string,
  ): void {
    const merc = this.game.gameState.guildMercenaries.find(
      (m) => m.id === mercId,
    );
    if (!merc) return;

    // Wahl speichern
    merc.talents.choices[levelKey] = talentId;
    merc.talents.availablePoints--;
    merc.talents.spentPoints++;

    this.game.showNotification("✨ Talent freigeschaltet!", "success");
    this.game.playLevelUpSound();
    this.game.speichereSpiel();
    this.renderGuildsContent();
  }
}
