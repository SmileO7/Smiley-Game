// js/systems/guild/boss.ts – Gilden-Boss
// Methoden von GuildSystem (siehe applyMixin).

import { toGuildKey } from "../../cloud/text";
import type { GuildSystem } from "../GuildSystem";

export class GuildBossMixin {
  /** Boss-HP einer Stufe (gilt für den echten Kampf und die Anzeige in der Lobby). */
  getBossMaxHp(this: GuildSystem, level: number): number {
    return Math.floor(1000000000 * Math.pow(3.0, level - 1));
  }

  startGuildBoss(this: GuildSystem) {
    if (typeof firebase === "undefined" || !this.game.gameState.guildName)
      return;
    const state = this.game.gameState;
    if (
      state.guildBossFighting ||
      !state.guildName ||
      typeof firebase === "undefined"
    )
      return;

    const safeGuildName = toGuildKey(state.guildName);
    const bossRef = firebase.database().ref(`guilds/${safeGuildName}/boss`);

    const level = state.guildBossLevel || 1;
    const hp = this.getBossMaxHp(level);

    // Wir informieren den Server: "Der Bosskampf hat JETZT begonnen!"
    bossRef
      .update({
        hp: hp,
        maxHp: hp,
        level: level,
        isFighting: true,
        startTime: firebase.database.ServerValue.TIMESTAMP,
      })
      .then(() => {
        this.game.showNotification(
          "⚔️ Boss-Raid gestartet! Alle Mann Angriff!",
          "success",
        );
      });

    // Lokaler Timer für das flüssige UI (zählt einfach die Sekunden runter)
    if (this.game.bossInterval) clearInterval(this.game.bossInterval);
    this.game.bossInterval = setInterval(() => {
      if (!state.guildBossFighting) {
        clearInterval(this.game.bossInterval);
        return;
      }

      state.guildBossTimer -= 1;
      const timerDisplay = this.game.getById("boss-timer-display");
      if (timerDisplay)
        timerDisplay.innerText = Math.max(0, state.guildBossTimer) + "s";

      if (state.guildBossTimer <= 0) {
        this.endGuildBoss(false);
      }
    }, 1000);
    this.game.chatSystem.sendGuildSystemMessage(
      `${state.playerName} hat den Gilden-Boss (Lv. ${level}) herausgefordert! ⚔️`,
    );
  }

  clickGuildBoss(this: GuildSystem, e: MouseEvent | null): void {
    if (typeof firebase === "undefined" || !this.game.gameState.guildName)
      return;
    const state = this.game.gameState;
    if (!state.guildBossFighting || !state.guildName) return;

    const bossIcon = document.getElementById("guild-boss-clicker");

    // --- SCHADEN BERECHNEN ---
    let rawClick = this.game.getClickStrength();
    let damage = Math.ceil(rawClick * 0.0001);
    let mercBonus = 0;
    if (state.guildMercenaries) {
      state.guildMercenaries.forEach((merc) => {
        if (merc.status === "idle") mercBonus += merc.level * 0.001 * rawClick;
      });
    }
    damage += mercBonus;
    if (damage < 1) damage = 1;

    let isCrit = false;
    if (state.critChance > 0 && Math.random() < state.critChance) {
      damage *= state.critDamageMult;
      isCrit = true;
    }

    // --- VISUELLE EFFEKTE ---
    if (bossIcon) {
      // Alte Klassen entfernen, um Animation neu zu triggern
      bossIcon.classList.remove("boss-hit-shake", "boss-crit-shake");
      void bossIcon.offsetWidth; // Trigger Reflow
      bossIcon.classList.add(isCrit ? "boss-crit-shake" : "boss-hit-shake");
    }

    // Floating Text (Nutzt Gildenfarben: Gold für Crit, Rot für Normal)
    if (e) {
      this.game.spawnFloatingText(
        e,
        damage,
        isCrit ? "boss-damage crit" : "boss-damage",
      );
    }

    // --- SERVER SYNC ---
    const safeGuildName = toGuildKey(state.guildName);
    const bossHpRef = firebase
      .database()
      .ref(`guilds/${safeGuildName}/boss/hp`);

    bossHpRef
      .transaction((currentHp: number | null) => {
        if (currentHp === null) return currentHp;
        const newHp = currentHp - damage;
        return newHp < 0 ? 0 : newHp;
      })
      .then((result) => {
        if (result.committed) {
          const finalHp = result.snapshot.val();
          state.guildBossHP = finalHp;
          this.updateBossUI();
          if (finalHp <= 0) this.endGuildBoss(true);
        }
      });
  }

  endGuildBoss(this: GuildSystem, victory: boolean): void {
    if (typeof firebase === "undefined" || !this.game.gameState.guildName)
      return;
    const state = this.game.gameState;
    if (!state.guildBossFighting || !state.guildName) return;

    clearInterval(this.game.bossInterval);
    state.guildBossFighting = false;

    const safeGuildName = toGuildKey(state.guildName);
    const bossRef = firebase.database().ref(`guilds/${safeGuildName}/boss`);

    if (victory) {
      const reward = state.guildBossLevel * 10;
      state.diamanten += reward;

      // Dem Server sagen, dass der Boss tot ist, das Level steigt und der Cooldown beginnt
      bossRef.update({
        isFighting: false,
        level: state.guildBossLevel + 1,
        lastDefeatTime: firebase.database.ServerValue.TIMESTAMP,
      });

      this.game.chatSystem.sendGuildSystemMessage(
        `🏆 DER BOSS WURDE BESIEGT! Die Gilde feiert einen glorreichen Sieg!`,
      );
    } else {
      // Dem Server sagen, dass die Zeit um ist
      bossRef.update({
        isFighting: false,
      });
      this.game.chatSystem.sendGuildSystemMessage(
        `💀 Der Boss war zu stark... Wir müssen trainieren und es erneut versuchen.`,
      );
    }

    this.game.updateUI();
    this.renderGuildsContent();
    this.game.speichereSpiel();
  }

  updateBossUI(this: GuildSystem) {
    const hpBar = this.game.getById("boss-hp-bar");
    const hpText = this.game.getById("boss-hp-text");
    const state = this.game.gameState;
    if (hpBar && hpText) {
      const pct = Math.max(0, (state.guildBossHP / state.guildBossMaxHP) * 100);
      hpBar.style.width = `${pct}%`;
      hpText.innerText = `${this.game.formatNumber(state.guildBossHP)} / ${this.game.formatNumber(state.guildBossMaxHP)}`;
    }
  }

  checkBossAlarm(this: GuildSystem) {
    const state = this.game.gameState;
    if (state.guildBossFighting || Notification.permission !== "granted")
      return;

    const now = Date.now();
    const cooldown = 30 * 60 * 1000;
    const nextSpawn = (state.lastBossDefeatTime || 0) + cooldown;
    const timeLeft = nextSpawn - now;

    // 1. Warnung: 5 Minuten vorher
    if (timeLeft <= 300000 && timeLeft > 299000 && !this.bossWarned5Min) {
      this.bossWarned5Min = true;
      new Notification("Gilden-Alarm! 📢", {
        body: "Boss-Raid in 5 Minuten!",
        icon: "smiley.png",
      });
    }

    // 2. Start-Meldung & RESET der Warn-Flags
    if (timeLeft <= 0) {
      if (!this.bossStartNotified) {
        this.bossStartNotified = true;
        new Notification("DER BOSS IST DA! 👹", {
          body: "Angriff möglich!",
          icon: "smiley.png",
        });
      }
    } else {
      // Falls timeLeft > 0 (Boss ist noch im Cooldown),
      // stellen wir sicher, dass das Start-Flag für den nächsten Spawn bereit ist
      this.bossStartNotified = false;
    }
  }
  // --- RENDER LOGIK (Mit Söldner UI) ---
}
