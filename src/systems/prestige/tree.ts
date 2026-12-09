// src/systems/prestige/tree.ts – Skill-Baum (Anzeige, Zoom, Tooltips)
// Methoden von PrestigeSystem (siehe applyMixin).

import { formatNumber } from "../../core/format";
import { prestigeUpgrades, prestigeLabels } from "../../data";
import type { PrestigeUpgrade, SkillKey } from "../../core/types";
import { nodeTier } from "./chain";
import type { PrestigeSystem } from "./PrestigeSystem";

export class PrestigeTreeMixin {
  renderSkillUI(this: PrestigeSystem): void {
    // Definition der Texte und Icons für jeden Skill
    const skillDetails: Record<
      SkillKey,
      { name: string; desc: string; icon: string }
    > = {
      frenzy: { name: "Klick-Wut", desc: "x5 Klick-Stärke (15s)", icon: "🔥" },
      overdrive: { name: "Overdrive", desc: "x2 Produktion (30s)", icon: "⚡" },
      critStorm: {
        name: "Krit-Sturm",
        desc: "100% Krit-Chance (10s)",
        icon: "🎯",
      },
      goldRush: { name: "Goldrausch", desc: "+15 Min. Produktion", icon: "💰" },
      diamondPulse: {
        name: "Diamant-Puls",
        desc: "Sofortige Diamanten",
        icon: "💎",
      },
      efficiency: {
        name: "Effizienz",
        desc: "-25% Gebäudekosten (45s)",
        icon: "📉",
      },
      shards: { name: "Splitter", desc: "Klicks ernten SPS (20s)", icon: "♦️" },
      hyperMinute: {
        name: "Hyper-Zeit",
        desc: "x5 Produktion (60s)",
        icon: "🚀",
      },
    };

    // Wir gehen alle Skills durch und bauen das HTML der Buttons neu auf
    (Object.keys(skillDetails) as SkillKey[]).forEach((key) => {
      const btn = document.getElementById(`btn-skill-${key}`);
      if (btn) {
        const info = skillDetails[key];

        // Wir setzen den HTML-Inhalt neu, behalten aber die IDs für Timer und Cooldown bei!
        btn.innerHTML = `
                    <div style="font-size:1.8em; margin-bottom:2px;">${info.icon}</div>
                    <div style="font-weight:bold; font-size:0.9em; margin-bottom:2px; color:#fff;">${info.name}</div>
                    <div style="font-size:0.7em; color:#aaa; margin-bottom:5px; min-height:2.4em; line-height:1.2;">${info.desc}</div>
                    
                    <div id="timer-${key}" style="font-weight:bold; color:#4CAF50; font-size:0.9em;">BEREIT</div>
                    
                    <div style="position:absolute; bottom:0; left:0; width:100%; height:4px; background:rgba(0,0,0,0.5);">
                        <div id="cooldown-${key}" style="width:0%; height:100%; background:#fff; transition: width 0.1s linear;"></div>
                    </div>
                `;

        // Tooltip für Details
        btn.title = `${info.name}: ${info.desc}\nCooldown: ${this.gameState.skills[key].cooldownTime / 1000} Sekunden`;
      }
    });
  }

  renderPrestigeTree(this: PrestigeSystem): void {
    const container = this.game.getById("prestige-tree-container");
    if (!container) return;

    let world = this.game.getById("prestige-tree-world");
    if (!world) {
      world = document.createElement("div");
      world.id = "prestige-tree-world";
      container.appendChild(world);
      this.treeX = container.clientWidth / 2;
      this.treeY = container.clientHeight / 2;
      this.treeZoom = this.treeZoom || 1.0;
    }

    world.style.transform = `translate(${this.treeX}px, ${this.treeY}px) scale(${this.treeZoom})`;
    world.innerHTML = "";
    this.hidePrestigeTooltip(); // die Knoten werden neu gebaut, ein offener Tooltip wäre veraltet

    const canvas = document.createElement("canvas");
    canvas.id = "prestige-lines";
    const CANVAS_SIZE = 4000;
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
    canvas.style.position = "absolute";
    canvas.style.left = `-${CANVAS_SIZE / 2}px`;
    canvas.style.top = `-${CANVAS_SIZE / 2}px`;
    canvas.style.pointerEvents = "none";
    world.appendChild(canvas);

    this.prestigeUpgrades.forEach((upgrade) => {
      const node = document.createElement("div");
      node.className = "skill-node";
      node.dataset.id = String(upgrade.id);

      // Größe: Sternbild-Knoten tragen ihre Stufe, der Grundbaum richtet sie nach den Kosten
      const tier = nodeTier(upgrade);
      node.classList.add(
        tier === "keystone"
          ? "node-tier-god"
          : tier === "notable"
            ? "node-tier-keystone"
            : "node-tier-travel",
      );

      const pixelX = upgrade.x;
      const pixelY = upgrade.y;

      node.style.left = pixelX + "px";
      node.style.top = pixelY + "px";
      if (upgrade.category) node.classList.add("node-" + upgrade.category);

      const upgradeIndex = this.prestigeUpgrades.findIndex(
        (u) => u.id === upgrade.id,
      );
      const isBought = this.gameState.prestigeUpgradeStatus[upgradeIndex];
      const canBuy = this.canBuyPrestigeUpgrade(upgrade);

      if (isBought) {
        node.classList.add("purchased");
        // Icon für kleine Nodes weglassen, wenn gewünscht. Hier zeigen wir es.
        node.innerHTML = this.getUpgradeIcon(upgrade.type);
      } else if (canBuy) {
        node.classList.add("available");
        node.innerText = "+"; // Ein Plus sieht eleganter aus als ein Fragezeichen
        node.onclick = (e) => {
          e.stopPropagation();
          if (e.shiftKey || this.treeChainMode) this.buyPrestigeChain(upgrade);
          else this.tryBuyPrestigeUpgrade(upgrade);
        };
      } else {
        node.classList.add("locked");
        node.innerText = "🔒";
        // Shift+Klick bzw. Ketten-Modus: den ganzen Weg bis hierher kaufen
        node.onclick = (e) => {
          e.stopPropagation();
          if (e.shiftKey || this.treeChainMode) this.buyPrestigeChain(upgrade);
        };
      }

      node.addEventListener("mouseenter", (e) => {
        this.showPrestigeTooltip(e, upgrade, isBought, !canBuy && !isBought);
      });
      node.addEventListener("mousemove", (e) => this.positionPrestigeTooltip(e));
      node.addEventListener("mouseleave", () => {
        this.hidePrestigeTooltip();
      });
      world.appendChild(node);
    });
    this.applyTreeSearchHighlight();
    this.updateConstellationChips();
    setTimeout(() => this.drawPrestigeLines(), 50);
  }

  setupSkillTreeControls(this: PrestigeSystem): void {
    const container = this.game.getById("prestige-tree-container");
    if (!container) return;
    this.setupTreeNavigation();
    this.treeX = container.clientWidth / 2;
    this.treeY = container.clientHeight / 2;
    this.treeZoom = 1.0; // Start-Zoom
    this.game.isDragging = false;
    this.game.startX = 0;
    this.game.startY = 0;

    container.addEventListener("mousedown", (e) => {
      this.game.isDragging = true;
      this.game.startX = e.clientX - this.treeX;
      this.game.startY = e.clientY - this.treeY;
      container.style.cursor = "grabbing";
    });

    window.addEventListener("mouseup", () => {
      this.game.isDragging = false;
      if (container) container.style.cursor = "grab";
    });

    window.addEventListener("mousemove", (e) => {
      if (!this.game.isDragging) return;
      e.preventDefault();
      this.treeX = e.clientX - this.game.startX;
      this.treeY = e.clientY - this.game.startY;
      const world = this.game.getById("prestige-tree-world");
      if (world) {
        world.style.transform = `translate(${this.treeX}px, ${this.treeY}px) scale(${this.treeZoom})`;
      }
    });

    // Mausrad Zoom-Logik
    container.addEventListener("wheel", (e) => {
      e.preventDefault();
      const zoomSpeed = 0.1;
      if (e.deltaY < 0) {
        this.treeZoom += zoomSpeed; // Reinzoomen
      } else {
        this.treeZoom -= zoomSpeed; // Rauszoomen
      }

      // Limitieren, damit man sich nicht im Nichts verliert
      this.treeZoom = Math.max(0.15, Math.min(this.treeZoom, 2.0));

      const world = this.game.getById("prestige-tree-world");
      if (world) {
        world.style.transform = `translate(${this.treeX}px, ${this.treeY}px) scale(${this.treeZoom})`;
      }
    });
  }

  drawPrestigeLines(this: PrestigeSystem): void {
    const canvas = this.game.getById(
      "prestige-lines",
    ) as HTMLCanvasElement | null;
    if (!canvas || typeof canvas.getContext !== "function") return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);

    // --- Hintergrund-Beschriftungen der Pfade ---
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)"; // Sehr transparentes Weiß
    ctx.font = "bold 80px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Die Texte an den entsprechenden Koordinaten platzieren
    ctx.fillText("NORDEN: Pfad des Klickers", 0, -450);
    ctx.fillText("OSTEN: Pfad der Industrie", 450, 0);
    ctx.fillText("SÜDEN: Pfad der Synergie", 0, 450);
    ctx.fillText("WESTEN: Pfad der Zeit", -450, 0);

    // Sternbilder hinter den Kappen
    ctx.font = "bold 56px Arial";
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    for (const label of prestigeLabels) ctx.fillText(label.text, label.x, label.y);

    ctx.font = "bold 120px Arial";
    ctx.fillStyle = "rgba(224, 64, 251, 0.03)"; // Sehr transparentes Lila für Götter-Ring
    ctx.fillText("A S T R A L E R   R I N G", 0, -800);
    ctx.fillText("A S T R A L E R   R I N G", 0, 800);
    // --------------------------------------------------

    ctx.lineCap = "round";

    this.prestigeUpgrades.forEach((upgrade) => {
      const reqs = upgrade.requirements || [];

      if (reqs.length > 0) {
        const targetX = upgrade.x;
        const targetY = upgrade.y;

        reqs.forEach((parentId) => {
          const parentUpgrade = this.prestigeUpgrades.find(
            (u) => u.id === parentId,
          );
          if (parentUpgrade) {
            const startX = parentUpgrade.x;
            const startY = parentUpgrade.y;
            const uIndex = this.prestigeUpgrades.findIndex(
              (u) => u.id === upgrade.id,
            );
            const pIndex = this.prestigeUpgrades.findIndex(
              (u) => u.id === parentId,
            );

            const isTargetBought =
              this.gameState.prestigeUpgradeStatus[uIndex] || false;
            const isParentBought =
              this.gameState.prestigeUpgradeStatus[pIndex] || false;

            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(targetX, targetY);

            if (isTargetBought && isParentBought) {
              ctx.strokeStyle = "#009ffd";
              ctx.lineWidth = 4;
            } else if (isParentBought) {
              ctx.strokeStyle = "#FFD700";
              ctx.lineWidth = 2;
            } else {
              ctx.strokeStyle = "#333";
              ctx.lineWidth = 1;
            }
            ctx.stroke();
          }
        });
      }
    });
    ctx.restore();
  }

  getUpgradeIcon(this: PrestigeSystem, type: string): string {
    switch (type) {
      case "click_mult":
      case "click_static":
        return "👆"; // Klick
      case "sps_mult":
      case "sps_static":
        return "⚡"; // Energie/SPS
      case "cost_reduction_buildings":
      case "cost_reduction_global":
        return "📉"; // Rabatt
      case "global_god_mode":
        return "🌟"; // Gott
      case "unlock_pets":
        return "🐾";
      case "unlock_mine":
        return "💎";
      case "unlock_guilds":
        return "🏰";
      case "crit_chance":
        return "🎯";
      case "offline_boost":
        return "💤";
      case "crit_damage":
        return "💥";
      case "mine_boost":
        return "⛏️";
      case "prestige_efficiency":
        return "🔮";
      case "building_synergy":
        return "🏗️";
      case "global_mult":
        return "🌐";
      default:
        return "⚙️"; // Standard Zahnrad
    }
  }

  showPrestigeTooltip(this: PrestigeSystem, e: MouseEvent,
    upgrade: PrestigeUpgrade,
    isBought: boolean,
    isLocked: boolean,): void {
    const tooltip = this.game.getById("prestige-tooltip-modal");
    if (!tooltip) return;

    // Im Modal wirkt `position: fixed` relativ zum (transformierten) Fenster und
    // wird dort abgeschnitten. Direkt an <body> hängen, dann gilt der Viewport.
    if (tooltip.parentElement !== document.body) {
      document.body.appendChild(tooltip);
    }

    const available = this.gameState.prestige_punkte_verfügbar;
    const missingReqs = (upgrade.requirements || [])
      .map((id) => this.prestigeUpgrades.find((u) => u.id === id))
      .filter((u): u is PrestigeUpgrade => !!u);
    const reqLines = missingReqs
      .map((u) => {
        const done = !!this.gameState.prestigeUpgradeStatus[u.id];
        return `<div style="color:${done ? "#4CAF50" : "#f44336"}">${done ? "✓" : "✗"} ${u.name}</div>`;
      })
      .join("");

    const enoughPoints = available >= upgrade.cost;
    let statusText = "Klicken zum Kaufen";
    let statusColor = "#aaa";
    if (isBought) {
      statusText = "✅ Gekauft";
      statusColor = "#4CAF50";
    } else if (isLocked) {
      const reqsOk = missingReqs.every(
        (u) => this.gameState.prestigeUpgradeStatus[u.id],
      );
      statusText = !reqsOk
        ? "🔒 Voraussetzung fehlt"
        : `🔒 Es fehlen ${formatNumber(upgrade.cost - available)} Punkte`;
      statusColor = "#f44336";
    }
    const colorTitle = isBought ? "#4CAF50" : isLocked ? "#999" : "#FFD700";

    let chainLine = "";
    if (!isBought) {
      const plan = this.planPrestigeChain(upgrade);
      if (plan.length > 1) {
        const total = plan.reduce((sum, n) => sum + n.cost, 0);
        chainLine = `<p style="margin:4px 0 0 0; color:#8fb3d9;">⇧ Shift+Klick: ${plan.length} Knoten bis „${plan[plan.length - 1].name}“ (${formatNumber(total)} Punkte)</p>`;
      }
    }

    tooltip.innerHTML = `
            <h4 style="color:${colorTitle}; margin:0 0 5px 0;">${upgrade.name}</h4>
            <p style="font-size:0.9em; margin:0 0 10px 0; color:#ddd;">${upgrade.description}</p>
            ${reqLines ? `<div style="font-size:0.8em; margin:0 0 8px 0;"><div style="color:#888; margin-bottom:2px;">Voraussetzung:</div>${reqLines}</div>` : ""}
            <div style="border-top:1px solid #444; padding-top:5px; font-size:0.85em;">
                <p style="margin:0;">Kosten: <span style="color:${isBought || enoughPoints ? "#FFD700" : "#f44336"}; font-weight:bold;">${formatNumber(upgrade.cost)}</span> Punkte
                <span style="color:#888;">(du hast ${formatNumber(available)})</span></p>
                <p style="margin:0; color:${statusColor}">${statusText}</p>
                ${chainLine}
            </div>
        `;
    tooltip.style.visibility = "hidden";
    tooltip.style.display = "block";
    this.positionPrestigeTooltip(e);
    tooltip.style.visibility = "visible";
  }

  /** Setzt den Tooltip neben den Mauszeiger und hält ihn im sichtbaren Bereich. */
  positionPrestigeTooltip(this: PrestigeSystem, e: MouseEvent): void {
    const tooltip = this.game.getById("prestige-tooltip-modal");
    if (!tooltip || tooltip.style.display === "none") return;
    const rect = tooltip.getBoundingClientRect();
    const offset = 15;
    const margin = 8;
    let left = e.clientX + offset;
    let top = e.clientY + offset;
    if (left + rect.width > window.innerWidth - margin)
      left = e.clientX - rect.width - offset;
    if (top + rect.height > window.innerHeight - margin)
      top = e.clientY - rect.height - offset;
    left = Math.max(margin, Math.min(left, window.innerWidth - rect.width - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - rect.height - margin));
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
  }

  hidePrestigeTooltip(this: PrestigeSystem): void {
    const tooltip = this.game.getById("prestige-tooltip-modal");
    if (tooltip) tooltip.style.display = "none";
  }

  createPrestigeUpgradeElements(this: PrestigeSystem): void {
    const container = this.game.getById("prestige-tree-container");
    const infoContainer = this.game.getById("info_prestige_container");
    const CONTAINER_WIDTH = 600;
    const centerX = CONTAINER_WIDTH / 2;
    const nodeOffset = 20;
    const containers = [];
    if (container) containers.push({ element: container, isInfo: false });
    if (infoContainer)
      containers.push({ element: infoContainer, isInfo: true });

    containers.forEach(({ element, isInfo }) => {
      if (!element) return;
      element.innerHTML = "";
      element.style.position = "relative";
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.id = isInfo ? "prestige-lines-info" : "prestige-lines-svg";
      svg.setAttribute("width", "100%");
      svg.setAttribute("height", "100%");
      svg.style.position = "absolute";
      svg.style.top = "0";
      svg.style.left = "0";
      element.appendChild(svg);

      prestigeUpgrades.forEach((upgrade) => {
        const upgradeDiv = document.createElement("div");
        upgradeDiv.className = `prestige-node ${isInfo ? "info-node" : ""}`;
        upgradeDiv.dataset.id = String(upgrade.id);
        upgradeDiv.style.left = `calc(50% + ${upgrade.x}px)`;
        upgradeDiv.style.top = `${upgrade.y}px`;
        upgradeDiv.dataset.description = upgrade.description;
        upgradeDiv.dataset.cost = formatNumber(upgrade.cost);
        const buyButtonHtml = isInfo
          ? ""
          : `<button class="prestige-buy-button" data-id="${upgrade.id}" style="display:none;"></button>`;
        upgradeDiv.innerHTML = `<div class="node-icon"></div>${buyButtonHtml}`;
        element.appendChild(upgradeDiv);

        if (upgrade.requirements) {
          upgrade.requirements.forEach((reqId) => {
            const reqUpgrade = prestigeUpgrades.find((u) => u.id === reqId);
            if (reqUpgrade) {
              const line = document.createElementNS(
                "http://www.w3.org/2000/svg",
                "line",
              );
              line.setAttribute("x1", `${reqUpgrade.x + centerX + nodeOffset}`);
              line.setAttribute("y1", `${reqUpgrade.y + nodeOffset}`);
              line.setAttribute("x2", `${upgrade.x + centerX + nodeOffset}`);
              line.setAttribute("y2", `${upgrade.y + nodeOffset}`);
              line.setAttribute("stroke", "#009ffd");
              line.setAttribute("stroke-width", "3");
              line.setAttribute("class", "prestige-line");
              line.dataset.from = String(reqId);
              line.dataset.to = String(upgrade.id);
              svg.appendChild(line);
            }
          });
        }
      });
      if (isInfo) this.game.createPrestigeInfoList();
    });
  }
}
