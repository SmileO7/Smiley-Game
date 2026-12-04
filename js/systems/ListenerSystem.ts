// js/systems/ListenerSystem.ts – Event-Listener, Settings-Dialog und Tooltips

import {
  buildingsData,
  uniqueBuildingsData,
} from "../data";

import type { SmileyGame } from "../SG";

export class ListenerSystem {
  game: SmileyGame;

  constructor(game: SmileyGame) {
    this.game = game;
  }

  setupMainEventListeners() {

    // --- 1. NAVBAR HANDLER ---
    const navHome = document.getElementById("nav-home");
    if (navHome) {
      navHome.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.switchView("home");
      });
    }

    const navPrestige = document.getElementById("nav-prestige");
    if (navPrestige) {
      navPrestige.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.openModal("prestige-shop-modal");
        this.game.updatePrestigeUI();
      });
    }

    // --- 2. GLOBALE LISTENER ---
    window.addEventListener("beforeunload", () => {
      this.game.saveSystem.save();
    });

    const smileyBtn = document.getElementById("smiley_button");
    if (smileyBtn)
      smileyBtn.addEventListener("click", (e) => this.game.klickeSmiley(e));

    // --- 3. FEATURE BUTTONS ---

    // Wiki / Smileypedia Button
    // Wiki / Smileypedia Button
    const btnWiki = document.getElementById("open_wiki_btn");
    if (btnWiki) {
      btnWiki.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.openWiki();
      });
    } else {
      console.error("❌ Button open_wiki_btn nicht gefunden!");
    }

    // Wiki Close Button
    const closeWikiBtn = document.getElementById("close-wiki-button");
    if (closeWikiBtn) {
      closeWikiBtn.addEventListener("click", () => {
        this.game.closeModal("wiki-modal");
      });
    } else {
      console.error("❌ Close-Button close-wiki-button nicht gefunden!");
    }

    // Pet Shop
    const btnPets = document.getElementById("open_pet_shop_button");
    if (btnPets) {
      btnPets.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.updatePetButtons();
        // Neu aufbauen: sonst bleibt die "Zutritt verweigert"-Ansicht aus der Zeit vor dem Kauf stehen
        this.game.renderPetShop();
        this.game.openModal("pet-shop-modal");
      });
    } else {
      console.error("❌ Button open_pet_shop_button nicht gefunden!");
    }

    // Mine
    const btnMine = document.getElementById("open_diamond_mine_button");
    if (btnMine) {
      btnMine.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.updateDiamondMineStatus();
        this.game.openModal("diamond-mine-modal");
      });
    }

    // Gilden
    const btnGuilds = document.getElementById("open_guilds_button");
    if (btnGuilds) {
      btnGuilds.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.renderGuildsContent();
        this.game.openModal("guilds-modal");
      });
    }

    // Market (Schwarzmarkt) - JETZT ALS MODAL
    const btnMarket = document.getElementById("open_blackmarket_button");
    if (btnMarket) {
      btnMarket.addEventListener("click", (e) => {
        e.preventDefault();

        // Modal erstellen falls nicht vorhanden
        let bmModal = document.getElementById("blackmarket-modal");
        if (!bmModal) {
          bmModal = document.createElement("div");
          bmModal.id = "blackmarket-modal";
          bmModal.className = "modal";
          bmModal.innerHTML = `
          <div class="modal-content large" style="background:#05000a; border:1px solid #d500f9; box-shadow: 0 0 30px rgba(138, 43, 226, 0.3);">
            <span class="close-button" style="color:#fff; font-size:2rem;">&times;</span>
            <h2>👾 Schwarzmarkt</h2>
            <div id="gem_shop_container_main"></div>
          </div>
        `;
          document.body.appendChild(bmModal);

          // Close Button Listener
          const closeBtn = bmModal.querySelector(".close-button");
          if (closeBtn) {
            closeBtn.addEventListener("click", () => {
              this.game.closeModal("blackmarket-modal");
            });
          }

          // Overlay Click Listener
          bmModal.addEventListener("click", (e) => {
            if (e.target === bmModal) {
              this.game.closeModal("blackmarket-modal");
            }
          });
        }

        // Modal öffnen
        this.game.openModal("blackmarket-modal");

        // Inhalt rendern
        if (this.game.gemSystem) {
          this.game.gemSystem.renderGemShop("gem_shop_container_main");
        }
      });
    } else {
      console.error("❌ Button open_blackmarket_button nicht gefunden!");
    }

    // Settings Button
    const btnSettings = document.getElementById("open-settings-button");
    if (btnSettings) {
      btnSettings.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.openModal("settings-modal");
      });
    }

    // Settings Close Button
    const closeSettingsBtn = document.getElementById("close-settings-button");
    if (closeSettingsBtn) {
      closeSettingsBtn.addEventListener("click", () => {
        this.game.closeModal("settings-modal");
      });
    }

    // Skins - JETZT ALS MODAL
    const btnSkins = document.getElementById("open_wardrobe_button");
    if (btnSkins) {
      btnSkins.addEventListener("click", (e) => {
        e.preventDefault();

        // Modal erstellen falls nicht vorhanden
        let wModal = document.getElementById("wardrobe-modal");
        if (!wModal) {
          wModal = document.createElement("div");
          wModal.id = "wardrobe-modal";
          wModal.className = "modal";
          wModal.innerHTML = `
          <div class="modal-content large" style="background:#111; border:1px solid #444;">
            <span class="close-button" style="color:#fff; font-size:2rem;">&times;</span>
            <h2>Kleiderschrank 🎩</h2>
            <p style="text-align:center; color:#aaa; font-size:0.9em;">Bezahle mit Corrupted Smileys (👾)</p>
            <div id="wardrobe-grid" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap:15px; margin-top:20px;"></div>
          </div>
        `;
          document.body.appendChild(wModal);

          // Close Button Listener
          const closeBtn = wModal.querySelector(".close-button");
          if (closeBtn) {
            closeBtn.addEventListener("click", () => {
              this.game.closeModal("wardrobe-modal");
            });
          }

          // Overlay Click Listener
          wModal.addEventListener("click", (e) => {
            if (e.target === wModal) {
              this.game.closeModal("wardrobe-modal");
            }
          });
        }

        // Modal öffnen
        this.game.openModal("wardrobe-modal");

        // Inhalt rendern
        if (this.game.skinSystem) {
          this.game.skinSystem.renderWardrobe();
        }
      });
    } else {
      console.error("❌ Button open_wardrobe_button nicht gefunden!");
    }

    // Achievements
    const btnAchieve = document.getElementById("show_achievements_button");
    if (btnAchieve) {
      btnAchieve.addEventListener("click", (e) => {
        e.preventDefault();
        this.game.createInfoAchievementElements();
        this.game.openModal("achievements_info_modal");
      });
    }

    // Skill Tree Button (im Prestige Shop)
    const btnSkillTree = document.getElementById("open_skill_tree_button");
    if (btnSkillTree) {
      btnSkillTree.addEventListener("click", () => {
        this.game.closeModal("prestige-shop-modal");
        this.game.openModal("skill_tree_modal");
      });
    }

    // Prestige Reset Button
    const btnPrestigeReset = document.getElementById(
      "prestige_reset_button_page",
    );
    if (btnPrestigeReset) {
      btnPrestigeReset.addEventListener("click", () => {
        this.game.openPrestigeConfirmModal();
      });
    }

    // --- 4. SCHLIESSEN-BUTTONS ---
    const closeMap: Record<string, string> = {
      "close-pet-shop-button": "pet-shop-modal",
      close_diamond_mine_button: "diamond-mine-modal",
      close_guilds_button: "guilds-modal",
      close_achievements_button: "achievements_info_modal",
      close_skill_tree_button: "skill_tree_modal",
    };

    Object.keys(closeMap).forEach((btnId) => {
      const btn = document.getElementById(btnId);
      if (btn) {
        btn.addEventListener("click", () => {
          this.game.closeModal(closeMap[btnId]);
        });
      }
    });

    // --- 5. TOGGLE BUTTONS (1x, 10x, 100x) ---
    const toggleContainer = document.getElementById("buy-amount-toggles");
    if (toggleContainer) {
      toggleContainer.addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLElement>(".btn-toggle");
        if (!btn) return;

        document
          .querySelectorAll(".btn-toggle")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");

        this.game.selectedBuyAmount = parseInt(btn.dataset.amount ?? "1", 10);
        this.game.currentBuyAmount = this.game.selectedBuyAmount;
        this.game.updateBuildingUI();
      });
    }

    // --- 6. GEBÄUDE-KAUF (EVENT DELEGATION) ---
    const grid = document.getElementById("building-grid");
    if (grid) {
      grid.addEventListener("click", (e) => {
        const button = (e.target as HTMLElement).closest(".btn-buy");
        if (!button) return;
        const buildingItem = button.closest<HTMLElement>(".building-item");
        if (!buildingItem) return;
        const index = parseInt(buildingItem.dataset.index ?? "", 10);
        if (!isNaN(index)) {
          this.game.kaufeMehrereGebaeude(index, this.game.currentBuyAmount || 1);
        }
      });
    }

  }

  setupSettingsModalListeners() {
    const settingsModal = this.game.getById("settings-modal");
    const openSettingsButton = this.game.getById("open-settings-button");
    const closeSettingsButton = this.game.getById("close-settings-button");
    const exportButton = this.game.getById("export-save-button");
    const importButton = this.game.getById("import-save-button");
    const saveDataTextarea = this.game.getById("save-data-textarea") as HTMLTextAreaElement | null;

    // Audio Inputs
    const musicVolumeSlider = this.game.getById("music-volume") as HTMLInputElement | null;
    const soundVolumeSlider = this.game.getById("sound-volume") as HTMLInputElement | null;

    // --- NEU: Benachrichtigungs Inputs ---
    const toastCheck = this.game.getById("setting-toast-toggle") as HTMLInputElement | null;
    const desktopCheck = this.game.getById("setting-desktop-toggle") as HTMLInputElement | null;

    // 1. Audio Listener
    if (musicVolumeSlider) {
      musicVolumeSlider.addEventListener("input", (e) => {
        localStorage.setItem("musicVolume", (e.target as HTMLInputElement).value);
        this.game.soundSystem.setzeLautstaerke();
      });
    }
    if (soundVolumeSlider) {
      soundVolumeSlider.addEventListener("input", (e) => {
        localStorage.setItem("soundVolume", (e.target as HTMLInputElement).value);
        this.game.soundSystem.setzeLautstaerke();
      });
    }

    // 2. Benachrichtigungs Listener (NEU)
    if (toastCheck) {
      toastCheck.addEventListener("change", (e) => {
        this.game.settingsToasts = (e.target as HTMLInputElement).checked;
        localStorage.setItem("setting_toasts", String((e.target as HTMLInputElement).checked));
        // Feedback nur wenn aktiviert (sonst sieht man es ja nicht)
        if ((e.target as HTMLInputElement).checked)
          this.game.showNotification("Popups aktiviert!", "success");
      });
    }

    if (desktopCheck) {
      desktopCheck.addEventListener("change", (e) => {
        const isActive = (e.target as HTMLInputElement).checked;
        this.game.settingsDesktop = isActive;
        localStorage.setItem("setting_desktop", String(isActive));

        if (isActive) {
          // Browser um Erlaubnis fragen
          if ("Notification" in window) {
            Notification.requestPermission().then((permission) => {
              if (permission === "granted") {
                new Notification("Smiley Clicker", {
                  body: "Desktop-Benachrichtigungen aktiviert!",
                  icon: "smiley.png",
                });
              } else {
                // Wenn abgelehnt, Haken wieder rausnehmen
                (e.target as HTMLInputElement).checked = false;
                this.game.settingsDesktop = false;
                localStorage.setItem("setting_desktop", "false");
                this.game.showNotification("Berechtigung verweigert.", "error");
              }
            });
          } else {
            this.game.showNotification("Browser unterstützt keine Notis.", "error");
            (e.target as HTMLInputElement).checked = false;
          }
        }
      });
    }

    // 3. Modal & Speicher Buttons
    openSettingsButton?.addEventListener("click", (e) => {
      e.preventDefault();
      this.game.saveSystem.save();
      this.game.showNotification(
        "💾 Spielstand erfolgreich gespeichert.",
        "success",
      );
      const savedData = localStorage.getItem("smileyGameSave");
      if (saveDataTextarea) {
        saveDataTextarea.value = savedData || "";
      }
      if (settingsModal) settingsModal.style.display = "flex";
    });

    closeSettingsButton?.addEventListener("click", () => {
      if (settingsModal) settingsModal.style.display = "none";
    });

    exportButton?.addEventListener("click", () => {
      this.game.saveSystem.save();
      const saveData = localStorage.getItem("smileyGameSave");
      if (saveData && saveDataTextarea) {
        saveDataTextarea.value = saveData;
        try {
          navigator.clipboard.writeText(saveData).then(
            () => {
              this.game.showNotification(
                "Spielstand in Zwischenablage kopiert.",
                "success",
              );
            },
            () => {
              // Fallback
              if (document.execCommand && saveDataTextarea.select) {
                saveDataTextarea.select();
                document.execCommand("copy");
                this.game.showNotification("Spielstand kopiert.", "success");
              }
            },
          );
        } catch (err) {
          // Fallback 2
          if (document.execCommand && saveDataTextarea.select) {
            saveDataTextarea.select();
            document.execCommand("copy");
          }
        }
      }
    });

    importButton?.addEventListener("click", () => {
      const saveData = saveDataTextarea?.value.trim();
      if (
        saveData &&
        confirm(
          "Möchtest du diesen Spielstand wirklich importieren? Dein aktueller Fortschritt wird überschrieben.",
        )
      ) {
        if (this.game.saveSystem.load(saveData)) {
          this.game.saveSystem.save();
          location.reload();
        } else {
          console.error("Import fehlgeschlagen. Überprüfe den Code.");
          this.game.showNotification("Code ungültig!", "error");
        }
      }
    });
  }

  setupTooltips() {
    const tooltip = this.game.getById("custom-tooltip");
    if (!tooltip) return;

    // Event-Listener für das ganze Dokument delegieren
    document.body.addEventListener("mousemove", (e) => {
      if (tooltip.style.display === "block") {
        // Tooltip folgt der Maus (mit etwas Abstand)
        const offset = 15;
        let left = e.clientX + offset;
        let top = e.clientY + offset;

        // Verhindern, dass Tooltip aus dem Bildschirm ragt
        if (left + tooltip.offsetWidth > window.innerWidth) {
          left = e.clientX - tooltip.offsetWidth - offset;
        }
        if (top + tooltip.offsetHeight > window.innerHeight) {
          top = e.clientY - tooltip.offsetHeight - offset;
        }

        tooltip.style.left = left + "px";
        tooltip.style.top = top + "px";
      }
    });

    // Mouseover-Logik für Elemente mit 'data-tooltip' Attribut
    // Wir nutzen Event Delegation, das spart Performance
    document.body.addEventListener("mouseover", (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>("[data-tooltip-type]");
      if (target) {
        const type = target.dataset.tooltipType;
        const index = target.dataset.index; // Optional, für Arrays
        this.showCustomTooltip(type ?? "", index);
      }
    });

    document.body.addEventListener("mouseout", (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>("[data-tooltip-type]");
      if (target) {
        tooltip.style.display = "none";
      }
    });
  }

  showCustomTooltip(type: string, index?: string): void {
    const tooltip = this.game.getById("custom-tooltip");
    if (!tooltip) return;

    let htmlContent = "";

    // --- TYP 1: GEBÄUDE KAUFEN ---
    if (type === "building") {
      const i = parseInt(index ?? "0", 10);
      const building =
        i === 8
          ? uniqueBuildingsData.find((u) => u.id === "diamond_mine")
          : buildingsData[i];

      if (building) {
        const count = this.game.gameState.buildingCounts[i];
        // Die Diamanten-Mine (unique) hat keine SPS-Werte
        const isRegular = "baseSPS" in building;
        const baseSPS = isRegular
          ? building.baseSPS * (building.prestigeMulti || 1)
          : 0;
        const totalSPS =
          baseSPS * count * this.game.gameState.globalerPrestigeMultiplikator;

        // Kosten berechnen
        let cost = 0;
        const amount = this.game.currentBuyAmount || 1;
        if (i === 8) {
          // Mine ist unique
          cost = this.game.getBuildingCost(i, count);
        } else {
          for (let k = 0; k < amount; k++)
            cost += this.game.getBuildingCost(i, count + k);
        }

        const canAfford = this.game.gameState.aktuelle_smileys >= cost;

        htmlContent = `
                    <h4>${building.name}</h4>
                    <div class="tooltip-stat"><span>Besitz:</span> <span class="highlight-gold">${count}</span></div>
                    ${
                      isRegular
                        ? `<div class="tooltip-stat"><span>Produktion (Basis):</span> <span>${this.game.utils.formatNumber(baseSPS)} SPS</span></div>
                    <div class="tooltip-stat"><span>Gesamt-Beitrag:</span> <span class="highlight-green">+${this.game.utils.formatNumber(totalSPS)} SPS</span></div>`
                        : ""
                    }
                    <hr style="border-color:#555; margin:5px 0;">
                    <div class="tooltip-stat">
                        <span>Kosten (${i === 8 ? "1x" : amount + "x"}):</span> 
                        <span class="${canAfford ? "highlight-green" : "highlight-red"}">${this.game.utils.formatNumber(cost)} Smileys</span>
                    </div>
                    <div style="font-size:0.75rem; color:#aaa; margin-top:5px; font-style:italic;">
                        ${i === 8 ? "Produziert Diamanten." : "Klicke zum Kaufen."}
                    </div>
                `;
      }
    }

    // --- TYP 2: STATS ---
    else if (type === "stats_click") {
      const st = this.game.gameState;
      const fmt = (n: number) => this.game.utils.formatNumber(n);
      htmlContent = `
                <h4>Klick Berechnung</h4>
                <div class="tooltip-stat"><span>Basis-Kraft:</span> <span>${fmt(st.klickKraft)}</span></div>
                <div class="tooltip-stat"><span>Klick-Boni:</span> <span class="highlight-gold">x${st.klickKraftMultiplier.toFixed(2)}</span></div>
                <div class="tooltip-stat"><span>Globaler Multi:</span> <span class="highlight-gold">x${st.globalerPrestigeMultiplikator.toFixed(2)}</span></div>
                <div class="tooltip-stat"><span>Pro Klick:</span> <span class="highlight-green">${fmt(this.game.getClickStrength())}</span></div>
                <div class="tooltip-stat"><span>Combo:</span> <span>x${this.game.comboMulti.toFixed(2)}</span></div>
                <div class="tooltip-stat"><span>Crit:</span> <span>${(st.critChance * 100).toFixed(1)}% für x${st.critDamageMult}</span></div>
                <hr style="border-color:#555; margin:5px 0;">
                <div style="font-size:0.8em; color:#ccc;">
                    Der große Wert ist der Durchschnitt pro Klick mit aktueller Combo und Crit-Chance.
                </div>
            `;
    } else if (type === "stats_sps") {
      htmlContent = `
                <h4>SPS Berechnung</h4>
                <p>Deine Smileys pro Sekunde setzen sich zusammen aus:</p>
                <div class="tooltip-stat"><span>1. Gebäude Basis:</span> <span>${this.game.utils.formatNumber(this.game.getSmileysPerSecond())}</span></div>
                <div class="tooltip-stat"><span>2. Globaler Multi:</span> <span class="highlight-gold">x${this.game.gameState.globalerPrestigeMultiplikator.toFixed(2)}</span></div>
                <hr style="border-color:#555; margin:5px 0;">
                <div style="font-size:0.8em; color:#ccc;">
                    Enthält Boni aus Prestige-Punkten, Resets, Upgrades, Gilden und Skills.
                </div>
            `;
    }

    if (htmlContent) {
      tooltip.innerHTML = htmlContent;
      tooltip.style.display = "block";
    }
  }
}
