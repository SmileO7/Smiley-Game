// js/systems/UISystem.ts

import { formatDuration, formatNumber } from "../core/format";
import { prestigeForecast, prestigeThreshold } from "../systems/prestige/economy";
import type { SmileyGame } from "../core/SG";

export class UISystem {
  game: SmileyGame;

  constructor(game: SmileyGame) {
    this.game = game;
  }

  updateUI() {
    document.title = `${formatNumber(this.game.gameState.aktuelle_smileys)} Smileys - Idle Game`;

    this.game.computeTotalSPS();

    const diamantenEl = this.game.getById("diamanten_anzeige");
    if (diamantenEl)
      diamantenEl.innerText = formatNumber(this.game.gameState.diamanten);

    const aktuelleSmileysEl = this.game.getById("aktuelle_smileys");
    if (aktuelleSmileysEl)
      aktuelleSmileysEl.innerText = formatNumber(
        this.game.gameState.aktuelle_smileys,
      );

    // Klick-Werte berechnen
    const totalClickPower = this.game.getClickStrength();

    const smileysProKlickEl = this.game.getById("smileys_pro_klick_anzeige");
    if (smileysProKlickEl) {
      smileysProKlickEl.innerText = formatNumber(totalClickPower);
    }

    const smileysProSekundeEl = this.game.getById("smileys_pro_sekunde_anzeige");
    if (smileysProSekundeEl)
      smileysProSekundeEl.innerText = formatNumber(
        this.game.gameState.totalSPS,
      );

    const smileysProMinuteEl = this.game.getById("smileys_pro_minute_anzeige");
    if (smileysProMinuteEl)
      smileysProMinuteEl.innerText = formatNumber(
        this.game.gameState.totalSPS * 60,
      );

    // Aktive Crit-Werte (Crit-Sturm = jeder Klick ein Crit)
    const critStorm = this.game.gameState.skills.critStorm?.active;
    const critChance = critStorm ? 1 : Math.min(1, this.game.gameState.critChance);
    const critMult = this.game.gameState.critDamageMult;

    // === Click-Werte Box aktualisieren ===
    const clickDamageEl = this.game.getById("click_damage_anzeige");
    if (clickDamageEl) {
      // Durchschnitt pro Klick mit aktueller Combo und Crit-Chance
      const avgDamage =
        totalClickPower * this.game.comboMulti * (1 + critChance * (critMult - 1));
      clickDamageEl.innerText = formatNumber(avgDamage);
    }

    const critChanceEl = this.game.getById("crit_chance_anzeige");
    if (critChanceEl) critChanceEl.innerText = (critChance * 100).toFixed(1);
    const critDamageEl = this.game.getById("crit_damage_anzeige");
    if (critDamageEl) critDamageEl.innerText = String(critMult);

    this.game.updateBuildingUI();
    this.game.checkFeatureUnlocks();

    const klickMultiDisplay = this.game.getById("klick_multiplikator_anzeige");
    if (klickMultiDisplay) {
      klickMultiDisplay.innerText = this.game.comboMulti.toFixed(2);
    }

    const globalMultiDisplay = this.game.getById("globaler_multiplikator_anzeige");
    if (globalMultiDisplay) {
      // Aktiver Gesamtfaktor inkl. laufender Skills und Zufalls-Buffs
      const tempF = this.game.mechanicalc.getTemporarySpsMultiplier();
      globalMultiDisplay.innerText = `x${(this.game.gameState.globalerPrestigeMultiplikator * tempF).toFixed(2)}`;
      const pF =
        1 +
          this.game.gameState.gesamt_prestige_punkte *
            this.game.mechanicalc.getPointEfficiency() || 1;
      const rF =
        1 + this.game.gameState.prestigeResets * this.game.gameState.prestigeResetBonus ||
        1;
      const uF = this.game.gameState.globalSPSMultiplier || 1;
      const gF = 1 + this.game.gameState.guildSPSMultiplier || 1;
      globalMultiDisplay.title = `Prestige: x${pF.toFixed(2)} | Resets: x${rF.toFixed(2)} | Upgrades: x${uF.toFixed(2)} | Gilden: x${gF.toFixed(2)} | Skills/Events: x${tempF.toFixed(2)}`;
    }

    const lifetime = this.game.gameState.lifetime_smileys || 0;
    const pointsToGain = this.game.calculatePrestigeGain();
    const currentTotalLevel =
      (this.game.gameState.gesamt_prestige_punkte || 0) + pointsToGain;
    const nextLevelTarget = currentTotalLevel + 1;
    const smileysForNext = prestigeThreshold(nextLevelTarget);
    const smileysForCurrent = prestigeThreshold(nextLevelTarget - 1);
    const progressInLevel = lifetime - smileysForCurrent;
    const totalNeededForLevel = smileysForNext - smileysForCurrent;

    let percentage = 0;
    if (totalNeededForLevel > 0)
      percentage = (progressInLevel / totalNeededForLevel) * 100;
    percentage = Math.max(0, Math.min(100, percentage));

    const bar = this.game.getById("prestige-progress-bar");
    const textNext = this.game.getById("next-prestige-threshold");
    const textPercent = this.game.getById("prestige-percent-text");

    if (bar) bar.style.width = percentage + "%";
    if (textNext) textNext.innerText = formatNumber(smileysForNext);

    if (textPercent) {
      if (pointsToGain > 0) {
        textPercent.innerText = `+${pointsToGain} Punkte!`;
        textPercent.style.color = "#00ff00";
        textPercent.style.textShadow = "0 0 5px rgba(0, 255, 0, 0.5)";
      } else {
        textPercent.innerText = percentage.toFixed(2) + "%";
        textPercent.style.color = "#ffffff";
        textPercent.style.textShadow = "none";
      }
    }

    // Prognose unter dem Fortschrittsbalken (Einkommen ohne Klicks)
    const forecastEl = this.game.getById("prestige-forecast");
    if (forecastEl) {
      const f = prestigeForecast(lifetime, currentTotalLevel, this.game.gameState.totalSPS);
      const rate =
        f.pointsPerHour >= 1
          ? `${formatNumber(f.pointsPerHour)} Punkte/Std`
          : f.pointsPerDay >= 1
            ? `${formatNumber(f.pointsPerDay)} Punkte/Tag`
            : "weniger als 1 Punkt/Tag";
      forecastEl.textContent =
        pointsToGain > 0
          ? "Prestige bereit"
          : `Nächster Punkt ${formatDuration(f.secondsToNext)} · ${rate}`;
      forecastEl.title = "Prognose bei gleichbleibendem Einkommen (ohne Klicks)";
    }

    const prestigeView = document.getElementById("view-prestige");
    if (prestigeView && prestigeView.classList.contains("active")) {
      this.game.updatePrestigeUIView();
    }

    this.game.updatePetButtons();
    this.game.updateDiamondMineStatus();

    const mineModal = this.game.getById("diamond-mine-modal");
    if (mineModal && mineModal.style.display === "flex") {
      this.game.mineSystem.renderDiamondMineContent();
    }

    this.game.updateGuildsButton();
    const guildsModal = this.game.getById("guilds-modal");
    if (guildsModal && guildsModal.style.display === "flex") {
      if (
        this.game.guildSystem.guildView === "quests" ||
        (this.game.guildSystem.guildView === "boss" &&
          this.game.gameState.guildBossFighting)
      ) {
        this.game.renderGuildsContent();
      }
    }
    this.game.activeSkillSystem.checkSkillUnlocks();
    this.game.updateGlobalUpgradeUI();
    this.renderBuffs();

    const comboEl = document.getElementById("combo-display");
    const comboVal = document.getElementById("combo-value");

    if (comboEl && comboVal) {
      if (this.game.comboCount >= 5) {
        comboEl.classList.add("active");
        comboVal.innerText = `x${this.game.comboMulti.toFixed(2)}`;
      } else {
        comboEl.classList.remove("active");
      }
    }
  }

  showNotification(message: string, type = "info"): void {
    // Wir prüfen zuerst, ob der Spieler Popups deaktiviert hat.
    // Wenn settingsToasts 'false' ist, brechen wir sofort ab.
    if (this.game.settingsToasts === false) return;

    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = "toast";
    if (type === "success") toast.style.borderLeftColor = "#4CAF50";
    if (type === "error") toast.style.borderLeftColor = "#f44336";

    toast.innerText = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add("show");
    });

    setTimeout(() => {
      toast.classList.remove("show");
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3000);
  }

  // ==========================================
  // 🛡️ BUFFS ANZEIGE
  // ==========================================
  renderBuffs() {
    // Erst prüfen, ob was abgelaufen ist
    if (this.game.randomEventSystem.checkBuffExpiration()) {
      this.game.saveSystem.save(); // Speichern, wenn Buff endet
    }

    const container = document.getElementById("buffs-container");
    if (!container) return;

    // Wir nutzen einen String-Builder statt innerHTML='', um unnötige Layout-Reflows zu minimieren,
    // aber das Entfernen der CSS-Animation ist der wichtigste Schritt gegen das Flackern.
    let html = "";
    const now = Date.now();

    // 1. RNG SPS Effekte
    const spsMult = this.game.gameState.activeBuffs.spsMultiplier;
    const spsEnd = this.game.gameState.activeBuffs.spsEndTime;

    if (spsMult !== 1 && spsEnd) {
      const secondsLeft = Math.ceil((spsEnd - now) / 1000);
      if (secondsLeft > 0) {
        if (spsMult > 1) {
          html += this.getBadgeHtml(
            "⚡ Rausch",
            `x${spsMult} (${secondsLeft}s)`,
            "good",
          );
        } else {
          html += this.getBadgeHtml(
            "🐌 Drosselung",
            `x${spsMult} (${secondsLeft}s)`,
            "bad",
          );
        }
      }
    }

    // 2. RNG Kosten Effekte
    const costMult = this.game.gameState.activeBuffs.costMultiplier;
    const costEnd = this.game.gameState.activeBuffs.costEndTime;

    if (costMult !== 1 && costEnd) {
      const secondsLeft = Math.ceil((costEnd - now) / 1000);
      if (secondsLeft > 0) {
        if (costMult < 1) {
          html += this.getBadgeHtml(
            "📉 Rabatt",
            `-${Math.round((1 - costMult) * 100)}% (${secondsLeft}s)`,
            "good",
          );
        } else {
          html += this.getBadgeHtml(
            "💸 Inflation",
            `+${Math.round((costMult - 1) * 100)}% (${secondsLeft}s)`,
            "bad",
          );
        }
      }
    }

    // 3. Aktive Skills (Diese haben eigene Timer Logic, wir zeigen sie nur als Status)
    if (this.game.gameState.skills) {
      Object.entries(this.game.gameState.skills).forEach(([key, skill]) => {
        if (skill.active) {
          // Restzeit berechnen (Trick: readyAt - cooldown = ende der active phase)
          let timeLeft = "?";
          if (skill.readyAt) {
            const endActive = skill.readyAt - skill.cooldownTime;
            const s = Math.ceil((endActive - now) / 1000);
            if (s > 0) timeLeft = s + "s";
          }
          const name = key.charAt(0).toUpperCase() + key.slice(1);
          html += this.getBadgeHtml("★ " + name, timeLeft, "good");
        }
      });
    }

    // 4. God Mode
    if (this.game.gameState.godModeMultiplier > 1) {
      html += this.getBadgeHtml(
        "👼 GOD MODE",
        `x${this.game.gameState.godModeMultiplier}`,
        "good",
      );
    }

    container.innerHTML = html;
  }

  // Kleiner Helfer für sauberen HTML Code
  getBadgeHtml(title: string, value: string, type: string): string {
    return `
        <div class="buff-badge ${type}">
            <span>${title}</span> 
            <small style="opacity:0.8; margin-left:6px; font-family:monospace; font-size:0.9em;">${value}</small>
        </div>`;
  }
}
