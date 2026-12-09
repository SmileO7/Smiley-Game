// js/systems/ClickSystem.ts

import { formatNumber } from "../../core/format";
import { compressPrestigeMultiplier } from "../prestige/economy";
import { globalUpgrades } from "../../data";
import type { SmileyGame } from "../../core/SG";

export class ClickSystem {
  game: SmileyGame;

  constructor(game: SmileyGame) {
    this.game = game;
  }

  klickeSmiley(e?: MouseEvent | null): void {
    // --- 1. COMBO LOGIK & PRESTIGE CHECKS ---
    let maxCombo = 3.0;
    let comboTime = 2000;
    const comboGain = 1; // 1 Klick = 1 Combo-Punkt

    // Combo-Upgrades aus der Forschung (Typ combo_time / combo_max)
    globalUpgrades.forEach((upgrade) => {
      if (!this.game.gameState.researchStatus[upgrade.id]) return;
      if (upgrade.type === "combo_time") comboTime = upgrade.value;
      if (upgrade.type === "combo_max") maxCombo = upgrade.value;
    });

    this.game.comboCount += comboGain;
    this.game.comboMulti = Math.min(maxCombo, 1 + Math.sqrt(this.game.comboCount) * 0.15);

    // Combo-Reset Timer
    clearTimeout(this.game.comboTimer);
    this.game.comboTimer = setTimeout(() => {
      this.game.comboCount = 0;
      this.game.comboMulti = 1.0;
      this.game.updateUI();
    }, comboTime);

    // --- 2. BERECHNUNG ---
    const baseClick = this.getClickStrength();

    let damage = baseClick * this.game.comboMulti;
    let isCrit = false;

    // Crit Check
    if (
      this.game.gameState.skills &&
      this.game.gameState.skills.critStorm &&
      this.game.gameState.skills.critStorm.active
    ) {
      isCrit = true;
      damage *= this.game.gameState.critDamageMult;
    } else if (
      this.game.gameState.critChance > 0 &&
      Math.random() < this.game.gameState.critChance
    ) {
      damage *= this.game.gameState.critDamageMult;
      isCrit = true;
    }

    // --- 3. GUTSCHRIFT ---
    this.game.addSmileys(damage);
    this.game.gameState.totalClicksLifetime++;
    this.game.playClickSound();

    // ====================================================
    // 👾 GLITCH DROP CHANCE (Corrupted Smileys)
    // ====================================================
    // 0.2% Chance (1 zu 500) bei jedem Klick
    if (Math.random() < 0.002) {
      this.game.gameState.gems = (this.game.gameState.gems || 0) + 1;

      // Kleines visuelles Feedback
      if (e) {
        // Zeigt "+1 👾" in Neon-Lila an der Mausposition
        this.spawnFloatingText(e, 1, "glitch", "+1 👾");
      }
      this.game.showNotification(
        "SYSTEM GLITCH! Corrupted Smiley gefunden.",
        "success",
      );
    }
    // ====================================================

    // --- 4. ANIMATIONEN & EFFEKTE ---
    if (e) {
      this.animateSmiley();
      this.createClickParticles(e);
      let text = formatNumber(damage);
      this.showClickEffect(e, text, isCrit ? "crit" : "normal");
      if (isCrit) this.triggerShake("smiley_button");
    }

    this.game.checkAchievements();
    this.game.updateUI();
  }

  createClickParticles(e: MouseEvent): void {
    // Deine Branding-Farben: Rot (#6b0504), Hellblau (#009ffd), Dunkelblau (#011638)
    const colors = ["#6b0504", "#009ffd", "#011638", "#ffffff"];
    const particleCount = 6; // Anzahl der Teilchen pro Klick

    for (let i = 0; i < particleCount; i++) {
      const p = document.createElement("div");
      p.className = "click-particle";

      // Zufälliges Icon (Punkt, kleiner Smiley oder Stern)
      const icons = ["•", "😊", "✨"];
      p.innerText = icons[Math.floor(Math.random() * icons.length)];

      // Zufällige Flugrichtung berechnen
      const angle = Math.random() * Math.PI * 2;
      const dist = 40 + Math.random() * 80;
      const tx = Math.cos(angle) * dist + "px";
      const ty = Math.sin(angle) * dist + "px";

      // CSS Variablen setzen
      p.style.setProperty("--tw-x", tx);
      p.style.setProperty("--tw-y", ty);

      // Startposition am Mauszeiger
      p.style.left = e.clientX + "px";
      p.style.top = e.clientY + "px";
      p.style.color = colors[Math.floor(Math.random() * colors.length)];

      document.body.appendChild(p);

      // Nach der Animation löschen
      setTimeout(() => p.remove(), 800);
    }
  }

  getClickStrength() {
    let strength =
      this.game.gameState.klickKraft * this.game.gameState.klickKraftMultiplier;
    const prestigeEffects = this.game.calculatePrestigeEffects();

    if (prestigeEffects) {
      strength *= compressPrestigeMultiplier(prestigeEffects.clickMultiplier);
    }
    if (this.game.gameState.globalerPrestigeMultiplikator > 1) {
      strength *= this.game.gameState.globalerPrestigeMultiplikator;
    }

    // (godModeMultiplier steckt schon in globalerPrestigeMultiplikator)

    // --- SKILL BOOSTS FÜR KLICKS ---
    if (this.game.gameState.skills && this.game.gameState.skills.frenzy.active) {
      strength *= 5;
    }

    if (this.game.gameState.skills && this.game.gameState.skills.shards.active) {
      strength += this.game.gameState.totalSPS * 0.2;
    }

    if (this.game.gameState.clickSPSRatio > 0) {
      strength += this.game.gameState.totalSPS * this.game.gameState.clickSPSRatio;
    }

    // --- Hype-Train (Building Synergy) ---
    // ID 17: Je mehr Gebäude, desto stärker der Klick
    if (prestigeEffects.buildingSynergy > 0) {
      const totalBuildings = this.game.gameState.buildingCounts.reduce(
        (a, b) => a + b,
        0,
      );
      const synergyMult = 1 + totalBuildings * prestigeEffects.buildingSynergy;
      strength *= synergyMult;
    }

    return Math.floor(strength);
  }

  showClickEffect(event: MouseEvent, amount: string, type = "normal"): void {
    const effect = document.createElement("div");
    effect.className = "click-effect";
    if (type === "crit") {
      effect.classList.add("crit-style");
      effect.innerText = "💥 " + amount;
    } else {
      effect.innerText = "+" + amount;
    }
    effect.style.left = `${event.clientX}px`;
    effect.style.top = `${event.clientY}px`;
    document.body.appendChild(effect);
    setTimeout(() => effect.remove(), 1000);
  }

  animateSmiley() {
    const smiley = this.game.getById("smiley_button");
    if (smiley) {
      smiley.classList.add("anim-squish");
      setTimeout(() => {
        smiley.classList.remove("anim-squish");
      }, 100);
    }
  }

  spawnFloatingText(
    event: MouseEvent | null,
    amount: number,
    type = "normal",
    label?: string,
  ): void {
    let x = event ? event.clientX : window.innerWidth / 2;
    let y = event ? event.clientY : window.innerHeight / 2;
    const randomX = (Math.random() - 0.5) * 40;
    const randomY = (Math.random() - 0.5) * 40;
    const el = document.createElement("div");
    el.className = `floating-text ${type}`;
    if (label) {
      el.innerText = label;
    } else if (type === "boss-damage") {
      el.innerText = `-${formatNumber(amount)}`;
    } else {
      el.innerText = `+${formatNumber(amount)}`;
    }
    el.style.left = `${x + randomX}px`;
    el.style.top = `${y + randomY}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  triggerShake(elementId: string): void {
    const el = this.game.getById(elementId);
    if (!el) return;

    el.classList.remove("shake-effect");
    el.classList.remove("boss-hit-effect");
    void el.offsetWidth;

    if (elementId === "guilds-content") {
      el.classList.add("boss-hit-effect");
    } else {
      el.classList.add("shake-effect");
    }

    setTimeout(() => {
      if (el) {
        el.classList.remove("shake-effect");
        el.classList.remove("boss-hit-effect");
      }
    }, 300);
  }
}
