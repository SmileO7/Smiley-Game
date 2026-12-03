// js/game/activeSkills.js – Aktive Skills
// Methoden von SmileyGame (siehe applyMixin in SG.ts).

import type { SmileyGame } from "../SG";
import type { SkillKey } from "../types";

export class ActiveSkillsMixin {
  useSkill(this: SmileyGame, skillKey: SkillKey): void {
    const skill = this.gameState.skills[skillKey];
    if (!skill || skill.active || skill.cooldown) return;

    // --- NEU: Sicherheitsspeicherung (Anti-Cheat) ---
    // Wir speichern den exakten Zeitpunkt, wann der Skill wieder bereit ist.
    skill.readyAt = Date.now() + skill.duration + skill.cooldownTime;
    this.saveSystem.save();
    // ------------------------------------------------

    const btn = this.getById(`btn-skill-${skillKey}`) as HTMLButtonElement | null;
    const timerText = this.getById(`timer-${skillKey}`);

    // --- AKTIVIERUNG ---
    skill.active = true;
    if (btn) {
      btn.classList.remove("ready");
      btn.classList.add("is-active");
    }

    this.handleImmediateSkillEffects(skillKey);
    this.applyAllBoni();
    this.updateUI();

    let timeLeft = Math.ceil(skill.duration / 1000);
    if (timerText) timerText.innerText = timeLeft + "s";

    const activeInterval = setInterval(() => {
      timeLeft--;
      if (timerText) timerText.innerText = timeLeft + "s";

      if (timeLeft <= 0) {
        clearInterval(activeInterval);

        // --- COOLDOWN START ---
        skill.active = false;
        skill.cooldown = true;
        if (btn) {
          btn.classList.remove("is-active");
          btn.disabled = true;
        }

        this.applyAllBoni();
        this.updateUI();
        this.startCooldownLogic(skillKey, skill.cooldownTime);
      }
    }, 1000);
  }

  startCooldownLogic(this: SmileyGame, skillKey: SkillKey, cooldownTime: number): void {
    const timerText = this.getById(`timer-${skillKey}`);
    const bar = this.getById(`cooldown-${skillKey}`);
    const btn = this.getById(`btn-skill-${skillKey}`) as HTMLButtonElement | null;

    let cdLeft = Math.ceil(cooldownTime / 1000);
    if (timerText) timerText.innerText = cdLeft + "s";

    const cdInterval = setInterval(() => {
      cdLeft--;
      if (timerText) timerText.innerText = cdLeft + "s";

      let progress = (cdLeft / (cooldownTime / 1000)) * 100;
      if (bar) bar.style.width = progress + "%";

      if (cdLeft <= 0) {
        clearInterval(cdInterval);
        this.gameState.skills[skillKey].cooldown = false;
        if (btn) {
          btn.disabled = false;
          btn.classList.add("ready"); // Wieder Blau machen
        }
        if (timerText) timerText.innerText = "BEREIT";
        if (bar) bar.style.width = "0%";
        this.showNotification(
          `⭐ ${skillKey.toUpperCase()} wieder einsatzbereit!`,
          "success",
        );
      }
    }, 1000);
  }

  handleImmediateSkillEffects(this: SmileyGame, skillKey: SkillKey): void {
    if (skillKey === "goldRush") {
      const gain = this.gameState.totalSPS * 60 * 15;
      this.addSmileys(gain);
    }
    if (skillKey === "diamondPulse") {
      const dGain = (this.gameState.buildingCounts[8] || 0) * 5 + 10;
      this.gameState.diamanten += dGain;
    }
  }

  // Prüft, ob Skills basierend auf Resets freigeschaltet sind
  checkSkillUnlocks(this: SmileyGame) {
    const resets = this.gameState.prestigeResets || 0;

    // Liste: Welcher Skill braucht wie viele Resets?
    const unlockMap: Record<SkillKey, number> = {
      frenzy: 1,
      overdrive: 2,
      critStorm: 3,
      goldRush: 5,
      diamondPulse: 7,
      efficiency: 10,
      shards: 15,
      hyperMinute: 20,
    };

    (Object.keys(unlockMap) as SkillKey[]).forEach((skillKey) => {
      const btn = this.getById(`btn-skill-${skillKey}`) as HTMLButtonElement | null;
      const container = btn ? btn.parentElement : null;

      if (container) {
        if (resets >= unlockMap[skillKey]) {
          container.style.opacity = "1";
          container.style.pointerEvents = "auto";
          if (btn) btn.title = btn.title.replace("Gesperrt! ", ""); // Titel säubern
        } else {
          container.style.opacity = "0.3";
          container.style.pointerEvents = "none";
          // Hinweis im Tooltip, warum es gesperrt ist
          if (btn && !btn.title.startsWith("Gesperrt")) {
            btn.title =
              `Gesperrt! Benötigt Prestige Level ${unlockMap[skillKey]} - ` +
              btn.title;
          }
        }
      }
    });
  }

  // Stellt Cooldowns nach dem Neuladen der Seite wieder her
  restoreCooldowns(this: SmileyGame) {
    const now = Date.now();
    (Object.keys(this.gameState.skills) as SkillKey[]).forEach((key) => {
      const skill = this.gameState.skills[key];

      if (skill.readyAt && skill.readyAt > now) {
        // Cooldown läuft noch
        const remaining = skill.readyAt - now;
        skill.cooldown = true;
        skill.active = false;

        const btn = this.getById(`btn-skill-${key}`) as HTMLButtonElement | null;
        const timerText = this.getById(`timer-${key}`);

        if (btn) {
          btn.disabled = true;
          btn.classList.remove("is-active", "ready");
        }
        // Starte den visuellen Timer genau dort, wo er aufgehört hat
        this.startCooldownLogic(key, remaining);
      } else {
        // Skill ist bereit
        skill.cooldown = false;
        skill.active = false;
        const btn = this.getById(`btn-skill-${key}`) as HTMLButtonElement | null;
        const timerText = this.getById(`timer-${key}`);

        if (btn) {
          btn.disabled = false;
          btn.classList.add("ready");
        }
        if (timerText) timerText.innerText = "BEREIT";
      }
    });
  }
}
