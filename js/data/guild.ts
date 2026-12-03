import type {
  GuildData,
  GuildQuestData,
  GuildUpgradeDefinition,
  MercenaryClassKey,
  MercenaryTalents,
} from "../types";

export const GUILD_DATA: GuildData = {
  mercenaryClasses: {
    fighter: {
      name: "Kämpfer",
      icon: "⚔️",
      description: "Spezialist für gefährliche Monsterjagd-Quests.",
      baseBonus: 0.2,
      levelScaling: 0.02,
    },
    scout: {
      name: "Späher",
      icon: "🏹",
      description: "Findet schneller seltene Artefakte und Relikte.",
      baseBonus: 0.5,
      levelScaling: 0.03,
    },
    miner: {
      name: "Bergbauer",
      icon: "⛏️",
      description: "Spezialisiert auf die Gewinnung von Diamanten.",
      baseBonus: 0.2,
      levelScaling: 0.02,
    },

    questPool: [
      {
        id: "monster_hunt_1",
        name: "Schleim-Plage beseitgen",
        duration: 300,
        requiredClass: "fighter",
        difficulty: 1,
        rewards: {
          guildXP: 50,
          mercXP: 100,
          smileys: 10000,
          diamonds: 2,
          gems: 0,
        },
      },
      {
        id: "expedition_ruins",
        name: "Expedition zu den alten Tempeln",
        duration: 900,
        requiredClass: "scout",
        difficulty: 2,
        rewards: {
          guildXP: 150,
          mercXP: 300,
          smileys: 50000,
          diamonds: 5,
          gems: 1,
        },
      },
      {
        id: "deep_core_mining",
        name: "Abbau im Erdkern",
        duration: 1800,
        requiredClass: "miner",
        difficulty: 3,
        rewards: {
          guildXP: 400,
          mercXP: 800,
          smileys: 250000,
          diamonds: 15,
          gems: 3,
        },
      },
    ],
  },
};

export const guildQuestData: GuildQuestData = {
  locations: [
    "den Emoji-Wald",
    "die Pixel-Mine",
    "den Lach-Palast",
    "den Daten-Strom",
    "die Schatten-Ebene",
    "das Void-Portal",
    "den Gold-Tempel",
    "die Server-Farm",
  ],
  actions: [
    "säubern",
    "erkunden",
    "bewachen",
    "reparieren",
    "infiltrieren",
    "plündern",
    "verteidigen",
    "analysieren",
  ],
  classes: {
    fighter: { name: "Kämpfer", icon: "⚔️", bonusText: "-20% Quest-Dauer" },
    scout: { name: "Späher", icon: "🏹", bonusText: "+50% Gilden-XP" },
    miner: { name: "Bergbauer", icon: "⛏️", bonusText: "+20% Diamanten/Gems" },
  },
};
/* ======================================================= */
/* GILDEN-PROJEKTE (UPGRADES)                              */
/* ======================================================= */
export const guildUpgradesData: Record<string, GuildUpgradeDefinition> = {
  guild_sps: {
    name: "Synergie-Netzwerk",
    desc: "+1% SPS Produktion für alle Mitglieder.",
    baseCost: 1000000000,
    costFactor: 1.8,
    bonusPerLevel: 0.01,
    icon: "⚡",
  },
  guild_click: {
    name: "Schwarm-Intelligenz",
    desc: "+2% Klick-Stärke für alle Mitglieder.",
    baseCost: 500000000,
    costFactor: 1.8,
    bonusPerLevel: 0.02,
    icon: "👆",
  },
  guild_mercs: {
    name: "Elite-Ausbildung",
    desc: "Söldner erhalten +2% mehr XP.",
    baseCost: 5000000000,
    costFactor: 2.0,
    bonusPerLevel: 0.02,
    icon: "⚔️",
  },
};

// =========================================================
// GLOBALER ZUGRIFF: SÖLDNER TALENTE
// =========================================================
export const MERCENARY_TALENTS: Record<MercenaryClassKey, MercenaryTalents> = {
  fighter: {
    level5: [
      {
        id: "berserker",
        name: "Berserker",
        icon: "🪓",
        desc: "Missionszeit -15%",
        value: 0.85,
        type: "time",
      },
      {
        id: "bodyguard",
        name: "Leibwächter",
        icon: "🛡️",
        desc: "Risiko -25%",
        value: 0.75,
        type: "risk",
      },
    ],
    level10: [
      {
        id: "commander",
        name: "Kommandant",
        icon: "🚩",
        desc: "Gilden-XP +50%",
        value: 1.5,
        type: "gxp",
      },
      {
        id: "veteran",
        name: "Veteran",
        icon: "🎖️",
        desc: "Söldner-XP +30%",
        value: 1.3,
        type: "mxp",
      },
    ],
  },
  miner: {
    level5: [
      {
        id: "geologist",
        name: "Geologe",
        icon: "🔍",
        desc: "Smaragd-Chance x2",
        value: 2.0,
        type: "emerald",
      },
      {
        id: "blaster",
        name: "Sprengmeister",
        icon: "🧨",
        desc: "Findet öfter TNT/Bohrer",
        value: 1.5,
        type: "tools",
      },
    ],
    level10: [
      {
        id: "deep_miner",
        name: "Tiefengräber",
        icon: "🚇",
        desc: "Diamanten +50%",
        value: 1.5,
        type: "diamonds",
      },
      {
        id: "corrupted_miner",
        name: "Void-Gräber",
        icon: "👾",
        desc: "Corrupted Gems +30%",
        value: 1.3,
        type: "gems",
      },
    ],
  },
  scout: {
    level5: [
      {
        id: "runner",
        name: "Eilbote",
        icon: "🏃",
        desc: "Missionszeit -20%",
        value: 0.8,
        type: "time",
      },
      {
        id: "merchant",
        name: "Händler",
        icon: "💰",
        desc: "Smileys +40%",
        value: 1.4,
        type: "gold",
      },
    ],
    level10: [
      {
        id: "diplomat",
        name: "Diplomat",
        icon: "🤝",
        desc: "Gilden-XP x2",
        value: 2.0,
        type: "gxp",
      },
      {
        id: "treasure_hunter",
        name: "Schatzsucher",
        icon: "🗺️",
        desc: "Höhere Item-Chance",
        value: 1.25,
        type: "items",
      },
    ],
  },
};
