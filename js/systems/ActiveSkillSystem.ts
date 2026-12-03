// js/systems/ActiveSkillSystem.ts – Aktive Skills

import type { SmileyGame } from "../SG";
import type { SkillKey } from "../types";

export class ActiveSkillSystem {
  game: SmileyGame;
  /** Laufende Skill-/Cooldown-Timer (damit sie sich zurücksetzen lassen) */
  private timers = new Set<ReturnType<typeof setInterval>>();

  constructor(game: SmileyGame) {
    this.game = game;
  }

  private track(timer: ReturnType<typeof setInterval>) {
    this.timers.add(timer);
    return timer;
  }

  private stopTimer(timer: ReturnType<typeof setInterval>) {
    clearInterval(timer);
    this.timers.delete(timer);
  }

  /** Setzt alle Skills sofort auf "bereit" (Gem "System-Reboot"). */
  resetAllSkills(): void {
    this.timers.forEach((t) => clearInterval(t));
    this.timers.clear();
    (Object.keys(this.game.gameState.skills) as SkillKey[]).forEach((key) => {
      const skill = this.game.gameState.skills[key];
      skill.active = false;
      skill.cooldown = false;
      skill.readyAt = 0;
    });
    this.restoreCooldowns();
    this.game.applyAllBoni();
    this.game.updateUI();
  }

  /** Hängt die Klick-Handler an die Skill-Buttons (die HTML-Buttons haben kein onclick). */
  setupButtons() {
    (Object.keys(this.game.gameState.skills) as SkillKey[]).forEach((key) => {
      const btn = this.game.getById(`btn-skill-${key}`);
      if (btn) btn.addEventListener("click", () => this.useSkill(key));
    });
  }

  useSkill(skillKey: SkillKey): void {
    const skill = this.game.gameState.skills[skillKey];
    if (!skill || skill.active || skill.cooldown) return;

    // --- NEU: Sicherheitsspeicherung (Anti-Cheat) ---
    // Wir speichern den exakten Zeitpunkt, wann der Skill wieder bereit ist.
    // Artefakt "Mana Kristall" verkürzt den Cooldown
    const cooldownTime = Math.floor(
      skill.cooldownTime *
        (1 - Math.min(0.9, this.game.gameState.artifactCooldownRed ?? 0)),
    );
    skill.readyAt = Date.now() + skill.duration + cooldownTime;
    this.game.saveSystem.save();
    // ------------------------------------------------

    const btn = this.game.getById(`btn-skill-${skillKey}`) as HTMLButtonElement | null;
    const timerText = this.game.getById(`timer-${skillKey}`);

    // --- AKTIVIERUNG ---
    skill.active = true;
    if (btn) {
      btn.classList.remove("ready");
      btn.classList.add("is-active");
    }

    this.handleImmediateSkillEffects(skillKey);
    this.game.applyAllBoni();
    this.game.updateUI();

    let timeLeft = Math.ceil(skill.duration / 1000);
    if (timerText) timerText.innerText = timeLeft + "s";

    const activeInterval = this.track(setInterval(() => {
      timeLeft--;
      if (timerText) timerText.innerText = timeLeft + "s";

      if (timeLeft <= 0) {
        this.stopTimer(activeInterval);

        // --- COOLDOWN START ---
        skill.active = false;
        skill.cooldown = true;
        if (btn) {
          btn.classList.remove("is-active");
          btn.disabled = true;
        }

        this.game.applyAllBoni();
        this.game.updateUI();
        this.startCooldownLogic(skillKey, cooldownTime);
      }
    }, 1000));
  }

  startCooldownLogic(skillKey: SkillKey, cooldownTime: number): void {
    const timerText = this.game.getById(`timer-${skillKey}`);
    const bar = this.game.getById(`cooldown-${skillKey}`);
    const btn = this.game.getById(`btn-skill-${skillKey}`) as HTMLButtonElement | null;

    let cdLeft = Math.ceil(cooldownTime / 1000);
    if (timerText) timerText.innerText = cdLeft + "s";

    const cdInterval = this.track(setInterval(() => {
      cdLeft--;
      if (timerText) timerText.innerText = cdLeft + "s";

      let progress = (cdLeft / (cooldownTime / 1000)) * 100;
      if (bar) bar.style.width = progress + "%";

      if (cdLeft <= 0) {
        this.stopTimer(cdInterval);
        this.game.gameState.skills[skillKey].cooldown = false;
        if (btn) {
          btn.disabled = false;
          btn.classList.add("ready"); // Wieder Blau machen
        }
        if (timerText) timerText.innerText = "BEREIT";
        if (bar) bar.style.width = "0%";
        this.game.showNotification(
          `⭐ ${skillKey.toUpperCase()} wieder einsatzbereit!`,
          "success",
        );
      }
    }, 1000));
  }

  handleImmediateSkillEffects(skillKey: SkillKey): void {
    if (skillKey === "goldRush") {
      const gain = this.game.gameState.totalSPS * 60 * 15;
      this.game.addSmileys(gain);
    }
    if (skillKey === "diamondPulse") {
      const dGain = (this.game.gameState.buildingCounts[8] || 0) * 5 + 10;
      this.game.gameState.diamanten += dGain;
    }
  }

  // Prüft, ob Skills basierend auf Resets freigeschaltet sind
  checkSkillUnlocks() {
    const resets = this.game.gameState.prestigeResets || 0;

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
      const btn = this.game.getById(`btn-skill-${skillKey}`) as HTMLButtonElement | null;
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
  restoreCooldowns() {
    const now = Date.now();
    (Object.keys(this.game.gameState.skills) as SkillKey[]).forEach((key) => {
      const skill = this.game.gameState.skills[key];

      if (skill.readyAt && skill.readyAt > now) {
        // Cooldown läuft noch
        const remaining = skill.readyAt - now;
        skill.cooldown = true;
        skill.active = false;

        const btn = this.game.getById(`btn-skill-${key}`) as HTMLButtonElement | null;
        const timerText = this.game.getById(`timer-${key}`);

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
        const btn = this.game.getById(`btn-skill-${key}`) as HTMLButtonElement | null;
        const timerText = this.game.getById(`timer-${key}`);

        if (btn) {
          btn.disabled = false;
          btn.classList.add("ready");
        }
        if (timerText) timerText.innerText = "BEREIT";
      }
    });
  }
}
