// src/systems/prestige/constellations.ts – Sternbild-Boni des Skill-Baums
//
// Ein Sternbild ist vollständig, wenn alle seine Knoten gekauft sind; dann wirkt sein
// Zusatzeffekt (Daten: prestigeConstellations in data/prestigeUpgrades.ts).

import { prestigeConstellations } from "../../data";

/** Kategorien aller vollständig gekauften Sternbilder. */
export function completedConstellations(status: boolean[]): Set<string> {
  const done = new Set<string>();
  for (const c of prestigeConstellations) {
    if (c.nodeIds.every((id) => status[id])) done.add(c.category);
  }
  return done;
}

/** Gekaufte Knoten je Sternbild (für Fortschrittsanzeigen). */
export function constellationProgress(status: boolean[]): Map<string, { have: number; total: number }> {
  return new Map(
    prestigeConstellations.map((c) => [
      c.category,
      { have: c.nodeIds.filter((id) => status[id]).length, total: c.nodeIds.length },
    ]),
  );
}

/** Meldet Sternbilder, die seit `before` vollständig geworden sind. */
export function announceNewConstellations(
  showNotification: (text: string, type: string) => void,
  before: Set<string>,
  after: Set<string>,
): void {
  for (const c of prestigeConstellations) {
    if (after.has(c.category) && !before.has(c.category)) {
      showNotification(`🌟 Sternbild vollendet: ${c.label} – ${c.bonus.name} (${c.description})`, "success");
    }
  }
}
