// Prestige-Wirtschaft: wie viele Lifetime-Smileys welches Prestige-Level kosten.
//
// Bis KNEE_LEVEL gilt die alte Kubik-Kurve (Level n kostet n³ × BLOCK_COST).
// Darüber wächst der Bedarf nur noch mit n^LATE_EXPONENT, damit die Punkte für den
// erweiterten Skill-Baum (~23.000 Punkte) in erreichbarer Zeit zusammenkommen.
// Die Kurve ist an der Knickstelle stetig, bestehende Spielstände verlieren nichts.

const BLOCK_COST = 100000;
const KNEE_LEVEL = 500;
const LATE_EXPONENT = 2.5;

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
