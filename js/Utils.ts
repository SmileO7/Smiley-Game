import type { GameState } from "./types";

/** Was Utils vom Spiel braucht (SmileyGame erfüllt das). */
interface UtilsHost {
  gameState: GameState;
  utils: Utils;
  saveSystem: { save(): void };
  guildSystem: { checkBossAlarm(): void; updateGuildTimers(): void };
  computeTotalSPS(): number;
  calculatePrestigeEffects(): { offlineBoost: number };
  addSmileys(amount: number): void;
  updateUI(): void;
  playBuySound?: () => void;
  showNotification(message: string, type?: string): void;
  sanityCheck(): void;
  getById(id: string): HTMLElement | null;
  newsTickerSystem: { updateNewsTicker(): void };
  randomEventSystem: { spawnRandomEvent(): void };
}

export class Utils {
  game: UtilsHost;
  pickaxeTimer?: number;

  constructor(game: UtilsHost) {
    this.game = game;
  }

  get gameState(): GameState {
    return this.game.gameState;
  }

  checkOfflineProgress(): void {
    if (!this.gameState.lastSaveTime) return;

    const now = Date.now();
    const diffInMs = now - this.gameState.lastSaveTime;
    const diffInSeconds = Math.floor(diffInMs / 1000);

    // Erst ab 60 Sekunden Abwesenheit anzeigen (nervt sonst beim Neuladen)
    if (diffInSeconds < 60) return;

    // SPS berechnen (damit wir wissen, wie viel man verdient hätte)
    const currentSPS = this.game.computeTotalSPS();
    if (currentSPS <= 0) return;

    const prestige = this.game.calculatePrestigeEffects();

    // Berechnung des Gewinns
    let earned = currentSPS * diffInSeconds;

    // Offline-Boost durch Prestige/Upgrades anwenden
    if (prestige.offlineBoost > 1) {
      earned *= prestige.offlineBoost;
    }

    // 👇 NEU: GEM-BONUS (Zeit-Dehner)
    if ((this.gameState.gemOfflineBonus ?? 0) > 0) {
      earned *= 1 + (this.gameState.gemOfflineBonus ?? 0);
    }

    // Artefakt "Krone des Gierigen": verdoppelt die Offline-Einnahmen
    if ((this.gameState.artifactOfflineBoost ?? 0) > 0) {
      earned *= 1 + (this.gameState.artifactOfflineBoost ?? 0);
    }

    if (earned > 0) {
      // Smileys gutschreiben
      this.game.addSmileys(earned);
      this.game.saveSystem.save(); // Sofort speichern, damit man nicht neu lädt und nochmal kriegt
      this.game.updateUI();

      // --- NEU: Modal anzeigen statt nur Toast ---

      // 1. Zeit formatieren
      let timeString = "";
      if (diffInSeconds < 3600) {
        timeString = `${Math.floor(diffInSeconds / 60)} Minuten`;
      } else {
        const hours = Math.floor(diffInSeconds / 3600);
        const mins = Math.floor((diffInSeconds % 3600) / 60);
        timeString = `${hours} Std ${mins} Min`;
      }

      // 2. Texte ins HTML füllen
      const timeDisplay = document.getElementById("offline-time-display");
      const earnDisplay = document.getElementById("offline-earnings-display");
      const modal = document.getElementById("offline-modal");
      const btn = document.getElementById("close-offline-modal");

      if (timeDisplay) timeDisplay.innerText = timeString;
      if (earnDisplay)
        earnDisplay.innerText = "+" + this.game.utils.formatNumber(earned);

      // 3. Modal öffnen
      if (modal) {
        modal.style.display = "flex";

        // Sound abspielen (optional, falls du einen hast)
        if (this.game.playBuySound) this.game.playBuySound();
      }

      // 4. Button Logik (Schließen)
      if (btn) {
        // removeEventListener verhindert, dass der Button mehrere Events sammelt
        const newBtn = btn.cloneNode(true) as HTMLElement;
        btn.parentNode?.replaceChild(newBtn, btn);

        newBtn.addEventListener("click", () => {
          if (modal) modal.style.display = "none";
          this.game.showNotification(
            "💰 Willkommens-Bonus eingesammelt!",
            "success",
          );
        });
      }
    }
  }

  formatNumber(num: number): string {
    if (typeof num !== "number" || isNaN(num)) return "0";
    if (num < 1000) return Math.floor(num).toString();
    const suffixes = [
      "K",
      "M",
      "B",
      "T",
      "Qa",
      "Qi",
      "Sx",
      "Sp",
      "Oc",
      "No",
      "De",
    ];
    let i = 0;
    while (num >= 1000 && i < suffixes.length) {
      num /= 1000;
      i++;
    }
    return num.toFixed(2) + (i > 0 ? suffixes[i - 1] : "");
  }

  getById(id: string): HTMLElement | null {
    return document.getElementById(id);
  }

  startIntervals(): void {
    // 1. Der Haupt-Loop für SPS (jede Sekunde)
    setInterval(() => {
      this.game.sanityCheck();
      this.game.addSmileys(this.gameState.totalSPS);

      // --- AUTO-HACKEN REGENERATION ---
      const inv = this.gameState.mineInventory;
      const maxPicks = 50;

      if (!this.pickaxeTimer) this.pickaxeTimer = 0;
      this.pickaxeTimer++;

      if (this.pickaxeTimer >= 5) {
        if (inv.pickaxe < maxPicks) {
          inv.pickaxe++;
          const qEl = document.getElementById("qty-pickaxe");
          if (qEl) qEl.innerText = String(inv.pickaxe);
        }
        this.pickaxeTimer = 0;
      }

      // --- GILDEN & SÖLDNER HINTERGRUND-LOGIK ---
      // Boss-Alarm Prüfung (immer aktiv)
      if (this.game.guildSystem) {
        this.game.guildSystem.checkBossAlarm();
      }

      // KORREKTUR: updateGuildTimers wird jetzt IMMER aufgerufen.
      // Die Methode steuert intern, ob nur die Benachrichtigung (Hintergrund)
      // oder auch das UI (Vordergrund) aktualisiert wird.
      this.game.guildSystem.updateGuildTimers();

      this.game.updateUI();
    }, 1000);

    // 2. Automatisches Speichern (alle 60 Sek)
    setInterval(() => {
      this.game.saveSystem.save();
    }, 60000);

    // 3. News-Ticker Wechsel (alle 30 Sekunden)
    setInterval(() => {
      const ticker = this.game.getById("news-ticker-text");
      if (ticker && ticker.style.color !== "rgb(0, 159, 253)") {
        this.game.newsTickerSystem.updateNewsTicker();
      }
    }, 30000);

    // 4. RNG-Events (Fragezeichen alle 1-3 Minuten)
    setInterval(() => {
      if (Math.random() < 0.3) {
        this.game.randomEventSystem.spawnRandomEvent();
      }
    }, 60000);
  }

  produzierePassiveErträge(): void {
    const actualSPS = this.game.computeTotalSPS();
    if (actualSPS > 0) {
      this.game.addSmileys(actualSPS);
    }

    // Falls du eine "Automatische Diamanten-Generierung" hast (z.B. durch ein Shop-Upgrade),
    // gehört die Logik hier hin, aber NICHT basierend auf Gebäude-Index 8.
    if (this.gameState.autoDiamondMineUnlocked) {
      // Beispiel: 1 Diamant pro Sekunde (oder mehr)
      this.gameState.diamanten += 1;
    }

    this.game.updateUI();
  }
}
