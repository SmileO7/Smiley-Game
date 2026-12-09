import type { Pet, DiamondShopUpgrade } from "../core/types";

/* ======================================================= */
/* 4. PET SYSTEM DATA                                     */
/* ======================================================= */
export const petsData: Pet[] = [
  {
    id: "pet_rock",
    name: "Haus-Stein",
    icon: "🪨",
    description: "Er tut nichts, aber er motiviert dich. +% % Klick-Stärke.",
    effectType: "click_mult",
    baseEffect: 0.1,
    costGrowth: 1.5,
    levelCost: 5,
    maxLevel: 10,
  },
  {
    id: "pet_dog",
    name: "Bello",
    icon: "🐶",
    description: "Er bellt Kunden an. Klickt automatisch %x pro Sekunde.",
    effectType: "auto_click",
    baseEffect: 1,
    costGrowth: 1.8,
    levelCost: 15,
    maxLevel: 5,
  },
  {
    id: "pet_cat",
    name: "Manager-Katze",
    icon: "😼",
    description: "Sie beurteilt deine Arbeit. +% % auf gesamte SPS Produktion.",
    effectType: "sps_mult",
    baseEffect: 0.05,
    costGrowth: 2.0,
    levelCost: 25,
    maxLevel: 20,
  },
  {
    id: "pet_dragon",
    name: "Gold-Drache",
    icon: "🐉",
    description: "Hortet Schätze. Gebäude sind % % billiger.",
    effectType: "cost_reduction_buildings",
    baseEffect: 0.02,
    costGrowth: 2.5,
    levelCost: 100,
    maxLevel: 100,
  },
];

/* ======================================================= */
/* 5. DIAMOND SHOP & GILDEN                               */
/* ======================================================= */

// ================================================================================================================
// === DIAMANTEN SHOP UPGRADES (10 Slots) ===
// ================================================================================================================
export const diamondShopUpgrades: DiamondShopUpgrade[] = [
  // --- BASIS UPGRADES (ID 0-3) ---
  {
    id: 0,
    name: "Diamanten-Hände",
    description: "Permanent 10x mehr Klickkraft (Multiplikativ).",
    cost: 250,
    value: 10,
    type: "click_mult_static",
    maxPurchases: 1,
  },
  {
    id: 1,
    name: "SPS-Kompressor",
    description: "Verdoppelt deine gesamte SPS (x2).",
    cost: 500,
    value: 1,
    type: "sps_mult_static",
    maxPurchases: 1,
  },
  {
    id: 2,
    name: "Prestige-Beschleuniger",
    description: "Erhöht Prestige-Punkte-Effektivität um +10%.",
    cost: 1000,
    value: 0.1,
    type: "prestige_point_eff",
    maxPurchases: 1,
  },
  {
    id: 3,
    name: "Automatisierte Mine",
    description: "Die Mine produziert passiv 10% Ertrag/Sek.",
    cost: 2500,
    value: 1,
    type: "auto_diamond_mine",
    maxPurchases: 1,
  },
  {
    id: 4,
    name: "Kritische Linse",
    description: "+15% Chance auf Kritische Treffer beim Klicken.",
    cost: 1500,
    value: 0.15,
    type: "crit_chance",
    maxPurchases: 1,
  },
  {
    id: 5,
    name: "Kritischer Verstärker",
    description: "Erhöht den Schaden kritischer Treffer um +200%.",
    cost: 3000,
    value: 2.0,
    type: "crit_damage",
    maxPurchases: 1,
  },
  {
    id: 6,
    name: "Diamant-Bohrer",
    description: "Erhöht den Ertrag des Minigames um +50%.",
    cost: 4000,
    value: 0.5,
    type: "mine_boost",
    maxPurchases: 1,
  },
  {
    id: 7,
    name: "Effiziente Architektur",
    description: "Reduziert ALLE Gebäudekosten um 5%.",
    cost: 6000,
    value: 0.05,
    type: "cost_reduction_global",
    maxPurchases: 1,
  },
  {
    id: 8,
    name: "Synergie-Matrix",
    description: "Addiert 3% deiner SPS zu deinem Klick-Schaden.",
    cost: 15000,
    value: 0.03,
    type: "click_sps_link",
    maxPurchases: 1,
  },
  {
    id: 9,
    name: "Göttliche Energie",
    description: "Ein extrem starker x1.5 Multiplikator auf ALLES.",
    cost: 100000,
    value: 0.5,
    type: "global_god_mode",
    maxPurchases: 1,
  },
];

