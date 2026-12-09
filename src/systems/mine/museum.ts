// src/systems/mine/museum.ts – Museum
// Methoden von DiamondMine (siehe applyMixin).

import { ARTIFACT_ICONS } from "./artifactIcons";
import type { DiamondMine } from "../DiamondMine";

export class MineMuseumMixin {
  renderMuseum(this: DiamondMine, targetContainer: HTMLElement | null = null): void {
    // 1. Das Museum wird nur in der Smileypedia gezeigt (Container wird übergeben)
    const container = targetContainer;
    if (!container) return;

    // 2. Sicherheits-Check: Gibt es die Liste der gesammelten Items überhaupt?
    // Falls nicht (neues Spiel), erstellen wir sie leer, damit kein Fehler kommt.
    if (!this.game.gameState.collectedArtifacts) {
      this.game.gameState.collectedArtifacts = [];
    }

    container.innerHTML = "";

    // Grid-Styling sicherstellen (falls CSS fehlt)
    container.style.display = "grid";
    container.style.gridTemplateColumns =
      "repeat(auto-fill, minmax(180px, 1fr))";
    container.style.gap = "15px";
    container.style.padding = "10px";

    // Header Text
    const header = document.createElement("div");
    header.style.gridColumn = "1 / -1";
    header.style.textAlign = "center";
    header.style.color = "#aaa";
    header.style.marginBottom = "10px";
    header.style.background = "rgba(255,255,255,0.05)";
    header.style.padding = "10px";
    header.style.borderRadius = "8px";
    header.innerHTML =
      "<p>Sammle Artefakte in der Mine, um globale Boni freizuschalten.</p>";
    container.appendChild(header);

    // 3. Karten rendern
    const collected = this.game.gameState.collectedArtifacts;
    this.game.artifactsData.forEach((art) => {
      const isOwned = collected.includes(art.id);

      const card = document.createElement("div");
      card.className = `artifact-card ${isOwned ? "owned" : "missing"}`;

      // Inline Styles als Fallback, falls CSS noch nicht greift
      card.style.position = "relative";
      card.style.padding = "15px";
      card.style.borderRadius = "10px";
      card.style.textAlign = "center";
      card.style.border = isOwned ? "1px solid #FFD700" : "1px solid #444";
      card.style.background = isOwned
        ? "rgba(255, 215, 0, 0.05)"
        : "rgba(255, 255, 255, 0.02)";
      if (!isOwned) card.style.opacity = "0.7";

      const displayIcon = ARTIFACT_ICONS[art.id] || "🏺";

      const rarityStars: Record<string, string> = {
        common: "⭐",
        rare: "⭐⭐",
        epic: "⭐⭐⭐",
        legendary: "🌟🌟🌟",
      };

      card.innerHTML = `
                <div style="font-size: 3rem; margin-bottom: 10px; filter: ${isOwned ? "drop-shadow(0 0 5px gold)" : "grayscale(1)"};">
                    ${isOwned ? displayIcon : "❓"}
                </div>
                <div style="font-weight:bold; color:${isOwned ? "#fff" : "#777"}; margin-bottom:5px;">
                    ${isOwned ? art.name : "???"}
                </div>
                <div style="font-size: 0.8rem; color: #aaa; margin-bottom: 5px;">
                    ${rarityStars[art.rarity]}
                </div>
                <div style="font-size: 0.75rem; color: ${isOwned ? "#4CAF50" : "#555"}; min-height: 35px; display:flex; align-items:center; justify-content:center;">
                    ${isOwned ? art.desc : "Noch nicht entdeckt"}
                </div>
            `;
      container.appendChild(card);
    });
  }
}
