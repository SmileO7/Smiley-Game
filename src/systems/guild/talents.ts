// js/systems/guild/talents.ts
//
// Reine Talent-Berechnung (ohne GuildSystem), damit auch die Mine sie nutzen kann.

import { MERCENARY_TALENTS } from "../../data";
import type {
  Mercenary,
  MercenaryTalents,
  MercenaryTalentType,
} from "../../core/types";

/** Faktor aus den gewählten Talenten eines Söldners (1 = kein Bonus). */
export function getTalentBonus(
  merc: Mercenary,
  type: MercenaryTalentType,
): number {
  if (!merc.talents || !merc.talents.choices) return 1.0;

  let totalMult = 1.0;
  Object.entries(merc.talents.choices).forEach(([lvlKey, talentId]) => {
    const levelOptions =
      MERCENARY_TALENTS[merc.type][lvlKey as keyof MercenaryTalents];
    const choice = levelOptions?.find((t) => t.id === talentId);
    if (choice && choice.type === type) {
      // Zeit und Risiko multiplizieren, alles andere addiert den Bonusanteil
      if (type === "time" || type === "risk") totalMult *= choice.value;
      else totalMult += choice.value - 1;
    }
  });
  return totalMult;
}

/** Bester Talent-Faktor aller angeheuerten Söldner (für Gilden-weite Effekte wie die Mine). */
export function getBestGuildTalentBonus(
  mercenaries: Mercenary[] | undefined,
  type: MercenaryTalentType,
): number {
  let best = 1.0;
  for (const merc of mercenaries ?? []) {
    best = Math.max(best, getTalentBonus(merc, type));
  }
  return best;
}
