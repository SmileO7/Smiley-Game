// js/systems/DiamondMine.ts

import { diamondShopUpgrades } from "../data";
import { getBestGuildTalentBonus } from "./guild/talents";
import type { Artifact, GameState, MineTile, MineTileType } from "../types";

interface DiamondMineHost {
  gameState: GameState;
  artifactsData: Artifact[];
  /** Aktiver Reiter der Mine: "mine" | "research" | "shop" */
  diamondMineView?: string;
  utils: { formatNumber(num: number): string };
  formatNumber(num: number): string;
  getById(id: string): HTMLElement | null;
  showNotification(message: string, type?: string): void;
  speichereSpiel(): void;
  saveSystem: { save(): void };
  playClickSound(): void;
  playBuySound(): void;
  addSmileys(amount: number): void;
  triggerShake(id: string): void;
  applyAllBoni(): void;
  updateUI(): void;
}

const ARTIFACT_ICONS: Record<string, string> = {
  art_coin: "🪙",
  art_fossil: "🐚",
  art_compass: "🧭",
  art_pickaxe: "⛏️",
  art_crystal: "🔮",
  art_crown: "👑",
};

export class DiamondMine {
  game: DiamondMineHost;

  constructor(gameInstance: DiamondMineHost) {
    this.game = gameInstance;
  }

  // --- DATEN & LOGIK ---

  getLootContent(type: MineTileType): number | string {
    const state = this.game.gameState;
    if (type === "fossil") return Math.floor(Math.random() * 3) + 1;
    if (type === "tool_tnt" || type === "tool_drill") return 1;

    const depth = state.mineDepth || 1;
    // Je tiefer, desto mehr Loot
    const multiplier = 1 + depth * 0.15;

    switch (type) {
      case "emerald":
        // Smaragde sind 5x bis 10x wertvoller als Diamanten
        return Math.floor((Math.random() * 25 + 50) * multiplier);
      case "diamond":
        return Math.floor((Math.random() * 5 + 1) * multiplier);
      case "gold":
        let base = state.totalSPS > 0 ? state.totalSPS : 10;
        let amount = Math.floor(base * (Math.random() * 60 + 10));
        return Math.max(100, amount);
      case "treasure":
        return "GIFT";
      case "passage":
        return "TIEFER";
      case "secret_passage":
        return "GEHEIM";
      default:
        return 0;
    }
  }

  /** Artefakte, die der Spieler noch nicht gefunden hat. */
  getMissingArtifacts(): Artifact[] {
    const owned = this.game.gameState.collectedArtifacts ?? [];
    return this.game.artifactsData.filter((a) => !owned.includes(a.id));
  }

  /** Zufälliges fehlendes Artefakt, seltene sind unwahrscheinlicher. */
  pickArtifactId(): string {
    const weights = { common: 4, rare: 3, epic: 2, legendary: 1 };
    const missing = this.getMissingArtifacts();
    const total = missing.reduce((sum, a) => sum + weights[a.rarity], 0);
    let roll = Math.random() * total;
    for (const art of missing) {
      roll -= weights[art.rarity];
      if (roll <= 0) return art.id;
    }
    return missing[0]?.id ?? "";
  }

  /**
   * Feldtypen einer normalen Ebene, höchste Priorität zuerst. Ein Feld nimmt
   * den ersten Typ, dessen Schwelle der Zufallswert (0–1) überschreitet;
   * alles darunter ist Gestein. Erzeugung und Analyse-Anzeige nutzen dieselbe Liste.
   */
  getNormalTileThresholds(depth: number): [MineTileType, number][] {
    const state = this.game.gameState;
    const depthBonus = Math.min(0.3, (depth - 1) * 0.01);
    const fossilBonus = (state.mineResearch.fossil_scanner || 0) * 0.02;
    // Söldner-Talente: "Geologe" (Smaragde) und "Sprengmeister" (TNT/Bohrer)
    const emeraldMult = getBestGuildTalentBonus(state.guildMercenaries, "emerald");
    const toolMult = getBestGuildTalentBonus(state.guildMercenaries, "tools");

    const list: [MineTileType, number][] = [
      ["artifact", 0.99],
      ["fossil", 0.98 - fossilBonus],
      ["tool_tnt", 1 - 0.05 * toolMult],
      ["tool_drill", 1 - 0.07 * toolMult],
    ];
    if (depth >= 5) {
      // Smaragde nur tief unten
      list.push(["emerald", 1 - 0.07 * toolMult - 0.05 * emeraldMult]);
    }
    list.push(
      ["treasure", 0.85 - depthBonus],
      ["diamond", 0.7 - depthBonus],
      ["gold", 0.45],
    );
    return list;
  }

  /** Wahrscheinlichkeit je Feldtyp (0–1) aus den Schwellen; Rest ist Gestein. */
  getNormalTileChances(depth: number): Record<string, number> {
    const chances: Record<string, number> = {};
    let covered = 1; // ab hier nach unten ist noch nichts vergeben
    for (const [type, threshold] of this.getNormalTileThresholds(depth)) {
      const th = Math.min(covered, Math.max(0, threshold));
      chances[type] = (chances[type] ?? 0) + (covered - th);
      covered = th;
    }
    chances.stone = covered;
    return chances;
  }

  generateMineGrid() {
    const state = this.game.gameState;
    const grid: (MineTile | null)[] = new Array(25).fill(null);
    const size = 25;
    const depth = state.mineDepth || 1;

    // Smaragd-Zone ab Tiefe 5
    const isEmeraldLayer = depth >= 5;

    // 1. SCHATZKAMMER (Bleibt gleich, evtl. mehr Gold)
    if (state.isTreasureRoom) {
      this.game.showNotification("✨ SCHATZKAMMER! ✨", "success");
      const exitIndex = Math.floor(Math.random() * size);
      grid[exitIndex] = {
        id: exitIndex,
        type: "passage",
        revealed: false,
        content: "RAUS",
      };

      for (let i = 0; i < size; i++) {
        if (grid[i]) continue;
        const rng = Math.random();
        let type: MineTileType = "gold";
        // In der Schatzkammer gibts jetzt auch Chance auf Smaragde
        if (isEmeraldLayer && rng > 0.9) type = "emerald";
        else if (rng > 0.85) type = "fossil";
        else if (rng > 0.78) type = "tool_tnt"; // 7%
        else if (rng > 0.7) type = "tool_drill"; // 8%
        else if (rng > 0.4) type = "diamond";
        else if (rng > 0.2) type = "treasure";
        grid[i] = {
          id: i,
          type: type,
          revealed: false,
          content: this.getLootContent(type),
        };
      }
    }
    // 2. NORMALE EBENE
    else {
      const exitIndex = Math.floor(Math.random() * size);
      grid[exitIndex] = {
        id: exitIndex,
        type: "passage",
        revealed: false,
        content: "ABSTIEG",
      };

      // Geheimgang
      if (Math.random() < 0.05) {
        let secretIndex: number;
        do {
          secretIndex = Math.floor(Math.random() * size);
        } while (secretIndex === exitIndex);
        grid[secretIndex] = {
          id: secretIndex,
          type: "secret_passage",
          revealed: false,
          content: "GEHEIMNIS",
        };
      }

      const thresholds = this.getNormalTileThresholds(depth);
      const hasArtifactsLeft = this.getMissingArtifacts().length > 0;

      for (let i = 0; i < size; i++) {
        if (grid[i]) continue;
        const rng = Math.random();
        let type: MineTileType = "stone"; // Das ist die "Niete"
        for (const [tileType, threshold] of thresholds) {
          if (rng > threshold) {
            type = tileType;
            break;
          }
        }
        // Nur ein Artefakt pro Ebene und nur, wenn noch eines fehlt
        if (type === "artifact") {
          if (!hasArtifactsLeft || grid.some((t) => t?.type === "artifact")) {
            type = "fossil";
          }
        }

        grid[i] = {
          id: i,
          type: type,
          revealed: false,
          content:
            type === "artifact"
              ? this.pickArtifactId()
              : this.getLootContent(type),
        };
      }
    }
    state.mineGrid = grid as MineTile[];
    this.game.speichereSpiel();
  }

  handleMineClick(index: number): void {
    const state = this.game.gameState;
    const tool = state.selectedTool || "pickaxe";
    if (tool === "tnt") this.useTNT(index);
    else if (tool === "drill") this.useDrill(index);
    else this.usePickaxe(index);
  }

  usePickaxe(index: number): void {
    const state = this.game.gameState;
    if (state.mineInventory.pickaxe <= 0) {
      this.game.showNotification("⛏️ Keine Spitzhacken mehr!", "error");
      return;
    }
    const tile = state.mineGrid[index];
    if (!tile || tile.revealed) return;

    const saveChance = (state.mineResearch.durable_picks || 0) * 0.1;
    if (Math.random() > saveChance) state.mineInventory.pickaxe--;

    this.processTile(index);
  }

  /** `extraLoot`: zusätzlicher Beute-Bonus nur für dieses Feld (z. B. TNT-Forschung). */
  processTile(index: number, extraLoot = 0): void {
    const state = this.game.gameState;
    const tile = state.mineGrid[index];
    if (!tile || tile.revealed) return;

    tile.revealed = true;
    this.game.playClickSound();

    let amount = Number(tile.content);
    if (!amount || amount <= 0) amount = 100;

    // Minen-Ertrag-Bonus (Diamant-Bohrer, Gem "Gieriger Blick", Erfolge): auf
    // Diamanten, Smaragde, Schätze und Gold.
    const lootMultiplier = 1 + (state.diamondMineBoost || 0) + extraLoot;

    // --- LOOT LOGIK MIT FLOATING TEXT ---

    if (tile.type === "emerald") {
      const finalAmount = Math.ceil(amount * lootMultiplier);
      state.diamanten += finalAmount;
      this.showLootText(index, `+${finalAmount} 💚`, "#00ff88"); // Hellgrün
      this.game.triggerShake("diamanten_anzeige");
    } else if (tile.type === "diamond") {
      const finalAmount = Math.ceil(amount * lootMultiplier);
      state.diamanten += finalAmount;
      this.showLootText(index, `+${finalAmount} 💎`, "#009ffd"); // Blau
    } else if (tile.type === "gold") {
      const goldAmount = Math.floor(amount * lootMultiplier);
      this.game.addSmileys(goldAmount);
      this.showLootText(
        index,
        `+${this.game.formatNumber(goldAmount)} 💰`,
        "#ffeb3b",
      ); // Gelb
    } else if (tile.type === "fossil") {
      state.fossilien += amount;
      this.showLootText(index, `+${amount} 🦖`, "#e0e0e0"); // Grau/Weiß
    } else if (tile.type === "artifact") {
      const art = this.game.artifactsData.find((a) => a.id === tile.content);
      const owned = (state.collectedArtifacts ??= []);
      if (art && !owned.includes(art.id)) {
        owned.push(art.id);
        this.showLootText(index, `+1 ${ARTIFACT_ICONS[art.id] || "🏺"}`, "#FFD700");
        this.game.showNotification(`🏺 Artefakt gefunden: ${art.name}!`, "success");
        this.game.applyAllBoni();
        this.game.updateUI();
      }
    } else if (tile.type === "tool_tnt") {
      state.mineInventory.tnt++;
      this.showLootText(index, "+1 🧨", "#ff5252"); // Rot
    } else if (tile.type === "tool_drill") {
      state.mineInventory.drill++;
      this.showLootText(index, "+1 🔩", "#ffa726"); // Orange
    } else if (tile.type === "treasure") {
      // Schätze geben auch mehr, wenn der Buff aktiv ist
      const baseDia = Math.floor(50 * (1 + state.mineDepth * 0.1));
      const finalDia = Math.ceil(baseDia * lootMultiplier);
      state.diamanten += finalDia;
      this.showLootText(index, `+${finalDia} 💎`, "#FFD700"); // Gold
      this.game.showNotification(`🎁 SCHATZ GEFUNDEN!`, "success");
    } else if (tile.type === "passage" || tile.type === "secret_passage") {
      if (state.isTreasureRoom) {
        state.isTreasureRoom = false;
        this.game.showNotification("Schatzkammer verlassen.", "info");
      }
      if (tile.type === "secret_passage") state.isTreasureRoom = true;

      state.mineDepth++;
      this.showLootText(index, "ABSTIEG!", "#ffffff");

      setTimeout(() => {
        this.reloadMineLevel();
      }, 500);
    }

    this.game.speichereSpiel();
    this.updateMineVisuals();
  }

  useTNT(centerIndex: number): void {
    const state = this.game.gameState;
    if (state.mineInventory.tnt <= 0) {
      this.game.showNotification("Kein TNT!", "error");
      return;
    }
    state.mineInventory.tnt--;
    const size = 5;
    const row = Math.floor(centerIndex / size);
    const col = centerIndex % size;
    let hit = false;
    // Forschung "Big Bada Boom": +15 % Beute pro Stufe auf gesprengten Feldern
    const blastBonus = (state.mineResearch.explosive_yield || 0) * 0.15;

    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = col - 1; c <= col + 1; c++) {
        if (r >= 0 && r < size && c >= 0 && c < size) {
          const idx = r * size + c;
          if (!state.mineGrid[idx].revealed) {
            this.processTile(idx, blastBonus);
            hit = true;
          }
        }
      }
    }
    if (hit) this.game.showNotification("BOOM! 💥", "success");
    this.updateMineVisuals();
  }

  useDrill(centerIndex: number): void {
    const state = this.game.gameState;
    if (state.mineInventory.drill <= 0) {
      this.game.showNotification("Kein Bohrer!", "error");
      return;
    }
    state.mineInventory.drill--;
    const row = Math.floor(centerIndex / 5);
    for (let c = 0; c < 5; c++) {
      const idx = row * 5 + c;
      if (!state.mineGrid[idx].revealed) this.processTile(idx);
    }
    this.game.showNotification("BRRRRRR!", "success");
    this.updateMineVisuals();
  }

  // --- RENDERING & TABS (DAS HIER FEHLTE!) ---

  renderDiamondMineContent(): void {
    const container = document.getElementById("diamond-mine-content");
    if (!container) return;

    // 1. Navigation & Header EINMALIG aufbauen
    if (!document.getElementById("mine-nav-wrapper")) {
      container.innerHTML = `
                <div id="mine-nav-wrapper" class="mine-nav" style="display:flex; gap:10px; margin-bottom:15px;">
                    <button id="tab-mine" class="btn-primary" style="flex:1">⛏️ Mine</button>
                    <button id="tab-research" class="btn-primary" style="flex:1">🧪 Labor</button>
                    <button id="tab-shop" class="btn-primary" style="flex:1">💎 Shop</button>
                </div>
                
                <div style="background:rgba(0,0,0,0.3); padding:8px; border-radius:8px; display:flex; justify-content:space-around; margin-bottom:15px; font-weight:bold;">
                    <span style="color:#009ffd">💎 <span id="res-dias">0</span></span>
                    <span style="color:#e0e0e0">🦖 <span id="res-fossil">0</span></span>
                    <span style="color:#ffeb3b">💰 <span id="res-gold">0</span></span>
                </div>

                <div id="mine-sub-content"></div>
            `;

      // Listener (Nur einmal!)
      document.getElementById("tab-mine")!.onclick = () =>
        this.switchMineTab("mine");
      document.getElementById("tab-research")!.onclick = () =>
        this.switchMineTab("research");
      document.getElementById("tab-shop")!.onclick = () =>
        this.switchMineTab("shop");
    }

    // 2. Werte oben immer aktuell halten
    const elDias = document.getElementById("res-dias");
    const elFossil = document.getElementById("res-fossil");
    const elGold = document.getElementById("res-gold");

    if (elDias)
      elDias.innerText = this.game.formatNumber(this.game.gameState.diamanten);
    if (elFossil) elFossil.innerText = String(this.game.gameState.fossilien || 0);
    if (elGold)
      elGold.innerText = this.game.formatNumber(
        this.game.gameState.aktuelle_smileys,
      );

    // 3. Tab-Styling
    const activeTab = this.game.diamondMineView || "mine";
    const navWrapper = document.getElementById("mine-nav-wrapper")!;

    if (navWrapper.dataset.lastActive !== activeTab) {
      ["mine", "research", "shop"].forEach((t) => {
        const btn = document.getElementById(`tab-${t}`)!;
        if (activeTab === t) {
          btn.style.background = "#009ffd";
          btn.style.borderColor = "#009ffd";
          btn.style.color = "#fff";
          btn.classList.remove("btn-cancel");
        } else {
          btn.style.background = "#333";
          btn.style.borderColor = "#444";
          btn.style.color = "#aaa";
          btn.classList.add("btn-cancel");
        }
      });
      navWrapper.dataset.lastActive = activeTab;
    }

    // 4. Inhalt rendern
    const contentDiv = document.getElementById("mine-sub-content")!;

    if (activeTab === "mine") {
      if (!document.getElementById("mine-interface-wrapper")) {
        this.renderDiamondMinigame(contentDiv);
      } else {
        this.updateMineVisuals();
      }
    } else if (activeTab === "research") {
      if (
        contentDiv.innerHTML === "" ||
        !document.getElementById("research-grid")
      ) {
        this.renderMineResearch(contentDiv);
      }
    } else {
      if (
        contentDiv.innerHTML === "" ||
        !document.getElementById("diamond-shop-grid-inner")
      ) {
        this.renderDiamondShopContent(contentDiv);
      }
    }
  }





  updateMineVisuals(): void {
    if ((this.game.diamondMineView || "mine") !== "mine") return;
    if (!document.getElementById("mine-interface-wrapper")) return;

    const state = this.game.gameState;
    const inv = state.mineInventory;
    const currentTool = state.selectedTool || "pickaxe";
    const isTreasure = state.isTreasureRoom;

    const titleEl = document.getElementById("mine-title");
    const subEl = document.getElementById("mine-subtitle");
    if (titleEl) {
      titleEl.innerText = isTreasure
        ? "👑 SCHATZKAMMER"
        : `⛏️ Ebene ${state.mineDepth}`;
      titleEl.style.color = isTreasure ? "#FFD700" : "#009ffd";
    }
    if (subEl)
      subEl.innerText = isTreasure
        ? "Alles einsammeln!"
        : "Finde den Ausgang 🚪";

    this.safeText("qty-pickaxe", inv.pickaxe);
    this.safeText("qty-tnt", inv.tnt);
    this.safeText("qty-drill", inv.drill);

    this.updateToolBtn("tool-pickaxe", "pickaxe", currentTool);
    this.updateToolBtn("tool-tnt", "tnt", currentTool);
    this.updateToolBtn("tool-drill", "drill", currentTool);

    const gridArea = document.getElementById("mine-grid-area");
    if (gridArea)
      gridArea.style.borderColor = isTreasure ? "#FFD700" : "transparent";

    state.mineGrid.forEach((tile, index) => {
      const tileDiv = document.getElementById(`mine-tile-${index}`);
      if (!tileDiv) return;

      const newClass = `mine-tile ${tile.revealed ? "revealed" : "hidden"}`;
      if (tileDiv.className !== newClass) tileDiv.className = newClass;

      if (tile.revealed) {
        const newHTML = this.getTileSymbol(tile.type);
        if (tileDiv.innerHTML !== newHTML) tileDiv.innerHTML = newHTML;
        tileDiv.title = "";
      } else {
        if (tileDiv.innerHTML !== "") tileDiv.innerHTML = "";
        let tip = "";
        if (currentTool === "tnt") tip = "Sprengen (3x3)";
        else if (currentTool === "drill") tip = "Bohren (Zeile)";
        if (tileDiv.title !== tip) tileDiv.title = tip;
      }
    });
  }

  reloadMineLevel(): void {
    this.game.gameState.mineGrid = [];
    this.generateMineGrid();
    const gridArea = document.getElementById("mine-grid-area");
    if (gridArea) gridArea.innerHTML = "";
    const contentDiv = document.getElementById("mine-sub-content");
    this.renderDiamondMinigame(contentDiv);
  }

  // --- HELPER ---
  safeText(id: string, text: string | number): void {
    const el = document.getElementById(id);
    if (el) el.innerText = String(text);
  }

  updateToolBtn(id: string, toolName: string, currentTool: string): void {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (currentTool === toolName) {
      btn.style.border = "2px solid #009ffd";
      btn.style.backgroundColor = "#444";
      btn.style.transform = "scale(1.1)";
    } else {
      btn.style.border = "1px solid #555";
      btn.style.backgroundColor = "#333";
      btn.style.transform = "scale(1)";
    }
  }

  getTileSymbol(type: MineTileType): string {
    switch (type) {
      case "stone":
        return '<span class="loot-stone">🪨</span>';
      case "emerald":
        return '<span class="loot-emerald">💚</span>'; // <-- NEU
      case "diamond":
        return '<span class="loot-diamond">💎</span>';
      case "gold":
        return '<span class="loot-gold">💰</span>';
      case "treasure":
        return '<span class="loot-diamond">🎁</span>';
      case "passage":
        return '<span class="loot-passage">🚪</span>';
      case "secret_passage":
        return '<span class="loot-passage">🕳️</span>';
      case "tool_tnt":
        return "<span>🧨</span>";
      case "tool_drill":
        return "<span>🔩</span>";
      case "fossil":
        return '<span class="loot-fossil">🦖</span>';
      case "artifact":
        return "<span>🏺</span>";
      default:
        return "";
    }
  }

  // Zeigt Text genau über einem Stein an
  showLootText(index: number, text: string, color?: string): void {
    const tile = document.getElementById(`mine-tile-${index}`);
    if (!tile) return;

    const rect = tile.getBoundingClientRect();
    const el = document.createElement("div");
    el.className = "floating-text"; // Nutzt dein existierendes CSS
    el.innerText = text;

    // Positionierung: Mitte des Steins
    el.style.left = rect.left + rect.width / 2 + "px";
    el.style.top = rect.top + rect.height / 2 + "px";
    el.style.color = color || "#fff";
    el.style.zIndex = "2000"; // Über allem anderen

    document.body.appendChild(el);

    // Animation (hochschweben und verblassen)
    el.animate(
      [
        { transform: "translate(-50%, -50%) translateY(0)", opacity: 1 },
        { transform: "translate(-50%, -50%) translateY(-40px)", opacity: 0 },
      ],
      {
        duration: 1000,
        easing: "ease-out",
      },
    );

    setTimeout(() => el.remove(), 1000);
  }

  renderDiamondMinigame(targetContainer?: HTMLElement | null): void {
    const container =
      targetContainer || document.getElementById("minigame-placeholder");
    // Fallback: Wenn kein Container übergeben wurde, such den richtigen im DOM
    const finalContainer =
      container || document.getElementById("mine-sub-content");

    if (!finalContainer) return;

    // Grid generieren falls leer
    if (!this.game.gameState.mineGrid || this.game.gameState.mineGrid.length === 0) {
      this.generateMineGrid();
    }

    // 1. Grundgerüst bauen (nur wenn nicht vorhanden)
    if (!document.getElementById("mine-interface-wrapper")) {
      finalContainer.innerHTML = `
                <div id="mine-interface-wrapper">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                        <div>
                            <h3 id="mine-title" style="margin:0; color:#009ffd;">Lade...</h3>
                            <small id="mine-subtitle" style="color:#aaa;">...</small>
                        </div>
                    </div>

                    <div class="tool-bar" style="display:flex; gap:10px; justify-content:center; margin-bottom:15px; background:rgba(0,0,0,0.2); padding:10px; border-radius:10px;">
                        <button id="tool-pickaxe" class="btn-tool" title="Standard">⛏️ <span id="qty-pickaxe">0</span></button>
                        <button id="tool-tnt" class="btn-tool" title="Sprengt 3x3">🧨 <span id="qty-tnt">0</span></button>
                        <button id="tool-drill" class="btn-tool" title="Bohrt Zeile">🔩 <span id="qty-drill">0</span></button>
                    </div>
                    
                    <div id="buy-picks-container" style="text-align:center; margin-bottom:10px; height:30px;">
                         <small style="color:#666;">Hacken regenerieren automatisch...</small>
                    </div>

                    <div class="mine-grid" id="mine-grid-area"></div>
                </div>
            `;

      // Listener binden
      document.getElementById("tool-pickaxe")!.onclick = () => {
        this.game.gameState.selectedTool = "pickaxe";
        this.updateMineVisuals();
      };
      document.getElementById("tool-tnt")!.onclick = () => {
        this.game.gameState.selectedTool = "tnt";
        this.updateMineVisuals();
      };
      document.getElementById("tool-drill")!.onclick = () => {
        this.game.gameState.selectedTool = "drill";
        this.updateMineVisuals();
      };
    }

    // 2. Steine rendern (WICHTIG: Auch prüfen ob Container leer ist!)
    const gridArea = document.getElementById("mine-grid-area");
    if (gridArea && gridArea.children.length === 0) {
      this.game.gameState.mineGrid.forEach((tile, index) => {
        const tileDiv = document.createElement("div");
        tileDiv.id = `mine-tile-${index}`;
        tileDiv.className = "mine-tile";
        // Hier wird der Inhalt (falls schon offen) sofort gesetzt
        if (tile.revealed) {
          tileDiv.className += " revealed";
          // Inhalt ermitteln
          let symbol = "";
          let cssClass = "";
          switch (tile.type) {
            case "stone":
              symbol = "🪨";
              cssClass = "loot-stone";
              break;
            case "diamond":
              symbol = "💎";
              cssClass = "loot-diamond";
              break;
            case "gold":
              symbol = "💰";
              cssClass = "loot-gold";
              break;
            case "treasure":
              symbol = "🎁";
              cssClass = "loot-diamond";
              break;
            case "passage":
              symbol = "🚪";
              cssClass = "loot-passage";
              break;
            case "secret_passage":
              symbol = "🕳️";
              cssClass = "loot-passage";
              break;
            case "tool_tnt":
              symbol = "🧨";
              break;
            case "tool_drill":
              symbol = "🔩";
              break;
            case "fossil":
              symbol = "🦖";
              cssClass = "loot-fossil";
              break;
            case "artifact":
              symbol = "🏺";
              break;
          }
          tileDiv.innerHTML = `<span class="${cssClass}">${symbol}</span>`;
        }

        tileDiv.onclick = () => this.handleMineClick(index);
        gridArea.appendChild(tileDiv);
      });
    }

    this.updateMineVisuals();
  }
  renderMineResearch(container: HTMLElement): void {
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
  renderDiamondShopContent(targetContainer: HTMLElement | null): void {
    const container = targetContainer;
    if (!container) return;
    const diamondDisplay = this.game.getById("shop-diamanten-anzeige");
    if (diamondDisplay)
      diamondDisplay.innerText = this.game.utils.formatNumber(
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

  /** Baut den aktuellen Tab (Labor/Shop) komplett neu auf, z. B. nach einem Kauf. */
  refreshMineTab(): void {
    const contentDiv = document.getElementById("mine-sub-content");
    if (contentDiv) contentDiv.innerHTML = "";
    this.renderDiamondMineContent();
  }

  switchMineTab(tabName: string): void {
    this.game.diamondMineView = tabName;
    // Inhalt leeren erzwingt Neu-Render des Inhalts beim nächsten Update
    const contentDiv = document.getElementById("mine-sub-content");
    if (contentDiv) contentDiv.innerHTML = "";

    // Sofort rendern damit es sich schnell anfühlt
    this.renderDiamondMineContent();
  }







  renderMuseum(targetContainer: HTMLElement | null = null): void {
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
  updateDiamondMineStatus(): void {
    const mineUpgradePurchased = this.game.gameState.diamondMineUnlocked;
    const mineButton = this.game.getById("open_diamond_mine_button");
    if (mineButton) {
      mineButton.style.display = mineUpgradePurchased ? "block" : "none";
    }
    if (mineUpgradePurchased) {
      this.renderDiamondMineContent();
    }
  }

  buyDiamondShopUpgrade(id: number): void {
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
