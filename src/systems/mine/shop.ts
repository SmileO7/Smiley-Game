// src/systems/mine/shop.ts – Diamant-Shop
// Methoden von DiamondMine (siehe applyMixin).

import { formatNumber } from "../../core/format";
import { diamondShopUpgrades } from "../../data";
import type { DiamondMine } from "./DiamondMine";

export class MineShopMixin {
  renderDiamondShopContent(this: DiamondMine, targetContainer: HTMLElement | null): void {
    const container = targetContainer;
    if (!container) return;
    const diamondDisplay = this.game.getById("shop-diamanten-anzeige");
    if (diamondDisplay)
      diamondDisplay.innerText = formatNumber(
        this.game.gameState.diamanten,
      );

    container.innerHTML = `<div class="info-grid" id="diamond-shop-grid-inner"></div>`;
    const innerGrid = this.game.getById("diamond-shop-grid-inner");
    if (!innerGrid) return;

    diamondShopUpgrades.forEach((upgrade) => {
      const count = this.game.gameState.diamondShopPurchases[upgrade.id] || 0;
      const isMaxed = upgrade.maxPurchases && count >= upgrade.maxPurchases;
      const canAfford = this.game.gameState.diamanten >= upgrade.cost;

      const div = document.createElement("div");
      div.className = `info-upgrade-item ${isMaxed ? "purchased" : canAfford ? "available" : "locked"}`;

      // --- Einheits-Design für die Buttons ---
      const buttonStyle = isMaxed
        ? "background:#444; color:#888; border:none; cursor:default;"
        : canAfford
          ? "background:#009ffd; color:#fff; border:none; cursor:pointer; box-shadow: 0 4px 0 #007bbd;"
          : "background:#333; color:#777; border:none; cursor:not-allowed;";

      div.innerHTML = `
                <div style="font-size:2em; margin-bottom:5px;">💎</div>
                <h4 style="margin:5px 0; color:#fff;">${upgrade.name}</h4>
                <p style="font-size:0.8em; min-height:40px; color:#ccc;">${upgrade.description}</p>
                <div style="font-size:0.75em; color:#009ffd; margin-bottom:10px;">Status: ${isMaxed ? "Permanent aktiv" : "Verfügbar"}</div>
                
                <button class="btn-buy-diamond" data-id="${upgrade.id}" ${isMaxed || !canAfford ? "disabled" : ""} 
                        style="width:100%; padding:10px; border-radius:6px; font-weight:bold; text-transform:uppercase; font-size:0.85em; transition:all 0.1s; ${buttonStyle}">
                    ${isMaxed ? "BEREITS GEKAUFT" : `Kaufen (${this.game.formatNumber(upgrade.cost)} 💎)`}
                </button>
            `;

      const btn = div.querySelector("button");
      if (btn && !isMaxed && canAfford) {
        // Klick-Effekt (nach unten drücken)
        btn.onmousedown = () => {
          btn.style.transform = "translateY(2px)";
          btn.style.boxShadow = "none";
        };
        btn.onmouseup = () => {
          btn.style.transform = "translateY(0)";
          btn.style.boxShadow = "0 4px 0 #007bbd";
        };

        btn.onclick = () => {
          this.buyDiamondShopUpgrade(upgrade.id);
          this.refreshMineTab(); // Shop neu aufbauen (Kauf-Status, Preise)
        };
      }
      innerGrid.appendChild(div);
    });
  }

  buyDiamondShopUpgrade(this: DiamondMine, id: number): void {
    const upgrade = diamondShopUpgrades.find((u) => u.id === id);
    if (!upgrade) return;
    const currentCount = this.game.gameState.diamondShopPurchases[id] || 0;
    if (upgrade.maxPurchases && currentCount >= upgrade.maxPurchases) return;

    if (this.game.gameState.diamanten < upgrade.cost) {
      this.game.showNotification("💎 Nicht genug Diamanten!", "error");
      return;
    }

    this.game.gameState.diamanten -= upgrade.cost;
    this.game.gameState.diamondShopPurchases[id] = currentCount + 1;
    if (upgrade.type === "auto_diamond_mine") {
      this.game.gameState.autoDiamondMineUnlocked = true;
    }
    this.game.applyAllBoni();
    this.game.updateUI();
    this.renderDiamondMineContent();
    this.game.saveSystem.save();
  }
}
