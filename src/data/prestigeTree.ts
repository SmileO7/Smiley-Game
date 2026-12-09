// Erweiterung des Prestige-Baums: acht "Sternbilder" jenseits der alten Kappen.
//
// Jedes Sternbild hängt an einer Kappe des Grundbaums (Anker) und wächst nach
// außen. Die Knoten werden hier aus einer kleinen Tabelle berechnet, damit sich
// Balance (Werte, Kosten) an einer Stelle ändern lässt.
//
//   Gestalt eines Sternbilds (50 Knoten):
//
//        Ast ┐         Ast ┐          Spitze = Notable
//   Anker ─ S1 ─ S2 ─ S3 ─ S4 ─ ... ─ S13 ─ K (Abschluss, verlangt S13 und beide letzten Ast-Spitzen)
//        Ast ┘         Ast ┘
//
//   - Rückgrat S1..S13 (nach außen), jeder zweite Schritt (S2, S4, ... S12) hat
//     links und rechts einen Ast mit drei Knoten; die Spitze ist ein Notable.
//   - S3, S7, S11 sind Notables, S13 und K Keystones.

import type { PrestigeUpgrade, PrestigeUpgradeType } from "../core/types";

type Tier = "small" | "notable" | "keystone";

/** Grundwert je Effekt und Stufe (wird mit der Tiefe leicht gesteigert). */
const BASE_VALUE: Partial<Record<PrestigeUpgradeType, Record<Tier, number>>> = {
  sps_mult: { small: 0.008, notable: 0.03, keystone: 0.16 },
  global_mult: { small: 0.006, notable: 0.024, keystone: 0.12 },
  click_mult: { small: 0.025, notable: 0.1, keystone: 0.5 },
  crit_chance: { small: 0.004, notable: 0.012, keystone: 0.03 },
  crit_damage: { small: 0.05, notable: 0.2, keystone: 0.6 },
  prestige_efficiency: { small: 0.015, notable: 0.06, keystone: 0.3 },
  offline_boost: { small: 0.05, notable: 0.2, keystone: 0.6 },
  building_synergy: { small: 0.0004, notable: 0.0015, keystone: 0.005 },
  mine_boost: { small: 0.05, notable: 0.2, keystone: 0.6 },
};

/** Kostenfaktor je Stufe; Grundkosten wachsen mit der Tiefe (8 + 3 pro Schritt). */
const COST_FACTOR: Record<Tier, number> = { small: 1, notable: 2.5, keystone: 6 };

const DEPTH_GROWTH = 0.05;
const STEP = 80;
const SPINE_LENGTH = 13;
const BRANCH_AT = [2, 4, 6, 8, 10, 12];
const BRANCH_LENGTH = 3;

interface Constellation {
  /** ID der Kappe im Grundbaum, an der das Sternbild hängt */
  anchor: number;
  /** Richtung nach außen in Grad (wie Math.atan2(y, x)) */
  angle: number;
  category: string;
  label: string;
  /** Wirkung auf dem Rückgrat, auf dem linken und auf dem rechten Ast, am Abschluss */
  spine: PrestigeUpgradeType;
  left: PrestigeUpgradeType;
  right: PrestigeUpgradeType;
  finale: PrestigeUpgradeType;
  /** Namen: kleines Rückgrat, linker Ast, rechter Ast */
  names: [string, string, string];
  /** 3 Spine-Notables, 12 Ast-Spitzen (links und rechts abwechselnd von innen), 2 Keystones */
  notables: string[];
}

const CONSTELLATIONS: Constellation[] = [
  {
    anchor: 24, angle: -90, category: "storm", label: "HIMMELSSTÜRMER",
    spine: "click_mult", left: "crit_chance", right: "crit_damage", finale: "click_mult",
    names: ["Donnerhand", "Adlerauge", "Zerschmetterer"],
    notables: [
      "Orkanfaust", "Sturmfront", "Himmelsbrecher",
      "Scharfschütze", "Totentanz", "Falkenblick", "Henkersbeil", "Luchsinstinkt", "Vorschlaghammer",
      "Blattschuss", "Wuchtbrecher", "Adlerschwinge", "Knochenbrecher", "Raubvogel", "Erdbeben",
      "Gewitterfaust", "Weltenbrecher",
    ],
  },
  {
    anchor: 98, angle: -45, category: "forge", label: "FLIESSBAND-IMPERIUM",
    spine: "sps_mult", left: "offline_boost", right: "global_mult", finale: "sps_mult",
    names: ["Förderband", "Nachtschicht", "Großfabrik"],
    notables: [
      "Dampfkessel", "Automatenhalle", "Turbinensaal",
      "Schichtleiter", "Dauerbetrieb", "Werksleiter", "Lagerhalle", "Fließfertigung", "Konzernzentrale",
      "Nachtwächter", "Rohstoffmine", "Schlot", "Kontrollraum", "Stahlwerk", "Lieferkette",
      "Roboterheer", "Singularitäts-Fabrik",
    ],
  },
  {
    anchor: 48, angle: 0, category: "gold", label: "GOLDENE ÄRA",
    spine: "sps_mult", left: "prestige_efficiency", right: "sps_mult", finale: "sps_mult",
    names: ["Goldstrom", "Weisheit des Alters", "Handelsroute"],
    notables: [
      "Börsenfieber", "Schatzkammer", "Königsmünze",
      "Erbe der Ahnen", "Kaufmannsgeist", "Alte Chroniken", "Handelsflotte", "Weiser Rat", "Gilde der Händler",
      "Goldader", "Kronjuwelen", "Orakel", "Zollhaus", "Weltbibliothek", "Karawane",
      "Midas-Berührung", "Ewiger Reichtum",
    ],
  },
  {
    anchor: 99, angle: 45, category: "harmony", label: "HARMONIE DER SPHÄREN",
    spine: "building_synergy", left: "global_mult", right: "sps_mult", finale: "building_synergy",
    names: ["Resonanz", "Sphärenklang", "Gleichklang"],
    notables: [
      "Kammerton", "Kristallchor", "Weltenorgel",
      "Obertöne", "Gemeinschaftswerk", "Sternenlied", "Stimmgabel", "Echo der Städte", "Akkord der Ewigkeit",
      "Klangschale", "Paarlauf", "Mondgesang", "Dirigent", "Sinfonie", "Kanon",
      "Harmonische Welle", "Urklang",
    ],
  },
  {
    anchor: 72, angle: 90, category: "world", label: "WELTENBAU",
    spine: "global_mult", left: "building_synergy", right: "click_mult", finale: "global_mult",
    names: ["Grundstein", "Stadtplanung", "Handwerk"],
    notables: [
      "Kathedrale", "Hängende Gärten", "Weltenschmiede",
      "Bauhütte", "Viadukt", "Zunftmeister", "Aquädukt", "Hochhaus", "Pyramidenbau",
      "Fundament", "Ringmauer", "Steinmetz", "Marktplatz", "Leuchtturm", "Werkbank",
      "Himmelsstadt", "Weltenesche",
    ],
  },
  {
    anchor: 100, angle: 135, category: "depth", label: "TIEFENRAUSCH",
    spine: "mine_boost", left: "global_mult", right: "offline_boost", finale: "mine_boost",
    names: ["Erzader", "Tiefenschacht", "Dunkelstollen"],
    notables: [
      "Kristallhöhle", "Magmakammer", "Herz des Berges",
      "Grubenlampe", "Sprengmeister", "Edelsteinader", "Fördergerüst", "Bohrturm", "Schatzhöhle",
      "Stollenwächter", "Salzstock", "Glühwürmchen", "Tiefbauer", "Fossilienbett", "Quarzdom",
      "Erdkern", "Diamantenthron",
    ],
  },
  {
    anchor: 96, angle: 180, category: "time", label: "EWIGE ZEIT",
    spine: "prestige_efficiency", left: "offline_boost", right: "sps_mult", finale: "prestige_efficiency",
    names: ["Sandkorn", "Traumreise", "Uhrwerk"],
    notables: [
      "Stundenglas", "Zeitkristall", "Ewigkeitsuhr",
      "Schlafwandler", "Winterschlaf", "Pendel", "Sonnenwende", "Dämmerung", "Mitternachtsglocke",
      "Tagträumer", "Ruhephase", "Zahnrad der Zeit", "Gezeiten", "Morgenrot", "Chronist",
      "Zeitlose Weisheit", "Ewiger Kreislauf",
    ],
  },
  {
    anchor: 97, angle: -135, category: "rift", label: "ZEITRISS",
    spine: "global_mult", left: "crit_damage", right: "click_mult", finale: "global_mult",
    names: ["Riss", "Zerreißprobe", "Nachbeben"],
    notables: [
      "Quantensprung", "Dimensionstor", "Leerensturm",
      "Schattenschlag", "Rissläufer", "Echo der Leere", "Splitterregen", "Zeitenbruch", "Paradoxon",
      "Nullpunkt", "Phasenwandler", "Void-Funke", "Ereignishorizont", "Strudel", "Bruchlinie",
      "Weltenspalt", "Urknall-Echo",
    ],
  },
];

/** Zusatzeffekt, sobald alle Knoten eines Sternbilds gekauft sind. */
interface ConstellationBonus {
  name: string;
  type: PrestigeUpgradeType;
  value: number;
}

const BONUS: Record<string, ConstellationBonus> = {
  storm: { name: "Auge des Sturms", type: "crit_damage", value: 1.0 },
  forge: { name: "Dauerbetrieb", type: "offline_boost", value: 1.0 },
  gold: { name: "Goldenes Zeitalter", type: "cost_reduction", value: 0.1 },
  harmony: { name: "Weltenklang", type: "building_synergy", value: 0.005 },
  world: { name: "Weltenwunder", type: "sps_mult", value: 0.5 },
  depth: { name: "Herz der Tiefe", type: "mine_boost", value: 1.0 },
  time: { name: "Ewige Weisheit", type: "prestige_efficiency", value: 0.5 },
  rift: { name: "Riss im Schicksal", type: "crit_chance", value: 0.05 },
};

export interface ConstellationInfo {
  category: string;
  label: string;
  nodeIds: number[];
  bonus: ConstellationBonus;
  description: string;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV"];

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function valueFor(type: PrestigeUpgradeType, tier: Tier, depth: number): number {
  const base = BASE_VALUE[type]?.[tier];
  if (base === undefined) throw new Error(`Kein Grundwert für ${type}`);
  return round(base * (1 + DEPTH_GROWTH * (depth - 1)));
}

function costFor(tier: Tier, depth: number): number {
  return Math.round((8 + 3 * depth) * COST_FACTOR[tier]);
}

const pct = (v: number) => `${+(v * 100).toFixed(2)}%`;

function describe(type: PrestigeUpgradeType, value: number): string {
  switch (type) {
    case "sps_mult": return `SPS +${pct(value)}`;
    case "global_mult": return `Globale Macht +${pct(value)}`;
    case "click_mult": return `Klickkraft +${pct(value)}`;
    case "crit_chance": return `Krit-Chance +${pct(value)}`;
    case "crit_damage": return `Krit-Schaden +${+value.toFixed(3)}x`;
    case "prestige_efficiency": return `Prestige-Effizienz +${+value.toFixed(3)}`;
    case "offline_boost": return `Offline-Ertrag +${pct(value)}`;
    case "building_synergy": return `Gebäude-Synergie +${pct(value)} pro Gebäude`;
    case "mine_boost": return `Minen-Ertrag +${pct(value)}`;
    default: return "";
  }
}

/** Baut alle Knoten der Sternbilder. `firstId` ist die erste freie ID (= Länge des Grundbaums). */
export function buildPrestigeExtension(
  base: PrestigeUpgrade[],
): {
  upgrades: PrestigeUpgrade[];
  labels: { text: string; x: number; y: number; category: string }[];
  constellations: ConstellationInfo[];
} {
  const upgrades: PrestigeUpgrade[] = [];
  const labels: { text: string; x: number; y: number; category: string }[] = [];
  const constellations: ConstellationInfo[] = [];
  let nextId = base.length;

  for (const c of CONSTELLATIONS) {
    const anchor = base.find((u) => u.id === c.anchor);
    if (!anchor) throw new Error(`Anker ${c.anchor} fehlt im Grundbaum`);

    const firstId = nextId;
    const rad = (c.angle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const at = (s: number, l: number) => ({
      x: Math.round(anchor.x + dx * s - dy * l),
      y: Math.round(anchor.y + dy * s + dx * l),
    });

    let notableIndex = 0;
    const counters = { spine: 0, left: 0, right: 0 };
    const add = (
      name: string, tier: Tier, type: PrestigeUpgradeType, depth: number,
      pos: { x: number; y: number }, requirements: number[],
    ): number => {
      const value = valueFor(type, tier, depth);
      const id = nextId++;
      upgrades.push({
        id, name, cost: costFor(tier, depth), description: describe(type, value),
        type, value, x: pos.x, y: pos.y, requirements, category: c.category, tier,
      });
      return id;
    };
    const smallName = (line: "spine" | "left" | "right") =>
      `${c.names[line === "spine" ? 0 : line === "left" ? 1 : 2]} ${ROMAN[counters[line]++]}`;

    const spineIds: number[] = [];
    const tipIds: Record<number, number[]> = {};
    for (let k = 1; k <= SPINE_LENGTH; k++) {
      const prev = k === 1 ? c.anchor : spineIds[k - 2];
      const isNotable = k === 3 || k === 7 || k === 11;
      const isKey = k === SPINE_LENGTH;
      let id: number;
      if (isKey) {
        id = add(c.notables[15], "keystone", c.spine, k, at(k * STEP, 0), [prev]);
      } else if (isNotable) {
        id = add(c.notables[notableIndex++], "notable", c.spine, k, at(k * STEP, 0), [prev]);
      } else {
        id = add(smallName("spine"), "small", c.spine, k, at(k * STEP, 0), [prev]);
      }
      spineIds.push(id);

      if (BRANCH_AT.includes(k)) {
        tipIds[k] = [];
        for (const side of [-1, 1]) {
          const type = side < 0 ? c.left : c.right;
          const line = side < 0 ? "left" : "right";
          let from = id;
          for (let j = 1; j <= BRANCH_LENGTH; j++) {
            const pos = at(k * STEP + (STEP / 2) * j, side * 69 * j);
            if (j === BRANCH_LENGTH) {
              from = add(c.notables[3 + (BRANCH_AT.indexOf(k) * 2 + (side < 0 ? 0 : 1))], "notable", type, k, pos, [from]);
              tipIds[k].push(from);
            } else {
              from = add(smallName(line), "small", type, k, pos, [from]);
            }
          }
        }
      }
    }

    // Abschluss: verlangt das Rückgratende und beide letzten Ast-Spitzen
    const last = BRANCH_AT[BRANCH_AT.length - 1];
    add(c.notables[16], "keystone", c.finale, SPINE_LENGTH + 1, at((SPINE_LENGTH + 1) * STEP, 0), [
      spineIds[SPINE_LENGTH - 1],
      ...tipIds[last],
    ]);

    const labelPos = at(6 * STEP, 0);
    labels.push({ text: c.label, x: labelPos.x, y: labelPos.y, category: c.category });
    const bonus = BONUS[c.category];
    constellations.push({
      category: c.category,
      label: c.label,
      nodeIds: upgrades.slice(firstId - base.length).map((u) => u.id),
      bonus,
      description: describe(bonus.type, bonus.value),
    });
  }

  return { upgrades, labels, constellations };
}
