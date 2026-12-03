// js/systems/guild/render.js – Gilden-Ansicht (Rendering)
// Methoden von GuildSystem (siehe applyMixin).

export class GuildRenderMixin {
  renderGuildsContent() {
    const container = this.game.getById("guilds-content");
    if (!container) return;
    const state = this.game.gameState;

    // --- KEINE GILDE ---
    if (!state.guildName) {
      const COST = 500000000;
      const canAfford = state.aktuelle_smileys >= COST;

      container.innerHTML = `
                <div style="display:flex; justify-content:flex-end;">
                    <button id="btn-close-guild-empty" style="background:transparent; border:none; color:#fff; font-size:2rem; cursor:pointer;">&times;</button>
                </div>
                <div style="text-align:center; padding:10px 20px 20px 20px;">
                    <div style="font-size:4rem; margin-bottom:10px;">🏰</div>
                    <h3>Gilde Gründen</h3>
                    <p style="color:#aaa;">Erstelle eine Allianz für Bosse, Quests und globale Boni.</p>
                    <div style="margin:20px 0; padding:15px; background:rgba(255,255,255,0.05); border-radius:10px;">
                        <p><strong>Kosten:</strong> <span style="color:#FFD700">${this.game.formatNumber(COST)}</span> Smileys</p>
                    </div>
                    <input type="text" id="guild-name-input" placeholder="Name deiner Gilde" maxlength="20" style="padding:10px; border-radius:5px; border:1px solid #555; background:#222; color:#fff; width:70%; margin-bottom:10px;">
                    <br>
                    <button id="found-guild-button" class="btn-confirm" ${canAfford ? "" : "disabled"} style="width:70%;">Gilde Gründen</button>
                </div>
            `;

      const foundBtn = this.game.getById("found-guild-button");
      if (foundBtn) {
        foundBtn.onclick = () => {
          const input = this.game.getById("guild-name-input");
          const val = input ? input.value : "";
          if (val.length > 2) this.foundGuild(val);
        };
      }
      const closeBtn = this.game.getById("btn-close-guild-empty");
      if (closeBtn)
        closeBtn.onclick = () =>
          (document.getElementById("guilds-modal").style.display = "none");
      return;
    }

    // --- NAVIGATION (MIT FESTEM X-BUTTON) ---
    let tabsHtml = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid #444; padding-bottom:15px;">
                <div style="display:flex; gap:10px; flex:1;">
                    <button id="tab-guild-shop" class="btn-primary ${this.guildView === "shop" ? "" : "btn-cancel"}" style="flex:1">Zentrale</button>
                    <button id="tab-guild-boss" class="btn-primary ${this.guildView === "boss" ? "" : "btn-cancel"}" style="flex:1">Boss Raid</button>
                    <button id="tab-guild-quests" class="btn-primary ${this.guildView === "quests" ? "" : "btn-cancel"}" style="flex:1">Söldner</button>
                </div>
                <button id="btn-close-guild-modal" style="background:transparent; border:none; color:#aaa; font-size:2.5rem; cursor:pointer; margin-left:15px; line-height:0.5;">&times;</button>
            </div>
        `;

    let contentHtml = "";

    // ==========================================
    // ANSICHT: ZENTRALE
    // ==========================================
    if (this.guildView === "shop") {
      let upgradesHtml = `
            <div style="margin-bottom:20px;">
                <h4 style="color:#fff; margin-bottom:10px;">Gilden-Projekte</h4>
                <div id="guild-upgrades-list"></div>
            </div>
            `;

      let listHtml = `
                <div style="background:rgba(0,0,0,0.3); border-radius:8px; padding:10px; margin-bottom:20px;">
                    <h4 style="margin:0 0 10px 0; border-bottom:1px solid #444; padding-bottom:5px;">Mitglieder (${state.guildName})</h4>
                    <div id="guild-list-body" class="custom-scrollbar" style="max-height: 150px; overflow-y: auto; display:flex; flex-direction:column; gap:2px; min-height:50px;">
                        <div style="text-align:center; padding:10px; color:#666;">Verbinde mit Gilden-Server... 📡</div>
                    </div>
                </div>
            `;

      const progressPct = Math.min(
        100,
        (state.guildXP / state.guildXPReq) * 100,
      );
      let progressHtml = `
                <div style="margin-bottom:20px;">
                    <div style="display:flex; justify-content:space-between; margin-bottom:5px;">
                        <strong>Gilden-Level ${state.guildLevel}</strong>
                        <span style="color:#aaa;">${this.game.formatNumber(state.guildXP)} / ${this.game.formatNumber(state.guildXPReq)} XP</span>
                    </div>
                    <div style="background:#222; height:10px; border-radius:5px; overflow:hidden; border:1px solid #444;">
                        <div style="width:${progressPct}%; height:100%; background:#009ffd; transition:width 0.3s;"></div>
                    </div>
                </div>
            `;

      contentHtml = upgradesHtml + listHtml + progressHtml;

      setTimeout(() => {
        if (this.game.chatSystem)
          this.game.chatSystem.startGuildMemberListener();
        this.renderGuildUpgradesList();
      }, 50);
    }

    // ==========================================
    // ANSICHT: BOSS RAID
    // ==========================================
    else if (this.guildView === "boss") {
      const now = Date.now();
      const cooldownTime = 30 * 60 * 1000;
      const nextAvailable = (state.lastBossDefeatTime || 0) + cooldownTime;
      const canFight = now >= nextAvailable;

      if (state.guildBossFighting) {
        const pct = Math.max(
          0,
          (state.guildBossHP / state.guildBossMaxHP) * 100,
        );
        contentHtml = `
                    <div class="boss-arena active" style="text-align:center;">
                        <h3 style="color:#ff5252;">🔥 RAID LÄUFT! 🔥</h3>
                        <div style="font-size:3em; color:#fff; font-weight:bold; margin:10px 0;"><span id="boss-timer-display">${state.guildBossTimer}s</span></div>
                        <div style="background:#222; height:25px; border-radius:15px; overflow:hidden; margin:10px auto; width:80%; border:2px solid #555; position:relative;">
                            <div id="boss-hp-bar" style="width:${pct}%; height:100%; background:linear-gradient(90deg, #d32f2f, #ff5252); transition:width 0.1s linear;"></div>
                            <span id="boss-hp-text" style="position:absolute; width:100%; text-align:center; top:0; line-height:25px; color:#fff; font-size:0.8em;">${this.game.formatNumber(state.guildBossHP)} / ${this.game.formatNumber(state.guildBossMaxHP)}</span>
                        </div>
                        <div id="guild-boss-clicker" style="font-size:100px; cursor:pointer; user-select:none; margin:20px 0;">👹</div>
                    </div>`;
      } else {
        if (canFight) {
          const nextHp = Math.floor(
            5000000 * Math.pow(2.0, state.guildBossLevel - 1),
          );
          contentHtml = `
                        <div class="boss-lobby" style="text-align:center; padding:40px;">
                            <div style="font-size: 80px; margin-bottom:20px;">💀</div>
                            <h3>Gilden-Raid (Stufe ${state.guildBossLevel})</h3>
                            <p>Boss HP: <strong style="color:#ff5252;">${this.game.formatNumber(nextHp)}</strong></p>
                            <button id="start-boss-btn" class="boss-btn-active" style="padding:15px 40px; font-size:1.2em; cursor:pointer;">KAMPF STARTEN</button>
                        </div>`;
        } else {
          const remainingSec = Math.ceil((nextAvailable - now) / 1000);
          const mins = Math.floor(remainingSec / 60);
          const secs = remainingSec % 60;

          contentHtml = `
                        <div class="boss-lobby" style="text-align:center; padding:40px; opacity:0.7;">
                            <div style="font-size: 80px; margin-bottom:20px; filter:grayscale(1);">💤</div>
                            <h3>Boss regeneriert sich...</h3>
                            <p>Nächster Spawn in: <strong id="boss-cooldown-timer" style="color:#009ffd;">${mins}:${secs < 10 ? "0" : ""}${secs}</strong></p>
                        </div>`;
        }
      }
    }

    // ==========================================
    // ANSICHT: SÖLDNER & QUESTS
    // ==========================================
    else if (this.guildView === "quests") {
      if (!state.guildMercenaries) state.guildMercenaries = [];
      this.generateGuildQuests();

      const hasIdleMercs = state.guildMercenaries.some(
        (m) => m.status === "idle",
      );

      // 1. Söldner-Übersicht
      let recruitBtnHtml =
        state.guildMercenaries.length < 5
          ? `<button id="btn-recruit" class="btn-confirm" style="font-size:0.8em; padding:8px 15px;">+ Anheuern (${this.game.formatNumber(1000000000 * (state.guildMercenaries.length + 1))})</button>`
          : "";

      let mercHtml = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                    <h4 style="margin:0;">Deine Kasernen (${state.guildMercenaries.length}/5)</h4>
                    ${recruitBtnHtml}
                </div>
                <div style="display:flex; gap:15px; overflow-x:auto; padding-bottom:10px; margin-bottom:20px;">`;

      state.guildMercenaries.forEach((merc) => {
        const isSelected = this.selectedMercenaryId === merc.id;
        const isBusy = merc.status === "busy";
        const isRecovering = merc.status === "recovering";

        let talentButtonHtml = "";
        if (!merc.talents) merc.talents = { availablePoints: 0, choices: {} };

        if (merc.talents.availablePoints > 0) {
          talentButtonHtml = `
                        <button class="btn-open-talents" data-id="${merc.id}" 
                                style="width:100%; padding:6px; font-size:0.75em; margin:8px 0; background:#e040fb; color:white; border:none; border-radius:6px; font-weight:bold; cursor:pointer; box-shadow: 0 0 10px rgba(224, 64, 251, 0.4); transition: transform 0.1s;">
                            🌟 TALENT WÄHLEN
                        </button>`;
        }

        // Spezialisierungs-Info
        let specIcon = "⚔️";
        let specName = "Fighter";
        let specBonus = "🛡️ -50% Risiko";

        if (merc.type === "miner") {
          specIcon = "⛏️";
          specName = "Miner";
          specBonus = "💎 +50% Beute";
        } else if (merc.type === "scout") {
          specIcon = "🏹";
          specName = "Scout";
          specBonus = "🚩 x2 Gilden-XP";
        }

        let statusText = isBusy ? "Unterwegs" : "Bereit";
        let statusColor = isBusy ? "#ff5252" : "#aaa";
        let statusIcon = isBusy ? "⏳" : "💤";

        if (isRecovering) {
          const remainingMin = Math.ceil(
            ((merc.recoveryUntil || 0) - Date.now()) / 60000,
          );
          statusText =
            remainingMin > 0 ? `Verletzt (${remainingMin}m)` : "Bereit";
          statusColor = remainingMin > 0 ? "#ff4444" : "#aaa";
          statusIcon = remainingMin > 0 ? "🩹" : "💤";
          if (remainingMin <= 0) merc.status = "idle";
        }

        const borderColor = isSelected ? "#009ffd" : "#333";
        const bgColor = isSelected
          ? "rgba(0, 159, 253, 0.1)"
          : "rgba(255,255,255,0.03)";

        mercHtml += `
                    <div class="mercenary-card ${isSelected ? "active-merc" : ""}" data-id="${merc.id}" 
                         style="min-width:140px; background:${bgColor}; border:2px solid ${borderColor}; padding:12px; border-radius:12px; cursor:${!isBusy && !isRecovering ? "pointer" : "default"}; text-align:center; transition: all 0.2s;">
                        <div style="font-size:2.2em; margin-bottom:5px;">${specIcon}</div>
                        <div style="font-weight:bold; font-size:0.9em;">${merc.name}</div>
                        
                        ${talentButtonHtml}

                        <div style="font-size:0.7em; color:#009ffd; font-weight:bold; margin-top:2px;">${specName}</div>
                        <div style="font-size:0.65em; color:#4CAF50; background:rgba(0,0,0,0.3); padding:2px 4px; border-radius:4px; margin-top:4px;">${specBonus}</div>
                        <div style="font-size:0.75rem; color:#FFD700; margin-top:5px;">Lvl ${merc.level}</div>
                        <div style="font-size:0.7em; color:${statusColor}; font-weight:bold; margin-top:3px;">${statusIcon} ${statusText}</div>
                        
                        <div class="xp-bar-outer" style="background:#222; height:10px; margin-top:8px; border-radius:5px; overflow:hidden; border:1px solid #444;">
                            <div style="width:${(merc.xp / (merc.maxXp || 100)) * 100}%; height:100%; background:linear-gradient(90deg, #4CAF50, #8BC34A);"></div>
                        </div>
                    </div>`;
      });
      mercHtml += `</div>`;

      // 2. Aktive Quests
      let activeQuestsHtml = "";
      if (state.guildActiveQuests && state.guildActiveQuests.length > 0) {
        activeQuestsHtml = `<h4 style="margin:0 0 10px 0; color:#009ffd;">Laufende Missionen</h4><div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:15px; margin-bottom:20px;">`;

        state.guildActiveQuests.forEach((q) => {
          const merc = state.guildMercenaries.find(
            (m) => m.id === q.assignedMerc,
          );
          const elapsed = (Date.now() - q.startTime) / 1000;
          const timeLeft = Math.max(0, Math.ceil(q.duration - elapsed));
          const isDone = timeLeft <= 0;
          const progress = Math.min(100, (elapsed / q.duration) * 100);
          const progressColor = isDone ? "#4CAF50" : "#00C897";

          activeQuestsHtml += `
                        <div style="background:rgba(0,0,0,0.4); border:1px solid #333; border-left:4px solid ${progressColor}; padding:15px; border-radius:10px;">
                            <div style="font-weight:bold;">${q.name}</div>
                            <div style="font-size:0.85em; color:#ccc;">Held: <span style="color:#009ffd;">${merc ? merc.name : "???"}</span></div>
                            <div style="background:#1a1a1a; height:8px; margin:8px 0; border-radius:4px; overflow:hidden;">
                                <div id="bar-quest-${q.id}" style="width:${progress}%; height:100%; background:${progressColor}; transition:width 0.5s linear;"></div>
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <span id="timer-quest-${q.id}" style="color:${isDone ? "#4CAF50" : "#aaa"}; font-size:0.85em;">
                                    ${isDone ? "✅ Abgeschlossen!" : `⏳ Noch ${timeLeft}s`}
                                </span>
                                ${isDone ? `<button class="btn-confirm btn-claim-quest" data-id="${q.id}">Einsammeln</button>` : ""}
                            </div>
                        </div>`;
        });
        activeQuestsHtml += `</div>`;
      }

      // 3. Verfügbare Quests (Nur anzeigen, wenn Söldner frei sind!)
      let availableQuestsHtml = "";
      if (hasIdleMercs) {
        availableQuestsHtml = `
                    <div style="border-top:1px solid #333; padding-top:20px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                            <h4 style="margin:0 0 5px 0;">Neue Aufträge (Wähle einen Söldner)</h4>
                            <button id="btn-refresh-quests" style="background:#009ffd; color:#fff; border:none; padding:8px 15px; border-radius:5px; font-weight:bold; cursor:pointer;">
                                🔄 Neue suchen (5 💎)
                            </button>
                        </div>
                        <div class="info-grid" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:15px;">`;

        state.guildAvailableQuests.forEach((q) => {
          let rewardHtml = "";
          if (q.rewards.smileys > 0)
            rewardHtml += `<span style="background:rgba(255,215,0,0.1); color:#FFD700; padding:2px 6px; border-radius:4px; margin-right:5px; display:inline-block; margin-bottom:4px; font-size:0.85em;">${this.game.formatNumber(q.rewards.smileys)} 🪙</span>`;
          if (q.rewards.diamonds > 0)
            rewardHtml += `<span style="background:rgba(0,159,253,0.1); color:#009ffd; padding:2px 6px; border-radius:4px; margin-right:5px; display:inline-block; margin-bottom:4px; font-size:0.85em;">${q.rewards.diamonds} 💎</span>`;
          if (q.rewards.gems > 0)
            rewardHtml += `<span style="background:rgba(224,64,251,0.1); color:#e040fb; padding:2px 6px; border-radius:4px; margin-right:5px; display:inline-block; margin-bottom:4px; font-size:0.85em;">${q.rewards.gems} ✨</span>`;
          rewardHtml += `<span style="background:rgba(76,175,80,0.1); color:#4CAF50; padding:2px 6px; border-radius:4px; margin-right:5px; display:inline-block; margin-bottom:4px; font-size:0.85em;">${q.rewards.mercXP} XP</span>`;

          const canStart = this.selectedMercenaryId !== null;
          const buttonStyle = canStart
            ? `background:#009ffd; color:#fff;`
            : `background:#333; color:#777;`;

          availableQuestsHtml += `
                        <div style="background:rgba(255,255,255,0.03); border:1px solid #333; border-left:4px solid ${q.rarity.color}; padding:15px; border-radius:10px;">
                            <div style="color:${q.rarity.color}; font-weight:bold; font-size:1.1em;">${q.name}</div>
                            <div style="font-size:0.8em; color:#aaa; margin-bottom:10px;">
                                ${q.rarity.name} • 🕒 ${Math.ceil(q.duration / 60)} Min • ⚠️ Risiko: ${Math.round(q.failRisk * 100)}%
                            </div>
                            <div style="margin:10px 0; padding:10px; background:rgba(0,0,0,0.3); border-radius:6px;">
                                <div style="font-size:0.75em; color:#888; margin-bottom:5px; text-transform:uppercase;">Belohnungen:</div>
                                <div>${rewardHtml}</div>
                            </div>
                            <button class="btn-assign-quest" data-id="${q.id}" ${canStart ? "" : "disabled"} 
                                style="${buttonStyle} width:100%; border:none; padding:12px; border-radius:6px; font-weight:bold; cursor:pointer; text-transform:uppercase; font-size:0.9em;">
                                ${canStart ? "🚀 Entsenden" : "Söldner wählen"}
                            </button>
                        </div>`;
        });
        availableQuestsHtml += `</div></div>`;
      } else {
        availableQuestsHtml = `
                    <div style="border-top:1px solid #333; padding-top:20px; text-align:center; color:#888; font-style:italic;">
                        <p>Alle deine Söldner sind beschäftigt oder erholen sich. <br>Neue Aufträge werden angezeigt, sobald jemand bereit ist.</p>
                    </div>
                `;
      }

      container.querySelectorAll(".btn-open-talents").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation(); // Wichtig: Damit die Karte nicht gleichzeitig ausgewählt wird
          this.openTalentMenu(btn.dataset.id);
        };
      });

      contentHtml = mercHtml + activeQuestsHtml + availableQuestsHtml;
    }

    container.innerHTML = tabsHtml + contentHtml;

    // --- EVENT LISTENERS FÜR BUTTONS ---
    this.game.getById("tab-guild-shop")?.addEventListener("click", () => {
      this.guildView = "shop";
      this.renderGuildsContent();
    });
    this.game.getById("tab-guild-boss")?.addEventListener("click", () => {
      this.guildView = "boss";
      this.renderGuildsContent();
    });
    this.game.getById("tab-guild-quests")?.addEventListener("click", () => {
      this.guildView = "quests";
      this.renderGuildsContent();
    });

    // Das reparierte X-Button Event
    this.game
      .getById("btn-close-guild-modal")
      ?.addEventListener("click", () => {
        const modal = document.getElementById("guilds-modal");
        if (modal) modal.style.display = "none";
      });

    if (this.guildView === "boss") {
      this.game
        .getById("start-boss-btn")
        ?.addEventListener("click", () => this.startGuildBoss());
      const bc = this.game.getById("guild-boss-clicker");
      if (bc) bc.addEventListener("mousedown", (e) => this.clickGuildBoss(e));
    }

    if (this.guildView === "quests") {
      container.querySelectorAll(".mercenary-card").forEach((card) => {
        const mercId = card.dataset.id;
        const merc = state.guildMercenaries.find((m) => m.id === mercId);
        const isLocked =
          merc && (merc.status === "busy" || merc.status === "recovering");

        if (!isLocked) {
          card.onclick = () => {
            this.selectedMercenaryId = mercId;
            this.renderGuildsContent();
          };
        }
      });
      this.game
        .getById("btn-recruit")
        ?.addEventListener("click", () => this.recruitMercenary());
      container
        .querySelectorAll(".btn-assign-quest")
        .forEach(
          (btn) =>
            (btn.onclick = () =>
              this.assignMercenaryToQuest(parseFloat(btn.dataset.id))),
        );
      container
        .querySelectorAll(".btn-claim-quest")
        .forEach(
          (btn) =>
            (btn.onclick = () => this.claimQuest(parseFloat(btn.dataset.id))),
        );

      container.querySelectorAll(".btn-open-talents").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation(); // Verhindert, dass man den Söldner nur "auswählt"
          this.openTalentMenu(btn.dataset.id);
        };
      });

      const refreshBtn = this.game.getById("btn-refresh-quests");
      if (refreshBtn) {
        refreshBtn.onclick = () => {
          if ((state.diamanten || 0) >= 5) {
            state.diamanten -= 5;
            state.guildAvailableQuests = [];
            this.generateGuildQuests(true);
            this.game.speichereSpiel();
            this.renderGuildsContent();
            this.game.showNotification(
              "Neue Aufträge eingetroffen!",
              "success",
            );
          } else {
            this.game.showNotification(
              "Nicht genug Diamanten für einen Refresh!",
              "error",
            );
          }
        };
      }
    }
  }
}
