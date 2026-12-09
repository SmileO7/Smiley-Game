import type { Artifact } from "../core/types";

/* ======================================================= */
/* 7. ARTEFAKTE (MUSEUM)                                   */
/* ======================================================= */

export const artifactsData: Artifact[] = [
  {
    id: "art_coin",
    name: "Antike Münze",
    desc: "+5% Globaler SPS Bonus",
    rarity: "common",
    bonusType: "sps_mult",
    value: 0.05,
  },
  {
    id: "art_fossil",
    name: "Versteinerter Smiley",
    desc: "+10% Klick-Stärke",
    rarity: "common",
    bonusType: "click_mult",
    value: 0.1,
  },
  {
    id: "art_compass",
    name: "Rostiger Kompass",
    desc: "+2% Prestige Punkte",
    rarity: "rare",
    bonusType: "prestige_efficiency",
    value: 0.02,
  },
  {
    id: "art_pickaxe",
    name: "Goldene Spitzhacke",
    desc: "-10% Minen-Upgrade Kosten",
    rarity: "rare",
    bonusType: "mine_cost",
    value: 0.1,
  },
  {
    id: "art_crystal",
    name: "Mana Kristall",
    desc: "-5% Cooldown für Skills",
    rarity: "epic",
    bonusType: "cooldown_red",
    value: 0.05,
  },
  {
    id: "art_crown",
    name: "Krone des Gierigen",
    desc: "Verdoppelt alle Offline-Einnahmen",
    rarity: "legendary",
    bonusType: "offline_boost",
    value: 1.0,
  },

  // --- NEUE LATEGAME ARTEFAKTE ---
  {
    id: "art_void",
    name: "Splitter der Leere",
    desc: "Kosmischer Rabatt (-3% Kosten auf ALLES)",
    rarity: "epic",
    bonusType: "cost_reduction_global",
    value: 0.03,
  },
  {
    id: "art_core",
    name: "Leuchtender Erdkern",
    desc: "Gewaltige Hitze (+50% Klick-Stärke)",
    rarity: "legendary",
    bonusType: "click_mult",
    value: 0.5,
  },
];

