import {
  buildingsData,
  uniqueBuildingsData,
  prestigeUpgrades,
} from "../../data.js";

export class PrestigeSystem {
  constructor(game) {
    this.game = game;
    this.gameState = game.gameState;
    this.utils = game.utils;
    this.prestigeUpgrades = game.prestigeUpgrades;
  }

  // Lazy: Das Alias game.saveSystem existiert beim Konstruieren noch nicht.
  get saveSystem() {
    return this.game.saveSystem;
  }

  updatePrestigeUI() {
    const availablePoints = this.gameState.prestige_punkte_verfügbar || 0;
    const totalPoints = this.gameState.gesamt_prestige_punkte || 0;
    const safeLifetime = this.gameState.lifetime_smileys || 0;

    // 1. Haupt-Prestige Seite Updates
    const elAvailable = this.game.getById("prestige_punkte_verfügbar");
    const elTotal = this.game.getById("gesamt_prestige_punkte");
    const elLifetime = this.game.getById("prestige-lifetime-display");
    const elLifetimePrestige = this.game.getById("aktuelle_smileys_prestige");
    const elMulti = this.game.getById("prestige_view_multi");

    if (elAvailable)
      elAvailable.innerText = this.utils.formatNumber(availablePoints);
    if (elTotal) elTotal.innerText = this.utils.formatNumber(totalPoints);
    if (elLifetime)
      elLifetime.innerText = this.utils.formatNumber(safeLifetime);
    if (elLifetimePrestige)
      elLifetimePrestige.innerText = this.utils.formatNumber(safeLifetime);
    if (elMulti)
      elMulti.innerText = `x${this.gameState.globalerPrestigeMultiplikator.toFixed(2)}`;

    // 2. WICHTIG: Skill Tree Modal Update
    const elModalPoints = this.game.getById("prestige_punkte_verfügbar_modal");
    if (elModalPoints) {
      elModalPoints.innerText = this.utils.formatNumber(availablePoints);
      elModalPoints.style.color = availablePoints > 0 ? "#4CAF50" : "#ff5252";
    }

    // 3. Fortschrittsbalken Logik
    const pointsToGain = this.calculatePrestigeGain();
    const currentTotalLevel = totalPoints + pointsToGain;
    const nextLevel = currentTotalLevel + 1;
    const prestigePointThreshold = 100000;
    const smileysForNext = Math.pow(nextLevel, 3) * prestigePointThreshold;

    const prevLevelSmileys =
      Math.pow(currentTotalLevel, 3) * prestigePointThreshold;
    const needed = smileysForNext - prevLevelSmileys;
    const currentProgress = safeLifetime - prevLevelSmileys;

    let percentage = 0;
    if (needed > 0) percentage = (currentProgress / needed) * 100;
    percentage = Math.max(0, Math.min(100, percentage));

    const bar = this.game.getById("prestige-progress-bar");
    const textNext = this.game.getById("next-prestige-threshold");
    const textPercent = this.game.getById("prestige-percent-text");
    const gainDisp = this.game.getById("prestige-gain-display");

    if (bar) bar.style.width = `${percentage}%`;
    if (textNext)
      textNext.innerText = this.utils.formatNumber(smileysForNext);

    if (textPercent) {
      if (pointsToGain > 0) {
        textPercent.innerText = `+${pointsToGain} Punkte bereit!`;
        textPercent.style.color = "#00ff00";
      } else {
        textPercent.innerText = `${percentage.toFixed(1)}%`;
        textPercent.style.color = "#fff";
      }
    }

    if (gainDisp) {
      gainDisp.innerText = pointsToGain;
      gainDisp.style.color = pointsToGain > 0 ? "#4CAF50" : "#009ffd";
    }
  }

  fuehrePrestigeAus(points) {
    this.gameState.prestige_punkte_verfügbar += points;
    this.gameState.gesamt_prestige_punkte += points;
    this.gameState.prestigeResets++;
    this.gameState.aktuelle_smileys = 0;
    this.gameState.buildingCounts = this.gameState.buildingCounts.map(() => 0);
    this.gameState.researchStatus = this.gameState.researchStatus.map(
      () => false,
    );

    this.game.updateUI();
    this.game.updateGlobalUpgradeUI();
    this.game.updatePrestigeUI();
    this.game.showNotification(
      `Prestige erfolgreich! +${points} Punkte erhalten!`,
      "success",
    );
  }

  zeigePrestigeDetails() {
    const modal = document.getElementById("prestige-modal");
    if (!modal) {
      console.error("prestige-modal nicht gefunden!");
      return;
    }

    const totalSmileys = this.gameState.lifetime_smileys || 0;
    const potentialPoints = this.calculatePrestigeGain();

    const elLifetime = document.getElementById("prestige-lifetime-display");
    const elGain = document.getElementById("prestige-gain-display");

    if (elLifetime) {
      elLifetime.innerText = this.game.utils.formatNumber(totalSmileys);
    }

    if (elGain) {
      elGain.innerText = this.game.utils.formatNumber(potentialPoints);
    }

    this.game.openModal("prestige-modal");
  }

  calculatePrestigeGain() {
    const totalSmileys = this.gameState.lifetime_smileys || 0;
    const BLOCKCOST = 100000;

    console.log("=== PRESTIGE CALC ===");
    console.log("lifetime_smileys:", this.gameState.lifetime_smileys);
    console.log("totalSmileys:", totalSmileys);
    console.log(
      "gesamt_prestige_punkte:",
      this.gameState.gesamt_prestige_punkte,
    );

    if (totalSmileys < BLOCKCOST) {
      console.log("Zu wenig Smileys, return 0");
      return 0;
    }

    const totalLevel = Math.floor(Math.cbrt(totalSmileys / BLOCKCOST));
    const currentLevel = this.gameState.gesamt_prestige_punkte || 0;

    console.log("totalLevel:", totalLevel);
    console.log("currentLevel:", currentLevel);

    const gain = Math.max(0, totalLevel - currentLevel);
    console.log("gain:", gain);
    console.log("=== END CALC ===");

    return gain;
  }

  kaufePrestigeUpgrade(id) {
    const upgrade = prestigeUpgrades.find((u) => u.id === id);
    if (!upgrade) return;
    const requirementsMet = upgrade.requirements.every(
      (reqId) => this.gameState.prestigeUpgradeStatus[reqId],
    );
    if (
      this.gameState.prestigeUpgradeStatus[id] ||
      this.gameState.prestige_punkte_verfügbar < upgrade.cost ||
      !requirementsMet
    )
      return;

    this.gameState.prestige_punkte_verfügbar -= upgrade.cost;
    this.gameState.prestigeUpgradeStatus[id] = true;
    this.game.applyAllBoni();
    this.game.updatePrestigeUI();
    if (document.querySelector(".main-layout")) {
      this.game.updateUI();
    }
    this.saveSystem.save();
  }

  canBuyPrestigeUpgrade(upgrade) {
    if (this.gameState.prestige_punkte_verfügbar < upgrade.cost) return false;

    // NEU: Unterstützt jetzt 'requirements' statt nur 'parents'
    const reqs = upgrade.requirements || upgrade.parents || [];

    if (reqs.length > 0) {
      for (let parentId of reqs) {
        const parentIndex = this.prestigeUpgrades.findIndex(
          (u) => u.id === parentId,
        );
        if (!this.gameState.prestigeUpgradeStatus[parentIndex]) return false;
      }
    }
    return true;
  }

  tryBuyPrestigeUpgrade(upgrade) {
    // Prüfen ob bereits gekauft
    if (this.gameState.prestigeUpgradeStatus[upgrade.id]) return;

    // Prüfen ob Voraussetzungen erfüllt (Eltern-Upgrades gekauft)
    const reqs = upgrade.requirements || upgrade.parents || [];
    const requirementsMet = reqs.every((parentId) => {
      const parentIndex = this.prestigeUpgrades.findIndex(
        (u) => u.id === parentId,
      );
      return this.gameState.prestigeUpgradeStatus[parentIndex];
    });

    if (!requirementsMet && reqs.length > 0) {
      this.game.showNotification(
        "🔒 Du musst erst das vorherige Upgrade kaufen!",
        "error",
      );
      return;
    }

    if ((this.gameState.prestige_punkte_verfügbar || 0) >= upgrade.cost) {
      // 1. Bezahlen
      this.gameState.prestige_punkte_verfügbar -= upgrade.cost;

      // 2. Status setzen
      const upgradeIndex = this.prestigeUpgrades.findIndex(
        (u) => u.id === upgrade.id,
      );
      if (upgradeIndex !== -1) {
        this.gameState.prestigeUpgradeStatus[upgradeIndex] = true;
      }

      // 3. Boni neu berechnen
      this.game.applyAllBoni();

      // ============================================================
      // 💥 URKNALL CHECK (ID 14)
      // ============================================================
      if (upgrade.id === 14) {
        this.game.triggerBigBang(); // <--- DAS LÖST DIE ANIMATION AUS
      }
      // ============================================================

      this.game.showNotification(`✅ Upgrade gekauft: ${upgrade.name}`, "success");
      this.game.playBuySound(); // Sound abspielen (wenn du das Sound-System drin hast)
      this.saveSystem.save();

      // 4. UI Updates
      this.game.updatePrestigeUI();
      this.game.updateUI();
      this.game.renderPrestigeTree();
    } else {
      this.game.showNotification("🔒 Du brauchst mehr Prestige-Punkte!", "error");
    }
  }

  prestigeReset() {
    const pointsToGain = this.calculatePrestigeGain();
    console.log("=== PRESTIGE RESET ===");
    console.log("pointsToGain:", pointsToGain);

    if (pointsToGain <= 0) {
      this.game.showNotification("Nicht genug Smileys für Prestige!", "error");
      return;
    }

    if (
      !confirm(`Bist du sicher? Du erhältst ${pointsToGain} Prestige-Punkte.`)
    ) {
      return;
    }

    console.log("Reset wird durchgeführt...");

    // RESET
    this.gameState.aktuelle_smileys = 0;
    this.gameState.gesammelte_smileys = 0;
    this.gameState.klickKraft = 1;
    this.gameState.totalSPS = 0;
    this.gameState.forschungPunkte = 0;

    // Prestige-Punkte hinzufügen
    console.log(
      "Vorher - gesamt_prestige_punkte:",
      this.gameState.gesamt_prestige_punkte,
    );
    this.gameState.prestige_punkte_verfügbar =
      (this.gameState.prestige_punkte_verfügbar || 0) + pointsToGain;
    this.gameState.gesamt_prestige_punkte =
      (this.gameState.gesamt_prestige_punkte || 0) + pointsToGain;
    console.log(
      "Nachher - gesamt_prestige_punkte:",
      this.gameState.gesamt_prestige_punkte,
    );
    console.log(
      "prestige_punkte_verfügbar:",
      this.gameState.prestige_punkte_verfügbar,
    );

    this.gameState.prestigeResets = (this.gameState.prestigeResets || 0) + 1;
    console.log("prestigeResets:", this.gameState.prestigeResets);

    // Gebäude zurücksetzen
    this.gameState.buildingCounts = [
      ...buildingsData,
      ...uniqueBuildingsData,
    ].map(() => 0);

    this.gameState.buildingPrices = [
      ...buildingsData.map((item) => item.basePrice),
      ...uniqueBuildingsData.map((item) => item.basePrice),
    ];

    this.game.applyAllBoni();
    this.saveSystem.save();

    if (document.querySelector(".prestige-main")) {
      this.game.updatePrestigeUI();
    }

    this.game.showNotification(
      `Prestige durchgeführt! +${pointsToGain} Punkte`,
      "success",
    );
    console.log("=== END RESET ===");
  }

  resetPrestigeUpgrades() {
    let refundedPoints = 0;
    this.gameState.prestigeUpgradeStatus.forEach((bought, id) => {
      if (bought) {
        const upgrade = prestigeUpgrades.find((u) => u.id === id);
        if (upgrade) refundedPoints += upgrade.cost;
      }
    });

    if (refundedPoints > 0) {
      if (!confirm("Punkte zurücksetzen? Du erhältst alle Punkte zurück."))
        return;
      this.gameState.activePet = null;
      this.gameState.prestige_punkte_verfügbar += refundedPoints;
      this.gameState.prestigeUpgradeStatus.fill(false);
      this.game.applyAllBoni();
      this.game.updatePrestigeUI();
      this.saveSystem.save();
    }
  }

  setupPrestigeTreeTouchControls() {
    const container = this.game.getById("prestige-tree-container");
    if (!container) return;

    let isDragging = false;
    let startX, startY;

    container.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) {
          isDragging = true;
          startX = e.touches[0].clientX - this.treeX;
          startY = e.touches[0].clientY - this.treeY;
        }
      },
      { passive: false },
    );

    container.addEventListener(
      "touchmove",
      (e) => {
        if (!isDragging || e.touches.length !== 1) return;
        e.preventDefault();

        this.treeX = e.touches[0].clientX - startX;
        this.treeY = e.touches[0].clientY - startY;

        const world = this.game.getById("prestige-tree-world");
        if (world) {
          world.style.transform = `translate(${this.treeX}px, ${this.treeY}px) scale(${this.treeZoom})`;
        }
      },
      { passive: false },
    );

    container.addEventListener("touchend", () => {
      isDragging = false;
    });

    container.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const zoomSpeed = 0.1;
        if (e.deltaY < 0) {
          this.treeZoom = Math.min(this.treeZoom + zoomSpeed, 2);
        } else {
          this.treeZoom = Math.max(this.treeZoom - zoomSpeed, 0.3);
        }

        const world = this.game.getById("prestige-tree-world");
        if (world) {
          world.style.transform = `translate(${this.treeX}px, ${this.treeY}px) scale(${this.treeZoom})`;
        }
      },
      { passive: false },
    );
  }

  renderSkillUI() {
    // Definition der Texte und Icons für jeden Skill
    const skillDetails = {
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
    Object.keys(skillDetails).forEach((key) => {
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

  renderPrestigeTree() {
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

      // NEU: Größen-Zuweisung nach Kosten
      if (upgrade.cost >= 25) {
        node.classList.add("node-tier-god");
      } else if (upgrade.cost >= 5) {
        node.classList.add("node-tier-keystone");
      } else {
        node.classList.add("node-tier-travel");
      }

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
          this.tryBuyPrestigeUpgrade(upgrade);
        };
      } else {
        node.classList.add("locked");
        node.innerText = "🔒";
      }

      node.addEventListener("mouseenter", (e) => {
        this.showPrestigeTooltip(e, upgrade, isBought, !canBuy && !isBought);
      });
      node.addEventListener("mouseleave", () => {
        this.hidePrestigeTooltip();
      });
      world.appendChild(node);
    });
    setTimeout(() => this.drawPrestigeLines(), 50);
  }

  setupSkillTreeControls() {
    const container = this.game.getById("prestige-tree-container");
    if (!container) return;
    this.treeX = container.clientWidth / 2;
    this.treeY = container.clientHeight / 2;
    this.treeZoom = 1.0; // NEU: Start-Zoom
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

    // NEU: Mausrad Zoom-Logik
    container.addEventListener("wheel", (e) => {
      e.preventDefault();
      const zoomSpeed = 0.1;
      if (e.deltaY < 0) {
        this.treeZoom += zoomSpeed; // Reinzoomen
      } else {
        this.treeZoom -= zoomSpeed; // Rauszoomen
      }

      // Limitieren, damit man sich nicht im Nichts verliert
      this.treeZoom = Math.max(0.3, Math.min(this.treeZoom, 2.0));

      const world = this.game.getById("prestige-tree-world");
      if (world) {
        world.style.transform = `translate(${this.treeX}px, ${this.treeY}px) scale(${this.treeZoom})`;
      }
    });
  }

  drawPrestigeLines() {
    const canvas = this.game.getById("prestige-lines");
    if (!canvas || typeof canvas.getContext !== "function") return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);

    // --- NEU: Hintergrund-Beschriftungen der Pfade ---
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)"; // Sehr transparentes Weiß
    ctx.font = "bold 80px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Die Texte an den entsprechenden Koordinaten platzieren
    ctx.fillText("NORDEN: Pfad des Klickers", 0, -450);
    ctx.fillText("OSTEN: Pfad der Industrie", 450, 0);
    ctx.fillText("SÜDEN: Pfad der Synergie", 0, 450);
    ctx.fillText("WESTEN: Pfad der Zeit", -450, 0);

    ctx.font = "bold 120px Arial";
    ctx.fillStyle = "rgba(224, 64, 251, 0.03)"; // Sehr transparentes Lila für Götter-Ring
    ctx.fillText("A S T R A L E R   R I N G", 0, -800);
    ctx.fillText("A S T R A L E R   R I N G", 0, 800);
    // --------------------------------------------------

    ctx.lineCap = "round";

    this.prestigeUpgrades.forEach((upgrade) => {
      const reqs = upgrade.requirements || upgrade.parents || [];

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

  getUpgradeIcon(type) {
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
      default:
        return "⚙️"; // Standard Zahnrad
    }
  }

  showPrestigeTooltip(e, upgrade, isBought, isLocked) {
    const tooltip = this.game.getById("prestige-tooltip-modal");
    if (!tooltip) return;
    const statusText = isBought
      ? "✅ Gekauft"
      : isLocked
        ? "🔒 Gesperrt (Voraussetzung fehlt!)"
        : "Klicken zum Kaufen";
    const colorTitle = isBought ? "#4CAF50" : isLocked ? "#777" : "#FFD700";

    tooltip.innerHTML = `
            <h4 style="color:${colorTitle}; margin:0 0 5px 0;">${upgrade.name}</h4>
            <p style="font-size:0.9em; margin:0 0 10px 0; color:#ddd;">${upgrade.description}</p>
            <div style="border-top:1px solid #444; padding-top:5px; font-size:0.85em;">
                <p style="margin:0;">Kosten: <span style="color:#FFD700; font-weight:bold;">${this.utils.formatNumber(upgrade.cost)}</span> Punkte</p>
                <p style="margin:0; color:${isBought ? "#4CAF50" : isLocked ? "#f44336" : "#aaa"}">${statusText}</p>
            </div>
        `;
    tooltip.style.display = "block";
    const rect = tooltip.getBoundingClientRect();
    const offset = 15;
    let left = e.clientX + offset;
    let top = e.clientY + offset;
    if (left + rect.width > window.innerWidth)
      left = e.clientX - rect.width - offset;
    if (top + rect.height > window.innerHeight)
      top = e.clientY - rect.height - offset;
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
  }

  hidePrestigeTooltip() {
    const tooltip = this.game.getById("prestige-tooltip-modal");
    if (tooltip) tooltip.style.display = "none";
  }

  buyPrestigeUpgrade(id) {
    if (!this.gameState.prestigeUpgrades) this.gameState.prestigeUpgrades = [];
    if (this.gameState.prestigeUpgrades.includes(id)) return;
    const upgrade = prestigeUpgrades.find((u) => u.id === id);
    if (!upgrade) return;

    if (upgrade.requirements && upgrade.requirements.length > 0) {
      const allMet = upgrade.requirements.every((reqId) =>
        this.gameState.prestigeUpgrades.includes(reqId),
      );
      if (!allMet) {
        this.game.showNotification(
          "🔒 Du musst erst das vorherige Upgrade kaufen!",
          "error",
        );
        return;
      }
    }

    if (this.gameState.prestigeCurrency >= upgrade.cost) {
      this.gameState.prestigeCurrency -= upgrade.cost;
      this.gameState.prestigeUpgrades.push(id);
      if (upgrade.type === "unlock_pets")
        this.game.showNotification("🐶 Pet Shop freigeschaltet!", "success");
      if (upgrade.type === "unlock_mine")
        this.game.showNotification("💎 Mine freigeschaltet!", "success");
      if (upgrade.type === "unlock_guilds")
        this.game.showNotification("⚔️ Gilden freigeschaltet!", "success");

      this.game.checkFeatureUnlocks();
      this.game.applyAllBoni();
      this.game.showNotification(`✅ Upgrade gekauft: ${upgrade.name}`, "success");
      this.saveSystem.save();
      this.renderPrestigeTree();
      this.game.updateUI();
    } else {
      this.game.showNotification("❌ Nicht genug Prestige-Punkte!", "error");
    }
  }

  createPrestigeUpgradeElements() {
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
        upgradeDiv.dataset.id = upgrade.id;
        upgradeDiv.style.left = `calc(50% + ${upgrade.x}px)`;
        upgradeDiv.style.top = `${upgrade.y}px`;
        upgradeDiv.dataset.description = upgrade.description;
        upgradeDiv.dataset.cost = this.utils.formatNumber(upgrade.cost);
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
              line.dataset.from = reqId;
              line.dataset.to = upgrade.id;
              svg.appendChild(line);
            }
          });
        }
      });
      if (isInfo) this.game.createPrestigeInfoList();
    });
  }

  openPrestigeConfirmModal() {
    const pointsToGain = this.calculatePrestigeGain();

    if (pointsToGain <= 0) {
      this.game.showNotification("Nicht genug Smileys für Prestige!", "error");
      return;
    }

    // Modal-Text aktualisieren
    const lifetimeDisplay = document.getElementById(
      "prestige-lifetime-display",
    );
    const gainDisplay = document.getElementById("prestige-gain-display");

    if (lifetimeDisplay) {
      lifetimeDisplay.textContent = this.utils.formatNumber(
        this.gameState.gesammelte_smileys,
      );
    }
    if (gainDisplay) {
      gainDisplay.textContent = this.utils.formatNumber(pointsToGain);
    }

    // Modal öffnen
    this.game.openModal("prestige-modal");
  }

  setupPrestigeButtons() {
    // OHNE DOMContentLoaded, weil constructor schon nach DOM-Load läuft
    const resetBtn = document.getElementById("prestige_reset_button");
    console.log("prestige_reset_button gefunden:", resetBtn);

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        console.log("Prestige Button geklickt!");
        this.zeigePrestigeDetails();
      });
    } else {
      console.error("prestige_reset_button NICHT gefunden!");
    }

    // Skill-Tree Button
    const skillTreeBtn = document.getElementById("open_skill_tree_button");
    if (skillTreeBtn) {
      skillTreeBtn.addEventListener("click", () => {
        this.game.closeModal("prestige-shop-modal");
        this.game.openModal("skill_tree_modal");
        this.renderPrestigeTree();
      });
    }

    // Bestätigungs-Buttons im Prestige-Modal
    const confirmBtn = document.getElementById("btn-do-prestige");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        this.prestigeReset();
        this.game.closeModal("prestige-modal");
      });
    }

    const cancelBtn = document.getElementById("btn-cancel-prestige");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        this.game.closeModal("prestige-modal");
      });
    }

    // Respec Button
    const resetPrestigeUpgradesButton = document.getElementById(
      "reset_prestige_upgrades_button",
    );
    if (resetPrestigeUpgradesButton) {
      resetPrestigeUpgradesButton.addEventListener("click", () => {
        if (
          confirm(
            "Möchtest du wirklich alle investierten Punkte zurücksetzen? Du erhältst die Punkte zurück.",
          )
        ) {
          this.respecPrestigeUpgrades();
        }
      });
    }
  }

  respecPrestigeUpgrades() {
    let refundedPoints = 0;
    this.gameState.prestigeUpgradeStatus.forEach((bought, id) => {
      if (bought) {
        const upgrade = prestigeUpgrades.find((u) => u.id === id);
        if (upgrade) {
          refundedPoints += upgrade.cost;
        }
      }
    });

    if (refundedPoints > 0) {
      if (
        !confirm(
          "Möchtest du wirklich alle investierten Prestige-Punkte zurücksetzen?",
        )
      ) {
        return;
      }
      this.gameState.activePet = null;
      this.gameState.prestige_punkte_verfügbar += refundedPoints;
      this.gameState.prestigeUpgradeStatus.fill(false);
      this.game.applyAllBoni();
      this.saveSystem.save();
      this.updatePrestigeUI();
      this.renderPrestigeTree();
      this.game.updateUI();
      this.game.showNotification(
        `Reset erfolgreich! ${refundedPoints} Punkte erstattet.`,
        "success",
      );
    } else {
      this.game.showNotification("Du hast noch keine Punkte investiert.", "info");
    }
  }

  updatePrestigeUIView() {
    const prestigeAvailable = this.game.getById("prestige_punkte_verfügbar");
    const prestigeTotal = this.game.getById("gesamt_prestige_punkte");
    const currentSmileys = this.game.getById("aktuelle_smileys_prestige");
    const nextPoint = this.game.getById("next_prestige_point");
    const multiDisplay = this.game.getById("prestige_view_multi");

    if (prestigeAvailable)
      prestigeAvailable.innerText = this.utils.formatNumber(
        this.gameState.prestige_punkte_verfügbar || 0,
      );
    if (prestigeTotal)
      prestigeTotal.innerText = this.utils.formatNumber(
        this.gameState.gesamt_prestige_punkte || 0,
      );
    if (currentSmileys)
      currentSmileys.innerText = this.utils.formatNumber(
        this.gameState.lifetime_smileys || 0,
      );
    if (multiDisplay)
      multiDisplay.innerText = `x${this.gameState.globalerPrestigeMultiplikator.toFixed(2)}`;

    const pointsToGain = this.calculatePrestigeGain();
    const currentTotalLevel =
      (this.gameState.gesamt_prestige_punkte || 0) + pointsToGain;
    const nextLevel = currentTotalLevel + 1;
    const nextPointRequirement = Math.pow(nextLevel, 3) * 100000;

    if (nextPoint)
      nextPoint.innerText = this.utils.formatNumber(nextPointRequirement);
  }

  showSkillTooltip(upgrade, e) {
    const tooltip = this.game.getById("prestige-tooltip-modal");
    if (!tooltip) return;
    const isPurchased = this.gameState.prestigeUpgradeStatus[upgrade.id];
    const reqs = upgrade.requirements || [];
    const requirementsMet =
      reqs.length === 0 ||
      reqs.every((reqId) => this.gameState.prestigeUpgradeStatus[reqId]);

    let statusHtml = "";
    if (isPurchased) {
      statusHtml = `<p style="color:#4CAF50; font-weight:bold; margin-top:5px;">✅ Bereits gekauft</p>`;
    } else if (!requirementsMet) {
      statusHtml = `<p style="color:#f44336; margin-top:5px;">🔒 Gesperrt (Voraussetzung fehlt)</p>`;
    } else {
      const canAfford =
        (this.gameState.prestige_punkte_verfügbar || 0) >= upgrade.cost;
      const costColor = canAfford ? "#4CAF50" : "#f44336";
      statusHtml = `<p style="color:#aaa; margin-top:5px;">Kosten: <span style="color:${costColor}; font-weight:bold;">${this.utils.formatNumber(upgrade.cost)}</span> Punkte</p>`;
    }

    tooltip.innerHTML = `
            <h4 style="margin:0 0 5px 0; color:#FFD700; border-bottom:1px solid #555; padding-bottom:5px;">${upgrade.name}</h4>
            <p style="margin:5px 0; font-size:0.9em; color:#ddd;">${upgrade.description}</p>
            ${statusHtml}
        `;
    tooltip.style.display = "block";
    const rect = tooltip.getBoundingClientRect();
    const tooltipWidth = rect.width || 300;
    const tooltipHeight = rect.height || 150;
    let x = e.clientX + 20;
    let y = e.clientY + 20;
    if (x + tooltipWidth > window.innerWidth) x = e.clientX - tooltipWidth - 10;
    if (y + tooltipHeight > window.innerHeight)
      y = e.clientY - tooltipHeight - 10;
    tooltip.style.left = x + "px";
    tooltip.style.top = y + "px";
  }

  triggerBigBang() {
    const overlay = this.game.getById("big-bang-overlay");
    if (!overlay) return;

    // 1. Sound (falls vorhanden)
    if (typeof this.game.playLevelUpSound === "function") {
      this.game.playLevelUpSound();
    }

    // 2. Visueller Flash (CSS Klasse hinzufügen)
    overlay.classList.add("flash-bang");

    // 3. Heftiges Wackeln
    document.body.classList.add("shake-effect");

    // 4. Dramatische Nachrichten
    setTimeout(() => {
      this.game.showNotification(
        "🌌 DAS UNIVERSUM WIRD NEU GESCHRIEBEN...",
        "success",
      );
    }, 200);

    setTimeout(() => {
      this.game.showNotification("🚀 PRODUKTION VERVIELFACHT!", "success");
      // Shake beenden
      document.body.classList.remove("shake-effect");
    }, 2000);

    // 5. Aufräumen (Klasse entfernen für nächsten Reset)
    setTimeout(() => {
      overlay.classList.remove("flash-bang");
    }, 3500);
  }
}
