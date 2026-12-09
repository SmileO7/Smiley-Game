// src/systems/mine/research.ts – Labor (Forschung)
// Methoden von DiamondMine (siehe applyMixin).

import type { DiamondMine } from "./DiamondMine";
import type { GameState } from "../../core/types";

export class MineResearchMixin {
  renderMineResearch(this: DiamondMine, container: HTMLElement): void {
    // --- 1. Header & Grid ---
    let html = `
            <h3 style="text-align:center; margin-bottom:10px;">Forschungs-Labor</h3>
            <p style="text-align:center; font-size:0.9em; color:#aaa; margin-bottom:20px;">
                Untersuche Fossilien, um deine Ausrüstung zu verbessern.
            </p>
            <div class="info-grid" id="research-grid" style="margin-bottom:30px;"></div>
        `;

    // --- 2. Drop-Chancen Berechnung (Dynamisch) ---
    const state = this.game.gameState;
    const depth = state.mineDepth || 1;
    const isEmerald = depth >= 5;
    const chances = this.getNormalTileChances(depth);
    const pct = (type: string) => Math.round((chances[type] ?? 0) * 100);
    const chanceArt = this.getMissingArtifacts().length > 0 ? pct("artifact") : 0;
    const chanceFossil = pct("fossil");
    const chanceTools = pct("tool_tnt") + pct("tool_drill");
    const chanceEmerald = pct("emerald");
    const chanceTreasure = pct("treasure");
    const chanceDiamond = pct("diamond");
    const chanceGold = pct("gold");
    const chanceStone = Math.max(
      0,
      100 -
        chanceArt -
        chanceFossil -
        chanceTools -
        chanceEmerald -
        chanceTreasure -
        chanceDiamond -
        chanceGold,
    );

    // --- 3. Drop-Chancen Tabelle (HTML) ---
    html += `
            <div style="background:rgba(255,255,255,0.05); border-radius:10px; padding:15px; border:1px solid #444;">
                <h4 style="margin-top:0; border-bottom:1px solid #555; padding-bottom:10px; margin-bottom:10px;">
                    Analyse: Ebene ${depth}
                </h4>
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; font-size:0.9em;">
                    <div style="color:#FFD700">🏺 Artefakte: <strong>${chanceArt}%</strong></div>
                    <div style="color:#e0e0e0">🦖 Fossilien: <strong>${chanceFossil}%</strong></div>
                    <div style="color:#ff5252">🧨 Werkzeuge: <strong>${chanceTools}%</strong></div>
                    <div style="color:#00ff88">💚 Smaragde: <strong>${chanceEmerald}%</strong> ${!isEmerald ? "<small>(ab Ebene 5)</small>" : ""}</div>
                    <div style="color:#009ffd">🎁 Schätze: <strong>${chanceTreasure}%</strong></div>
                    <div style="color:#009ffd">💎 Diamanten: <strong>${chanceDiamond}%</strong></div>
                    <div style="color:#ffeb3b">💰 Goldadern: <strong>${chanceGold}%</strong></div>
                    <div style="color:#888">🪨 Gestein: <strong>${chanceStone}%</strong></div>
                </div>
            </div>
        `;

    container.innerHTML = html;

    // --- 4. Upgrades Rendern (Logik wie vorher) ---
    const grid = document.getElementById("research-grid")!;
    const upgrades: {
      id: keyof GameState["mineResearch"];
      name: string;
      desc: string;
      icon: string;
      max: number;
      baseCost: number;
    }[] = [
      {
        id: "durable_picks",
        name: "Titan-Spitzen", // Klingt stärker als "Haltbare Spitzen"
        desc: "Verstärkte Legierung. 10% Chance, dass die Hacke nicht zerbricht.",
        icon: "⛏️",
        max: 5,
        baseCost: 5,
      },
      {
        id: "fossil_scanner",
        name: "Röntgen-Brille", // Cooler als "Scanner"
        desc: "Lässt dich durch Steine sehen. Erhöht Fossilien-Chance massiv.",
        icon: "🥽",
        max: 5,
        baseCost: 10,
      },
      {
        id: "explosive_yield",
        name: "Big Bada Boom", // Referenz :)
        desc: "Gesprengte Felder werfen mehr Beute ab (+15% pro Stufe).",
        icon: "🧨",
        max: 3,
        baseCost: 20,
      },
    ];

    upgrades.forEach((u) => {
      const currentLvl = this.game.gameState.mineResearch[u.id] || 0;
      // Artefakte vom Typ "mine_cost" senken die Forschungskosten
      const costRed = Math.min(0.9, this.game.gameState.artifactMineCostRed ?? 0);
      const cost = Math.max(
        1,
        Math.floor(u.baseCost * Math.pow(1.5, currentLvl) * (1 - costRed)),
      );

      // WICHTIG: Hier die harte Prüfung auf das Max-Level aus dem Objekt
      const isMaxed = currentLvl >= u.max;
      const canAfford = this.game.gameState.fossilien >= cost;

      // Effekt-Beschreibung dynamisch
      let effectInfo = "";
      if (u.id === "durable_picks") effectInfo = `Aktuell: ${currentLvl * 10}%`;
      if (u.id === "fossil_scanner")
        effectInfo = `Aktuell: +${currentLvl * 2}% Chance`;
      if (u.id === "explosive_yield") effectInfo = `Aktuell: +${currentLvl * 15}% Beute durch TNT`;

      const div = document.createElement("div");
      div.className = `info-upgrade-item ${isMaxed ? "purchased" : canAfford ? "available" : "locked"}`;
      div.innerHTML = `
        <div style="font-size:2em; margin-bottom:5px;">${u.icon}</div>
        <h4>${u.name} (Lv. ${currentLvl}/${u.max})</h4>
        <p style="font-size:0.8em; min-height:30px;">${u.desc}</p>
        <div style="font-size:0.75em; color:#009ffd; margin-bottom:5px;">${effectInfo}</div>
        <button class="btn-buy-research" ${isMaxed || !canAfford ? "disabled" : ""}
                style="width:100%; margin-top:5px; background:${canAfford ? "var(--color-primary)" : "#444"}">
          ${isMaxed ? "MAX" : `Forschen (${cost} 🦖)`}
        </button>
      `;

      const btn = div.querySelector("button");
      if (btn) {
        // Button nur klickbar machen, wenn nicht maxed UND genug Fossilien
        if (!isMaxed && canAfford) {
          btn.onclick = () => {
            // Doppelte Sicherheitsprüfung im Klick-Event
            const freshLvl = this.game.gameState.mineResearch[u.id] || 0;
            if (freshLvl < u.max && this.game.gameState.fossilien >= cost) {
              this.game.gameState.fossilien -= cost;
              this.game.gameState.mineResearch[u.id] = freshLvl + 1;

              this.game.playBuySound();
              this.game.showNotification("Forschung verbessert! 🧪", "success");
              this.refreshMineTab();
              this.game.speichereSpiel();
            }
          };
        } else {
          btn.disabled = true; // Button wirklich im DOM deaktivieren
        }
      }
      grid.appendChild(div);
    });
  }
}
