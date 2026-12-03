// js/systems/GuildSystem.js

// ================================================================================================================
// === SUB-SYSTEM: GUILD SYSTEM (Mit Söldner-Feature) ===
// ================================================================================================================

import { guildUpgradesData } from "../../data.js";
import { applyMixin } from "../game/applyMixin.js";
import { GuildMercenariesMixin } from "./guild/mercenaries";
import { GuildBossMixin } from "./guild/boss";
import { GuildRenderMixin } from "./guild/render";
import type { GameState, GuildUpgradeDefinition } from "../types";

/** Was GuildSystem vom Spiel braucht (SmileyGame erfüllt das). */
export interface GuildHost {
  gameState: GameState;
  getById(id: string): HTMLElement | null;
  showNotification(message: string, type?: string): void;
  updateUI(): void;
  speichereSpiel(): void;
  applyAllBoni(): void;
  formatNumber(num: number): string;
  playLevelUpSound(): void;
  addSmileys(amount: number): void;
  getClickStrength(): number;
  spawnFloatingText(event: MouseEvent, amount: number, type?: string): void;
  bossInterval?: ReturnType<typeof setInterval>;
  chatSystem: {
    sendGuildSystemMessage(text: string): void;
    startGuildMemberListener(): void;
  };
}

export class GuildSystem {
  game: GuildHost;
  guildView: string;
  selectedMercenaryId: string | null;
  currentGuildBank: number;
  bossWarned5Min?: boolean;
  bossStartNotified?: boolean;
  upgradeDefinitions: Record<string, GuildUpgradeDefinition>;

  constructor(gameInstance: GuildHost) {
    this.game = gameInstance;
    this.guildView = "shop";
    this.selectedMercenaryId = null; // Welcher Söldner ist gerade ausgewählt?
    this.currentGuildBank = 0;
    console.log("⚔️ GuildSystem + Söldner geladen.");
    this.upgradeDefinitions = guildUpgradesData;
    setInterval(() => {
      const modal = document.getElementById("guilds-modal"); // Prüfen, ob Gilden-Fenster offen ist
      if (
        modal &&
        modal.style.display === "flex" &&
        this.guildView === "quests"
      ) {
        this.renderGuildsContent();
      }
    }, 60000); // Alle 60 Sekunden
  }

  // --- SÖLDNER LOGIK ---

  // --- STANDARD GILDEN LOGIK (Unverändert) ---
  foundGuild(name?: string): boolean {
    const state = this.game.gameState;
    const COST = 500000000;
    if (state.guildName) return false;
    if (state.aktuelle_smileys < COST) {
      this.game.showNotification("❌ Nicht genug Smileys!", "error");
      return false;
    }
    state.aktuelle_smileys -= COST;
    state.guildName = name || "Smiley Legion";
    // Init Mercenaries falls noch nicht da
    if (!state.guildMercenaries) state.guildMercenaries = [];
    this.game.updateUI();
    this.game.speichereSpiel();
    this.renderGuildsContent();
    return true;
  }

  addGuildXP(amount: number): void {
    if (!this.game.gameState.guildName) return;
    this.game.gameState.guildXP += amount;
    let leveledUp = false;
    while (this.game.gameState.guildXP >= this.game.gameState.guildXPReq) {
      this.game.gameState.guildXP -= this.game.gameState.guildXPReq;
      this.game.gameState.guildLevel++;
      this.game.gameState.guildXPReq = Math.floor(
        this.game.gameState.guildXPReq * 1.5,
      );
      leveledUp = true;
    }
    if (leveledUp) {
      this.game.showNotification(
        `🆙 GILDEN LEVEL UP! Stufe ${this.game.gameState.guildLevel}`,
        "success",
      );
      this.game.applyAllBoni();
    }
    this.renderGuildsContent();
    this.game.speichereSpiel();
  }

  toggleNotifications(): void {
    if (!("Notification" in window)) {
      this.game.showNotification(
        "Dein Browser unterstützt keine Desktop-Notis.",
        "error",
      );
      return;
    }

    // Abfrage der Berechtigung
    Notification.requestPermission().then((permission) => {
      if (permission === "granted") {
        this.game.showNotification("Gilden-Funk aktiviert! 🔔", "success");
        // Test-Notiz senden
        new Notification("Smiley Game", {
          body: "Gilden-Funk bereit! Ich melde mich, wenn Quests fertig sind.",
          icon: "smiley.png",
        });
      } else {
        this.game.showNotification("Berechtigung verweigert.", "error");
      }
      // UI aktualisieren, damit der Button-Text von "Deaktiviert" auf "Aktiviert" springt
      this.renderGuildsContent();
    });
  }

  donateToProject(projectId: string, amount: number): void {
    if (typeof firebase === "undefined" || !this.game.gameState.guildName)
      return;
    const state = this.game.gameState;

    if ((state.aktuelle_smileys || 0) < amount) {
      this.game.showNotification("Nicht genug Smileys zum Spenden!", "error");
      return;
    }

    if (!state.guildName || typeof firebase === "undefined") return;

    if (amount >= 1000000000) {
      this.game.chatSystem.sendGuildSystemMessage(
        `💰 Großzügige Spende: ${state.playerName} hat ${this.game.formatNumber(amount)} Smileys investiert!`,
      );
    }

    state.aktuelle_smileys -= amount;
    this.game.speichereSpiel();

    const safeGuildName = state.guildName.replace(/\s+/g, "_");
    const projectRef = firebase
      .database()
      .ref(`guilds/${safeGuildName}/upgrades/${projectId}`);

    projectRef
      .transaction((currentData: any) => {
        let data = currentData || { level: 0, invested: 0 };
        if (typeof data === "number") data = { level: data, invested: 0 };

        data.invested += amount;

        const def = this.upgradeDefinitions[projectId];
        let cost = Math.floor(
          def.baseCost * Math.pow(def.costFactor, data.level),
        );

        while (data.invested >= cost) {
          data.invested -= cost;
          data.level += 1;
          cost = Math.floor(
            def.baseCost * Math.pow(def.costFactor, data.level),
          );
        }

        return data;
      })
      .then((result) => {
        if (result.committed) {
          this.game.showNotification("Spende erfolgreich!", "success");

          // --- NEU: SPENDE DEM SPIELER GUTSCHREIBEN ---
          const memberRef = firebase
            .database()
            .ref(`guilds/${safeGuildName}/members/${state.playerId}/donated`);
          // Wir nutzen wieder eine Transaction, um den Wert einfach hochzuzählen
          memberRef.transaction((current) => (current || 0) + amount);

          if (this.guildView === "shop" && this.renderGuildsContent)
            this.renderGuildsContent();
        }
      })
      .catch((err) => {
        console.error("Fehler beim Spenden:", err);
        state.aktuelle_smileys += amount;
        this.game.speichereSpiel();
        this.game.showNotification(
          "Netzwerkfehler: Smileys zurückerstattet.",
          "error",
        );
      });
  }

  renderGuildUpgradesList(): void {
    const container = document.getElementById("guild-upgrades-list");
    if (!container) return;

    container.innerHTML = "";
    const state = this.game.gameState;
    const serverData = state.guildServerUpgrades || {};

    Object.keys(this.upgradeDefinitions).forEach((key) => {
      const def = this.upgradeDefinitions[key];

      // Neue Struktur lesen (oder Standardwerte setzen)
      const projectData = serverData[key] || { level: 0, invested: 0 };
      const currentLevel =
        typeof projectData === "object" ? projectData.level || 0 : projectData;
      const invested =
        typeof projectData === "object" ? projectData.invested || 0 : 0;

      // Kosten berechnen
      const cost = Math.floor(
        def.baseCost * Math.pow(def.costFactor, currentLevel),
      );
      const remaining = Math.max(0, cost - invested);
      const progressPct = Math.min(100, (invested / cost) * 100);

      const div = document.createElement("div");
      div.className = "guild-upgrade-card";
      div.style.cssText =
        "background:rgba(0,0,0,0.4); border:1px solid #444; border-radius:8px; padding:15px; margin-bottom:15px;";

      div.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <div>
                        <div style="font-weight:bold; color:#fff; font-size:1.1em;">${def.icon} ${def.name} <span style="color:#FFD700; font-size:0.8em;">(Lv. ${currentLevel})</span></div>
                        <div style="font-size:0.85em; color:#aaa; margin-top:3px;">${def.desc}</div>
                        <div style="font-size:0.8em; color:#009ffd; margin-top:3px;">Aktueller Bonus: +${Math.round(currentLevel * def.bonusPerLevel * 100)}%</div>
                    </div>
                </div>
                
                <div style="margin-bottom:12px;">
                    <div style="display:flex; justify-content:space-between; font-size:0.8em; color:#ddd; margin-bottom:5px;">
                        <span>Spenden: ${this.game.formatNumber(invested)}</span>
                        <span>Ziel: ${this.game.formatNumber(cost)}</span>
                    </div>
                    <div style="background:#222; height:12px; border-radius:6px; overflow:hidden; border:1px solid #444; position:relative;">
                        <div style="width:${progressPct}%; height:100%; background:linear-gradient(90deg, #4CAF50, #8BC34A); transition:width 0.3s;"></div>
                    </div>
                </div>
                
                <div style="display:flex; gap:10px;">
                    <button class="btn-donate-project" data-key="${key}" data-type="10" style="flex:1; background:#333; color:#fff; border:1px solid #555; padding:8px; border-radius:5px; cursor:pointer;">
                        10% Spenden
                    </button>
                    <button class="btn-donate-project" data-key="${key}" data-type="max" style="flex:1; background:#009ffd; color:#fff; border:none; padding:8px; border-radius:5px; cursor:pointer; font-weight:bold;">
                        Maximal Spenden
                    </button>
                </div>
            `;

      // Klick-Events für die Spenden-Buttons
      div
        .querySelectorAll<HTMLButtonElement>(".btn-donate-project")
        .forEach((btn) => {
        btn.onclick = () => {
          const type = btn.dataset.type;
          let amountToDonate = 0;

          if (type === "10") {
            amountToDonate = Math.floor((state.aktuelle_smileys || 0) * 0.1);
          } else if (type === "max") {
            // Max Spende = Entweder alles was ich habe, oder nur so viel wie noch zum Level-Up fehlt
            amountToDonate = Math.floor(
              Math.min(state.aktuelle_smileys || 0, remaining),
            );
          }

          if (amountToDonate > 0) {
            this.donateToProject(key, amountToDonate);
          } else {
            this.game.showNotification("Nicht genug Smileys!", "error");
          }
        };
      });

      container.appendChild(div);
    });
  }

  listenToGuildData(): void {
    const state = this.game.gameState;
    if (typeof firebase === "undefined" || !state.guildName) return;

    const safeGuildName = state.guildName.replace(/\s+/g, "_");
    const guildRef = firebase.database().ref(`guilds/${safeGuildName}`);

    console.log(`📡 Lausche auf Gilden-Daten für: ${safeGuildName}`);

    guildRef.on("value", (snapshot) => {
      const data = snapshot.val();

      if (!data) {
        this.currentGuildBank = 0;
      } else {
        this.currentGuildBank = data.bank || 0;
        this.game.gameState.guildServerUpgrades = data.upgrades || {};

        // --- NEU: BOSS-DATEN VOM SERVER ÜBERNEHMEN ---
        if (data.boss) {
          state.guildBossHP = data.boss.hp || 0;
          state.guildBossMaxHP = data.boss.maxHp || 1000;
          state.guildBossLevel = data.boss.level || 1;
          state.guildBossFighting = data.boss.isFighting || false;
          state.lastBossDefeatTime = data.boss.lastDefeatTime || 0;

          // Schlauer Timer: Wir berechnen die Restzeit anhand der Startzeit.
          // Das verhindert, dass jeder Spieler jede Sekunde den Timer in der Datenbank überschreiben muss (Datenstau).
          if (data.boss.isFighting && data.boss.startTime) {
            const elapsedSeconds = Math.floor(
              (Date.now() - data.boss.startTime) / 1000,
            );
            state.guildBossTimer = Math.max(0, 30 - elapsedSeconds);
          }
        }
      }

      const display = document.getElementById("guild-bank-display");
      if (display) {
        display.innerText =
          this.game.formatNumber(this.currentGuildBank) + " Smileys";
      }

      this.game.applyAllBoni();
      this.game.updateUI();

      // WICHTIG: Das UI muss sich auch aktualisieren, wenn wir im Boss-Tab sind!
      if (this.guildView === "shop" || this.guildView === "boss") {
        this.renderGuildsContent();
      }
    });
  }

  buyGuildUpgrade(upgradeKey: string): void {
    if (typeof firebase === "undefined" || !this.game.gameState.guildName)
      return;
    const state = this.game.gameState;
    if (!state.guildName || typeof firebase === "undefined") return;

    const safeGuildName = state.guildName.replace(/\s+/g, "_");
    const guildRef = firebase.database().ref(`guilds/${safeGuildName}`);

    guildRef.transaction(
      (currentData: any) => {
        if (currentData) {
          const def = this.upgradeDefinitions[upgradeKey];
          const currentLevel =
            (currentData.upgrades && currentData.upgrades[upgradeKey]) || 0;
          const cost = Math.floor(
            def.baseCost * Math.pow(def.costFactor, currentLevel),
          );

          if ((currentData.bank || 0) >= cost) {
            currentData.bank -= cost;
            if (!currentData.upgrades) currentData.upgrades = {};
            currentData.upgrades[upgradeKey] = currentLevel + 1;
          } else {
            return; // Abbruch, kein Geld (race condition protection)
          }
        }
        return currentData;
      },
      (error, committed, snapshot) => {
        if (committed) {
          this.game.showNotification("Gilden-Upgrade gekauft! 🎉", "success");
          // Sound abspielen
          this.game.playLevelUpSound();
        } else {
          this.game.showNotification(
            "Kauf fehlgeschlagen (Zu wenig Geld?)",
            "error",
          );
        }
      },
    );
  }

  updateGuildTimers(): void {
    const state = this.game.gameState;
    const now = Date.now();
    let needsFullRender = false;

    const guildsModal = document.getElementById("guilds-modal");
    const isModalOpen = guildsModal && guildsModal.style.display === "flex";

    // A) QUEST TIMER (Söldner)
    if (state.guildActiveQuests && state.guildActiveQuests.length > 0) {
      state.guildActiveQuests.forEach((q) => {
        const elapsed = (now - (q.startTime ?? 0)) / 1000;
        const timeLeft = Math.max(0, Math.ceil(q.duration - elapsed));

        if (timeLeft <= 0 && !q.notified) {
          q.notified = true;
          needsFullRender = true;
          if (Notification.permission === "granted") {
            const merc = state.guildMercenaries.find(
              (m) => m.id === q.assignedMerc,
            );
            new Notification("Quest abgeschlossen! ⚔️", {
              body: `${merc ? merc.name : "Dein Söldner"} ist zurückgekehrt!`,
              icon: "smiley.png",
            });
          }
        }

        if (isModalOpen) {
          const timerEl = document.getElementById(`timer-quest-${q.id}`);
          const barEl = document.getElementById(`bar-quest-${q.id}`);
          if (timerEl) {
            timerEl.innerText =
              timeLeft > 0 ? `⏳ Noch ${timeLeft}s` : "✅ Bereit!";
            if (barEl)
              barEl.style.width =
                Math.min(100, (elapsed / q.duration) * 100) + "%";
          }
        }
      });
    }

    // B) BOSS REGENERATION TIMER (Garantiertes Ticken)
    if (this.guildView === "boss" && !state.guildBossFighting && isModalOpen) {
      const cooldownTime = 30 * 60 * 1000;
      const nextAvailable = (state.lastBossDefeatTime || 0) + cooldownTime;
      // WICHTIG: 'now' muss hier aktuell sein
      const currentTime = Date.now();
      const bossTimeLeft = nextAvailable - currentTime;

      if (bossTimeLeft > 0) {
        const bossTimerDisplay = document.getElementById("boss-cooldown-timer");

        if (bossTimerDisplay) {
          const bRemaining = Math.ceil(bossTimeLeft / 1000);
          const bMins = Math.floor(bRemaining / 60);
          const bSecs = bRemaining % 60;
          // Live-Überschreiben des Textes
          bossTimerDisplay.innerText = `${bMins}:${bSecs < 10 ? "0" : ""}${bSecs}`;
        }
      } else if (state.lastBossDefeatTime > 0) {
        // Timer abgelaufen -> Kampf-Button rendern
        needsFullRender = true;
      }
    }

    if (needsFullRender && isModalOpen) {
      this.renderGuildsContent();
    }
  }

  updateGuildsButton(): void {
    const button = this.game.getById("open_guilds_button");
    if (!button) return;
    button.style.display = this.game.gameState.guildsUnlocked ? "block" : "none";
  }


}

// Die Mixins hängen ihre Methoden zur Laufzeit an GuildSystem; die
// Interface-Zusammenführung sagt TypeScript, welche Methoden dadurch da sind.
export interface GuildSystem
  extends GuildMercenariesMixin,
    GuildBossMixin,
    GuildRenderMixin {}

applyMixin(GuildSystem, GuildMercenariesMixin);
applyMixin(GuildSystem, GuildBossMixin);
applyMixin(GuildSystem, GuildRenderMixin);
