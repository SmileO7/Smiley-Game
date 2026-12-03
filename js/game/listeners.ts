// js/game/listeners.js – Event-Listener, Settings-Dialog und Tooltips
// Methoden von SmileyGame (siehe applyMixin in SG.ts).

import {
  buildingsData,
  uniqueBuildingsData,
} from "../../data.js";

import type { SmileyGame } from "../SG";

export class ListenersMixin {
  setupMainEventListeners(this: SmileyGame) {

    // --- 1. NAVBAR HANDLER ---
    const navHome = document.getElementById("nav-home");
    if (navHome) {
      navHome.addEventListener("click", (e) => {
        e.preventDefault();
        this.switchView("home");
      });
    }

    const navPrestige = document.getElementById("nav-prestige");
    if (navPrestige) {
      navPrestige.addEventListener("click", (e) => {
        e.preventDefault();
        this.openModal("prestige-shop-modal");
        this.updatePrestigeUI();
      });
    }

    // --- 2. GLOBALE LISTENER ---
    window.addEventListener("beforeunload", () => {
      this.saveSystem.save();
    });

    const smileyBtn = document.getElementById("smiley_button");
    if (smileyBtn)
      smileyBtn.addEventListener("click", (e) => this.klickeSmiley(e));

    // --- 3. FEATURE BUTTONS ---

    // Wiki / Smileypedia Button
    // Wiki / Smileypedia Button
    const btnWiki = document.getElementById("open_wiki_btn");
    if (btnWiki) {
      btnWiki.addEventListener("click", (e) => {
        e.preventDefault();
        this.openWiki();
      });
    } else {
      console.error("❌ Button open_wiki_btn nicht gefunden!");
    }

    // Wiki Close Button
    const closeWikiBtn = document.getElementById("close-wiki-button");
    if (closeWikiBtn) {
      closeWikiBtn.addEventListener("click", () => {
        this.closeModal("wiki-modal");
      });
    } else {
      console.error("❌ Close-Button close-wiki-button nicht gefunden!");
    }

    // Pet Shop
    const btnPets = document.getElementById("open_pet_shop_button");
    if (btnPets) {
      btnPets.addEventListener("click", (e) => {
        e.preventDefault();
        this.updatePetButtons();
        this.openModal("pet-shop-modal");
      });
    } else {
      console.error("❌ Button open_pet_shop_button nicht gefunden!");
    }

    // Mine
    const btnMine = document.getElementById("open_diamond_mine_button");
    if (btnMine) {
      btnMine.addEventListener("click", (e) => {
        e.preventDefault();
        this.updateDiamondMineStatus();
        this.openModal("diamond-mine-modal");
      });
    }

    // Gilden
    const btnGuilds = document.getElementById("open_guilds_button");
    if (btnGuilds) {
      btnGuilds.addEventListener("click", (e) => {
        e.preventDefault();
        this.renderGuildsContent();
        this.openModal("guilds-modal");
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
              this.closeModal("blackmarket-modal");
            });
          }

          // Overlay Click Listener
          bmModal.addEventListener("click", (e) => {
            if (e.target === bmModal) {
              this.closeModal("blackmarket-modal");
            }
          });
        }

        // Modal öffnen
        this.openModal("blackmarket-modal");

        // Inhalt rendern
        if (this.gemSystem) {
          this.gemSystem.renderGemShop("gem_shop_container_main");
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
        this.openModal("settings-modal");
      });
    }

    // Settings Close Button
    const closeSettingsBtn = document.getElementById("close-settings-button");
    if (closeSettingsBtn) {
      closeSettingsBtn.addEventListener("click", () => {
        this.closeModal("settings-modal");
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
              this.closeModal("wardrobe-modal");
            });
          }

          // Overlay Click Listener
          wModal.addEventListener("click", (e) => {
            if (e.target === wModal) {
              this.closeModal("wardrobe-modal");
            }
          });
        }

        // Modal öffnen
        this.openModal("wardrobe-modal");

        // Inhalt rendern
        if (this.skinSystem) {
          this.skinSystem.renderWardrobe();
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
        this.createInfoAchievementElements();
        this.openModal("achievements_info_modal");
      });
    }

    // Skill Tree Button (im Prestige Shop)
    const btnSkillTree = document.getElementById("open_skill_tree_button");
    if (btnSkillTree) {
      btnSkillTree.addEventListener("click", () => {
        this.closeModal("prestige-shop-modal");
        this.openModal("skill_tree_modal");
      });
    }

    // Prestige Reset Button
    const btnPrestigeReset = document.getElementById(
      "prestige_reset_button_page",
    );
    if (btnPrestigeReset) {
      btnPrestigeReset.addEventListener("click", () => {
        this.openPrestigeConfirmModal();
      });
    }

    // --- 4. SCHLIESSEN-BUTTONS ---
    const closeMap: Record<string, string> = {
      "close-pet-shop-button": "pet-shop-modal",
      close_diamond_mine_button: "diamond-mine-modal",
      close_guilds_button: "guilds-modal",
      close_achievements_button: "achievements_info_modal",
    };

    Object.keys(closeMap).forEach((btnId) => {
      const btn = document.getElementById(btnId);
      if (btn) {
        btn.addEventListener("click", () => {
          this.closeModal(closeMap[btnId]);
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

        this.selectedBuyAmount = parseInt(btn.dataset.amount ?? "1", 10);
        this.currentBuyAmount = this.selectedBuyAmount;
        this.updateBuildingUI();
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
          this.kaufeMehrereGebaeude(index, this.currentBuyAmount || 1);
        }
      });
    }

  }

  setupPrestigeButtons(this: SmileyGame) {
    return this.prestigeSystem.setupPrestigeButtons();
  }

  respecPrestigeUpgrades(this: SmileyGame) {
    return this.prestigeSystem.respecPrestigeUpgrades();
  }

  setupInfoPageEventListeners(this: SmileyGame) {
    return this.wikiSystem.setupInfoPageEventListeners();
  }

  setupSettingsModalListeners(this: SmileyGame) {
    const settingsModal = this.getById("settings-modal");
    const openSettingsButton = this.getById("open-settings-button");
    const closeSettingsButton = this.getById("close-settings-button");
    const exportButton = this.getById("export-save-button");
    const importButton = this.getById("import-save-button");
    const saveDataTextarea = this.getById("save-data-textarea") as HTMLTextAreaElement | null;

    // Audio Inputs
    const musicVolumeSlider = this.getById("music-volume") as HTMLInputElement | null;
    const soundVolumeSlider = this.getById("sound-volume") as HTMLInputElement | null;

    // --- NEU: Benachrichtigungs Inputs ---
    const toastCheck = this.getById("setting-toast-toggle") as HTMLInputElement | null;
    const desktopCheck = this.getById("setting-desktop-toggle") as HTMLInputElement | null;

    // 1. Audio Listener
    if (musicVolumeSlider) {
      musicVolumeSlider.addEventListener("input", (e) => {
        localStorage.setItem("musicVolume", (e.target as HTMLInputElement).value);
        this.soundSystem.setzeLautstaerke();
      });
    }
    if (soundVolumeSlider) {
      soundVolumeSlider.addEventListener("input", (e) => {
        localStorage.setItem("soundVolume", (e.target as HTMLInputElement).value);
        this.soundSystem.setzeLautstaerke();
      });
    }

    // 2. Benachrichtigungs Listener (NEU)
    if (toastCheck) {
      toastCheck.addEventListener("change", (e) => {
        this.settingsToasts = (e.target as HTMLInputElement).checked;
        localStorage.setItem("setting_toasts", String((e.target as HTMLInputElement).checked));
        // Feedback nur wenn aktiviert (sonst sieht man es ja nicht)
        if ((e.target as HTMLInputElement).checked)
          this.showNotification("Popups aktiviert!", "success");
      });
    }

    if (desktopCheck) {
      desktopCheck.addEventListener("change", (e) => {
        const isActive = (e.target as HTMLInputElement).checked;
        this.settingsDesktop = isActive;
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
                this.settingsDesktop = false;
                localStorage.setItem("setting_desktop", "false");
                this.showNotification("Berechtigung verweigert.", "error");
              }
            });
          } else {
            this.showNotification("Browser unterstützt keine Notis.", "error");
            (e.target as HTMLInputElement).checked = false;
          }
        }
      });
    }

    // 3. Modal & Speicher Buttons
    openSettingsButton?.addEventListener("click", (e) => {
      e.preventDefault();
      this.saveSystem.save();
      this.showNotification(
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
      this.saveSystem.save();
      const saveData = localStorage.getItem("smileyGameSave");
      if (saveData && saveDataTextarea) {
        saveDataTextarea.value = saveData;
        try {
          navigator.clipboard.writeText(saveData).then(
            () => {
              this.showNotification(
                "Spielstand in Zwischenablage kopiert.",
                "success",
              );
            },
            () => {
              // Fallback
              if (document.execCommand && saveDataTextarea.select) {
                saveDataTextarea.select();
                document.execCommand("copy");
                this.showNotification("Spielstand kopiert.", "success");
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
        if (this.saveSystem.load(saveData)) {
          this.saveSystem.save();
          location.reload();
        } else {
          console.error("Import fehlgeschlagen. Überprüfe den Code.");
          this.showNotification("Code ungültig!", "error");
        }
      }
    });
  }

  setupTooltips(this: SmileyGame) {
    const tooltip = this.getById("custom-tooltip");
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

  showCustomTooltip(this: SmileyGame, type: string, index?: string): void {
    const tooltip = this.getById("custom-tooltip");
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
        const count = this.gameState.buildingCounts[i];
        // Die Diamanten-Mine (unique) hat keine SPS-Werte
        const isRegular = "baseSPS" in building;
        const baseSPS = isRegular
          ? building.baseSPS * (building.prestigeMulti || 1)
          : 0;
        const totalSPS =
          baseSPS * count * this.gameState.globalerPrestigeMultiplikator;

        // Kosten berechnen
        let cost = 0;
        const amount = this.currentBuyAmount || 1;
        if (i === 8) {
          // Mine ist unique
          cost = this.getBuildingCost(i, count);
        } else {
          for (let k = 0; k < amount; k++)
            cost += this.getBuildingCost(i, count + k);
        }

        const canAfford = this.gameState.aktuelle_smileys >= cost;

        htmlContent = `
                    <h4>${building.name}</h4>
                    <div class="tooltip-stat"><span>Besitz:</span> <span class="highlight-gold">${count}</span></div>
                    ${
                      isRegular
                        ? `<div class="tooltip-stat"><span>Produktion (Basis):</span> <span>${this.utils.formatNumber(baseSPS)} SPS</span></div>
                    <div class="tooltip-stat"><span>Gesamt-Beitrag:</span> <span class="highlight-green">+${this.utils.formatNumber(totalSPS)} SPS</span></div>`
                        : ""
                    }
                    <hr style="border-color:#555; margin:5px 0;">
                    <div class="tooltip-stat">
                        <span>Kosten (${i === 8 ? "1x" : amount + "x"}):</span> 
                        <span class="${canAfford ? "highlight-green" : "highlight-red"}">${this.utils.formatNumber(cost)} Smileys</span>
                    </div>
                    <div style="font-size:0.75rem; color:#aaa; margin-top:5px; font-style:italic;">
                        ${i === 8 ? "Produziert Diamanten." : "Klicke zum Kaufen."}
                    </div>
                `;
      }
    }

    // --- TYP 2: STATS ---
    else if (type === "stats_sps") {
      htmlContent = `
                <h4>SPS Berechnung</h4>
                <p>Deine Smileys pro Sekunde setzen sich zusammen aus:</p>
                <div class="tooltip-stat"><span>1. Gebäude Basis:</span> <span>${this.utils.formatNumber(this.getSmileysPerSecond())}</span></div>
                <div class="tooltip-stat"><span>2. Globaler Multi:</span> <span class="highlight-gold">x${this.gameState.globalerPrestigeMultiplikator.toFixed(2)}</span></div>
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
