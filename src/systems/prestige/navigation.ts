// src/systems/prestige/navigation.ts – Suche und Navigation im Skill-Baum
// Methoden von PrestigeSystem (siehe applyMixin).

import { prestigeUpgrades, prestigeLabels, prestigeConstellations } from "../../data";
import { constellationProgress } from "./constellations";
import type { PrestigeUpgrade } from "../../core/types";
import type { PrestigeSystem } from "./PrestigeSystem";

/** Suchbegriffe je Effekt-Typ, damit "klick" oder "offline" auch ohne Treffer im Text findet. */
const TYPE_KEYWORDS: Record<string, string> = {
  sps_mult: "sps produktion einkommen",
  global_mult: "global macht",
  click_mult: "klick klickkraft",
  crit_chance: "krit kritisch chance",
  crit_damage: "krit kritisch schaden",
  cost_reduction: "kosten rabatt preis",
  offline_boost: "offline",
  prestige_efficiency: "prestige effizienz punkte",
  building_synergy: "gebäude synergie",
  mine_boost: "mine minen diamant",
  unlock_pets: "pets haustiere freischaltung",
  unlock_mine: "mine diamant freischaltung",
  unlock_guilds: "gilde freischaltung",
};

/** Sprungziele außerhalb der Sternbilder: Mitte und die vier Pfade. */
const BASE_TARGETS = [
  { text: "Mitte", x: 0, y: 0 },
  { text: "Norden (Klicker)", x: 0, y: -400 },
  { text: "Osten (Industrie)", x: 400, y: 0 },
  { text: "Süden (Synergie)", x: 0, y: 400 },
  { text: "Westen (Zeit)", x: -400, y: 0 },
];

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export class PrestigeNavigationMixin {
  /** Sucht Knoten (Name, Beschreibung, Effekt-Stichwörter, Sternbild) und gibt ihre IDs zurück. */
  findTreeMatches(this: PrestigeSystem, query: string): number[] {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    if (terms.length === 0) return [];
    return prestigeUpgrades
      .filter((u) => {
        const haystack = normalize(
          `${u.name} ${u.description} ${TYPE_KEYWORDS[u.type] ?? ""} ${u.category ?? ""}`,
        );
        return terms.every((t) => haystack.includes(t));
      })
      .map((u) => u.id);
  }

  /** Setzt die Hervorhebung auf die aktuellen Treffer (nach jedem Neuaufbau des Baums nötig). */
  applyTreeSearchHighlight(this: PrestigeSystem): void {
    const world = this.game.getById("prestige-tree-world");
    if (!world) return;
    const hasQuery = this.treeMatches.length > 0 || this.treeSearchQuery.trim() !== "";
    const matchSet = new Set(this.treeMatches);
    const current = this.treeMatches[this.treeMatchIndex];
    world.querySelectorAll<HTMLElement>(".skill-node").forEach((node) => {
      const id = Number(node.dataset.id);
      node.classList.toggle("search-match", matchSet.has(id));
      node.classList.toggle("search-current", id === current);
      node.classList.toggle("search-dim", hasQuery && !matchSet.has(id));
    });
  }

  /** Verschiebt die Ansicht so, dass der Weltpunkt (x, y) in der Mitte des Fensters liegt. */
  centerTreeOn(this: PrestigeSystem, x: number, y: number, zoom?: number): void {
    const container = this.game.getById("prestige-tree-container");
    const world = this.game.getById("prestige-tree-world");
    if (!container || !world) return;
    if (zoom !== undefined) this.treeZoom = zoom;
    this.treeX = container.clientWidth / 2 - x * this.treeZoom;
    this.treeY = container.clientHeight / 2 - y * this.treeZoom;
    world.style.transition = "transform 0.35s ease";
    world.style.transform = `translate(${this.treeX}px, ${this.treeY}px) scale(${this.treeZoom})`;
    window.setTimeout(() => {
      world.style.transition = "";
    }, 400);
  }

  runTreeSearch(this: PrestigeSystem, query: string): void {
    this.treeSearchQuery = query;
    this.treeMatches = this.findTreeMatches(query);
    this.treeMatchIndex = 0;
    this.applyTreeSearchHighlight();
    this.updateTreeSearchCount();
    this.focusTreeMatch();
  }

  /** Springt zum nächsten (+1) bzw. vorherigen (-1) Treffer. */
  stepTreeSearch(this: PrestigeSystem, direction: number): void {
    if (this.treeMatches.length === 0) return;
    const n = this.treeMatches.length;
    this.treeMatchIndex = (this.treeMatchIndex + direction + n) % n;
    this.applyTreeSearchHighlight();
    this.updateTreeSearchCount();
    this.focusTreeMatch();
  }

  focusTreeMatch(this: PrestigeSystem): void {
    const id = this.treeMatches[this.treeMatchIndex];
    const upgrade = prestigeUpgrades.find((u) => u.id === id);
    if (upgrade) this.centerTreeOn(upgrade.x, upgrade.y);
  }

  updateTreeSearchCount(this: PrestigeSystem): void {
    const el = this.game.getById("prestige-tree-search-count");
    if (!el) return;
    if (this.treeSearchQuery.trim() === "") el.textContent = "";
    else if (this.treeMatches.length === 0) el.textContent = "Keine Treffer";
    else el.textContent = `${this.treeMatchIndex + 1} / ${this.treeMatches.length}`;
  }

  /** Springt zum kaufbaren Knoten, der der Bildmitte am nächsten liegt. */
  jumpToNextAvailable(this: PrestigeSystem): void {
    const available = prestigeUpgrades.filter(
      (u) => !this.gameState.prestigeUpgradeStatus[u.id] && this.canBuyPrestigeUpgrade(u),
    );
    const container = this.game.getById("prestige-tree-container");
    if (available.length === 0 || !container) {
      this.game.showNotification("Gerade ist kein Knoten kaufbar.", "info");
      return;
    }
    const cx = (container.clientWidth / 2 - this.treeX) / this.treeZoom;
    const cy = (container.clientHeight / 2 - this.treeY) / this.treeZoom;
    const near = (u: PrestigeUpgrade) => Math.hypot(u.x - cx, u.y - cy);
    // Mehrfaches Klicken wandert weiter: den nächsten Knoten wählen, der nicht schon in der Mitte liegt
    const sorted = [...available].sort((a, b) => near(a) - near(b));
    const target = near(sorted[0]) < 5 && sorted.length > 1 ? sorted[1] : sorted[0];
    this.centerTreeOn(target.x, target.y);
  }

  /** Verdrahtet Suchfeld und Knöpfe und baut die Sprungziele. Einmal beim Start. */
  setupTreeNavigation(this: PrestigeSystem): void {
    const input = this.game.getById("prestige-tree-search") as HTMLInputElement | null;
    if (!input) return;

    input.addEventListener("input", () => this.runTreeSearch(input.value));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.stepTreeSearch(e.shiftKey ? -1 : 1);
      if (e.key === "Escape") {
        input.value = "";
        this.runTreeSearch("");
      }
      e.stopPropagation();
    });
    this.game.getById("prestige-tree-search-next")?.addEventListener("click", () => this.stepTreeSearch(1));
    this.game.getById("prestige-tree-search-prev")?.addEventListener("click", () => this.stepTreeSearch(-1));
    this.game.getById("prestige-tree-jump-available")?.addEventListener("click", () => this.jumpToNextAvailable());
    const chainButton = this.game.getById("prestige-tree-chain-mode");
    chainButton?.addEventListener("click", () => {
      this.treeChainMode = !this.treeChainMode;
      chainButton.classList.toggle("active", this.treeChainMode);
    });

    const chips = this.game.getById("prestige-tree-jumps");
    if (!chips) return;
    for (const target of [...BASE_TARGETS, ...prestigeLabels]) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tree-jump-chip";
      chip.textContent = target.text;
      if ("category" in target) chip.dataset.category = String(target.category);
      chip.addEventListener("click", () => this.centerTreeOn(target.x, target.y));
      chips.appendChild(chip);
    }
    this.updateConstellationChips();
  }

  /** Zeigt je Sternbild den Fortschritt und den Bonus bei Vollendung an. */
  updateConstellationChips(this: PrestigeSystem): void {
    const chips = this.game.getById("prestige-tree-jumps");
    if (!chips) return;
    const progress = constellationProgress(this.gameState.prestigeUpgradeStatus);
    for (const c of prestigeConstellations) {
      const chip = chips.querySelector<HTMLElement>(`[data-category="${c.category}"]`);
      const p = progress.get(c.category);
      if (!chip || !p) continue;
      const done = p.have === p.total;
      chip.textContent = `${c.label} ${done ? "✓" : `${p.have}/${p.total}`}`;
      chip.title = `Bonus bei Vollendung: ${c.bonus.name} (${c.description})`;
      chip.classList.toggle("done", done);
    }
  }
}
