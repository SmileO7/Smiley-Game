// Prestige-Wirtschaft: wie viele Lifetime-Smileys welches Prestige-Level kosten.
//
// Bis KNEE_LEVEL gilt die alte Kubik-Kurve (Level n kostet n³ × BLOCK_COST).
// Darüber steigt der Bedarf mit n^LATE_EXPONENT. Die Kurve ist an der Knickstelle stetig.
//
// Kalibriert mit `npm run balance` auf rund 4 Wochen für den vollen Baum (~23.000 Punkte):
// ein perfekt spielender Dauer-Spieler braucht ca. 2 Wochen, Gelegenheitsspieler länger.
// Der Wert reagiert sehr empfindlich (4,55 → 9 Tage, 4,6 → 15 Tage, 4,65 → 40 Tage).
// Nach jeder Änderung an Gebäuden, Forschung oder Baum neu messen.

const BLOCK_COST = 100000;
const KNEE_LEVEL = 10;
const LATE_EXPONENT = 4.6;

const KNEE_SMILEYS = BLOCK_COST * KNEE_LEVEL ** 3;

/** Lifetime-Smileys, die für das gegebene Gesamtlevel nötig sind. */
export function prestigeThreshold(level: number): number {
  if (level <= KNEE_LEVEL) return level ** 3 * BLOCK_COST;
  return KNEE_SMILEYS * (level / KNEE_LEVEL) ** LATE_EXPONENT;
}

/** Gesamtlevel, das die Lifetime-Smileys erreichen (Umkehrung von prestigeThreshold). */
export function prestigeLevelFor(lifetimeSmileys: number): number {
  if (lifetimeSmileys < BLOCK_COST) return 0;
  if (lifetimeSmileys <= KNEE_SMILEYS) return Math.floor(Math.cbrt(lifetimeSmileys / BLOCK_COST));
  return Math.floor(KNEE_LEVEL * (lifetimeSmileys / KNEE_SMILEYS) ** (1 / LATE_EXPONENT));
}

// Weicher Deckel auf den Prestige-Multiplikator (Prestige-Punkte, Resets, Baum).
// Bis SOFT_CAP wirkt er voll, darüber nur noch mit Exponent SOFT_EXPONENT. Ohne
// Deckel kauft sich jeder neue Lauf in Sekunden wieder hoch: das Einkommen wächst
// dann schneller als jede Prestige-Kurve (siehe docs/NEXT_STEPS.md, Abschnitt 10).
const SOFT_CAP = 100;
const SOFT_EXPONENT = 0.15;

export function compressPrestigeMultiplier(multiplier: number): number {
  if (multiplier <= SOFT_CAP) return multiplier;
  return SOFT_CAP * (multiplier / SOFT_CAP) ** SOFT_EXPONENT;
}

export interface PrestigeForecast {
  /** Sekunden bis zum nächsten Punkt bei gleichbleibendem Einkommen (Infinity ohne Einkommen) */
  secondsToNext: number;
  /** Punkte, die in der nächsten Stunde bzw. am nächsten Tag dazukämen */
  pointsPerHour: number;
  pointsPerDay: number;
}

/**
 * Prognose für die Anzeige. `currentLevel` ist das Level, das schon erreicht (oder bereit zum
 * Abholen) ist; `sps` das Einkommen ohne Klicks.
 */
export function prestigeForecast(
  lifetimeSmileys: number,
  currentLevel: number,
  sps: number,
): PrestigeForecast {
  if (!(sps > 0)) return { secondsToNext: Infinity, pointsPerHour: 0, pointsPerDay: 0 };
  const missing = prestigeThreshold(currentLevel + 1) - lifetimeSmileys;
  const gained = (seconds: number) =>
    Math.max(0, prestigeLevelFor(lifetimeSmileys + sps * seconds) - currentLevel);
  return {
    secondsToNext: Math.max(0, missing / sps),
    pointsPerHour: gained(3600),
    pointsPerDay: gained(86400),
  };
}
