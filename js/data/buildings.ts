import type { Building, UniqueBuilding } from "../types";

/* ======================================================= */
/* 1. GEBÄUDE-DEFINITIONEN (BASE & UNIQUE)                */
/* ======================================================= */

export const buildingsData: Building[] = [
  {
    name: "Auto-Klicker",
    basePrice: 25,
    growthRate: 1.1,
    baseSPS: 2,
    prestigeMulti: 1,
  },
  {
    name: "Smiley-Baum",
    basePrice: 150,
    growthRate: 1.12,
    baseSPS: 12,
    prestigeMulti: 1,
  },
  {
    name: "Smiley-Fabrik",
    basePrice: 1200,
    growthRate: 1.14,
    baseSPS: 80,
    prestigeMulti: 1,
  },
  {
    name: "Smiley-Mine",
    basePrice: 12000,
    growthRate: 1.15,
    baseSPS: 550,
    prestigeMulti: 1,
  },
  {
    name: "Smiley-Bohrer",
    basePrice: 75000,
    growthRate: 1.15,
    baseSPS: 3200,
    prestigeMulti: 1,
  }, // Preis gesenkt von 100.000
  {
    name: "Smiley-Kernkraftwerk",
    basePrice: 850000,
    growthRate: 1.16,
    baseSPS: 20000,
    prestigeMulti: 1,
  },
  {
    name: "Smiley-Galaxie",
    basePrice: 7500000,
    growthRate: 1.16,
    baseSPS: 140000,
    prestigeMulti: 1,
  },
  {
    name: "Dimensionsportal",
    basePrice: 65000000,
    growthRate: 1.17,
    baseSPS: 950000,
    prestigeMulti: 1,
  },
  {
    name: "Zeitmaschine",
    basePrice: 500000000,
    growthRate: 1.17,
    baseSPS: 6000000,
    prestigeMulti: 1,
  },
  {
    name: "Meta-Klicker",
    basePrice: 4000000000,
    growthRate: 1.18,
    baseSPS: 45000000,
    prestigeMulti: 1,
  },
  {
    name: "Quanten-Netzwerk",
    basePrice: 35000000000,
    growthRate: 1.18,
    baseSPS: 380000000,
    prestigeMulti: 1,
  },
  {
    name: "Endloser Speicher",
    basePrice: 250000000000,
    growthRate: 1.19,
    baseSPS: 2500000000,
    prestigeMulti: 1,
  },
  {
    name: "Ursprung",
    basePrice: 2000000000000,
    growthRate: 1.19,
    baseSPS: 18000000000,
    prestigeMulti: 1,
  },
  {
    name: "Kosmische Einheit",
    basePrice: 15000000000000,
    growthRate: 1.2,
    baseSPS: 120000000000,
    prestigeMulti: 1,
  },
  {
    name: "Absoluter Schöpfer",
    basePrice: 100000000000000,
    growthRate: 1.2,
    baseSPS: 850000000000,
    prestigeMulti: 1,
  },
];

export const uniqueBuildingsData: UniqueBuilding[] = [
  {
    id: "diamond_mine",
    name: "Diamanten-Mine",
    basePrice: 100000000,
    growthRate: 1.5,
    isSpecial: true,
    maxCount: 1,
    baseDPS: 1,
    diamondMultiplier: 1,
  },
];

export const RESEARCH_LAB_INDEX = -1;
export const DIAMOND_MINE_INDEX = 15;

