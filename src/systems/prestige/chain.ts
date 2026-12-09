// src/systems/prestige/chain.ts – Ketten-Kauf im Skill-Baum
// Methoden von PrestigeSystem (siehe applyMixin).
//
// Statt jeden Zwischenknoten einzeln anzuklicken, kauft ein Klick (mit Shift oder im
// Ketten-Modus) alles bis zum Ziel:
//   - Ziel mit fehlenden Vorgängern: der ganze Weg dorthin.
//   - Kaufbarer kleiner Knoten: weiter bis zum nächsten großen Knoten (Notable/Keystone).
//   - Kaufbarer großer Knoten: nur er selbst.

import { formatNumber } from "../../core/format";
import { prestigeUpgrades } from "../../data";
import type { PrestigeUpgrade } from "../../core/types";
import { announceNewConstellations, completedConstellations } from "./constellations";
import type { PrestigeSystem } from "./PrestigeSystem";

const URKNALL_ID = 14;

/** Größe wie im Baum: Sternbild-Knoten tragen `tier`, der Grundbaum richtet sich nach den Kosten. */
export function nodeTier(u: PrestigeUpgrade): "small" | "notable" | "keystone" {
  return u.tier ?? (u.cost >= 25 ? "keystone" : u.cost >= 5 ? "notable" : "small");
}

export class PrestigeChainMixin {
  /** Knoten in Kaufreihenfolge (Vorgänger zuerst). Leer, wenn das Ziel schon gekauft ist. */
  planPrestigeChain(this: PrestigeSystem, target: PrestigeUpgrade): PrestigeUpgrade[] {
    const bought = this.gameState.prestigeUpgradeStatus;
    if (bought[target.id]) return [];
    const byId = new Map(prestigeUpgrades.map((u) => [u.id, u]));

    // 1. fehlende Vorgänger (Tiefensuche, Vorgänger vor dem Knoten)
    const order: PrestigeUpgrade[] = [];
    const seen = new Set<number>();
    const visit = (u: PrestigeUpgrade) => {
      if (seen.has(u.id) || bought[u.id]) return;
      seen.add(u.id);
      for (const r of u.requirements) {
        const parent = byId.get(r);
        if (parent) visit(parent);
      }
      order.push(u);
    };
    visit(target);
    if (order.length > 1) return order;

    // 2. Ziel ist direkt kaufbar: kleiner Knoten -> weiter bis zum nächsten großen
    if (nodeTier(target) !== "small") return order;
    const children = new Map<number, PrestigeUpgrade[]>();
    for (const u of prestigeUpgrades) {
      for (const r of u.requirements) children.set(r, [...(children.get(r) ?? []), u]);
    }
    const queue: PrestigeUpgrade[][] = [[target]];
    const visited = new Set<number>([target.id]);
    while (queue.length) {
      const path = queue.shift()!;
      const last = path[path.length - 1];
      if (path.length > 1 && nodeTier(last) !== "small") return path;
      for (const child of children.get(last.id) ?? []) {
        if (visited.has(child.id) || bought[child.id]) continue;
        // weitere Voraussetzungen müssen schon erfüllt sein
        if (!child.requirements.every((r) => r === last.id || bought[r])) continue;
        visited.add(child.id);
        queue.push([...path, child]);
      }
    }
    return order;
  }

  /** Kauft die Kette, soweit die Punkte reichen. Gibt die Anzahl gekaufter Knoten zurück. */
  buyPrestigeChain(this: PrestigeSystem, target: PrestigeUpgrade): number {
    const plan = this.planPrestigeChain(target);
    if (plan.length === 0) return 0;

    const doneBefore = completedConstellations(this.gameState.prestigeUpgradeStatus);
    const bought: PrestigeUpgrade[] = [];
    let points = this.gameState.prestige_punkte_verfügbar || 0;
    for (const node of plan) {
      if (points < node.cost) break;
      points -= node.cost;
      this.gameState.prestigeUpgradeStatus[node.id] = true;
      bought.push(node);
    }

    if (bought.length === 0) {
      this.game.showNotification(
        `🔒 Du brauchst mehr Prestige-Punkte (${formatNumber(plan[0].cost)} für den ersten Knoten)`,
        "error",
      );
      return 0;
    }

    this.gameState.prestige_punkte_verfügbar = points;
    this.game.applyAllBoni();
    if (bought.some((n) => n.id === URKNALL_ID)) this.game.triggerBigBang();

    const text =
      bought.length === plan.length
        ? `✅ ${bought.length} Knoten gekauft: ${bought[bought.length - 1].name}`
        : `✅ ${bought.length} von ${plan.length} Knoten gekauft (Punkte reichen nicht weiter)`;
    this.game.showNotification(text, "success");
    announceNewConstellations(
      (t, type) => this.game.showNotification(t, type),
      doneBefore,
      completedConstellations(this.gameState.prestigeUpgradeStatus),
    );
    this.game.playBuySound();
    this.saveSystem.save();
    this.game.updatePrestigeUI();
    this.game.updateUI();
    this.game.renderPrestigeTree();
    return bought.length;
  }
}
