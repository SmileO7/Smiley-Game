// js/systems/SoundSystem.js

// ================================================================================================================
// === SUB-SYSTEM: AUDIO & SFX (Retro Synthesizer) ===
// ================================================================================================================

/** Was SoundSystem vom Spiel braucht (SmileyGame erfüllt das). */
interface SoundHost {
  getById(id: string): HTMLElement | null;
  settingsToasts: boolean;
  settingsDesktop: boolean;
}

export class SoundSystem {
  game: SoundHost;
  ctx: AudioContext | null;
  masterGain: GainNode | null;
  sfxVolume: number;
  musicVolume: number;

  constructor(gameInstance: SoundHost) {
    this.game = gameInstance;
    this.ctx = null; // AudioContext
    this.masterGain = null;
    this.sfxVolume = 0.5;
    this.musicVolume = 0.3;
    this.init();
    console.log("🔊 SoundSystem (Arcade Synth) geladen.");
  }

  init(): void {
    // Lautstärke laden
    const storedSfx = localStorage.getItem("soundVolume");
    if (storedSfx !== null) this.sfxVolume = parseInt(storedSfx) / 100;

    // AudioContext darf erst nach User-Interaktion starten (Browser-Regel)
    window.addEventListener("mousedown", () => this.checkContext(), {
      once: true,
    });
    window.addEventListener("keydown", () => this.checkContext(), {
      once: true,
    });
  }

  checkContext(): void {
    if (!this.ctx) {
      const AudioContext =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof window.AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
    } else if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  // Hilfsfunktion: Spielt einen Ton
  playTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    volRel = 1.0,
    slideTo: number | null = null,
  ): void {
    if (!this.ctx || this.sfxVolume <= 0) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type; // 'sine', 'square', 'triangle', 'sawtooth'
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

    // Pitch-Slide Effekt (z.B. für "Pew"-Sounds)
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(
        slideTo,
        this.ctx.currentTime + duration,
      );
    }

    const vol = this.sfxVolume * volRel;
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.01,
      this.ctx.currentTime + duration,
    );

    osc.connect(gain);
    gain.connect(this.masterGain!);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  // --- DIE SOUND EFFEKTE ---

  playClick(): void {
    // Sanftes "Plop"
    this.playTone(400, "sine", 0.1, 0.5, 200);
  }

  playCrit(): void {
    // Wuchtigeres "Zack!"
    this.playTone(150, "square", 0.15, 0.4, 50);
    setTimeout(() => this.playTone(200, "sawtooth", 0.1, 0.2), 10); // Layering
  }

  playBuy(): void {
    // Klassisches "Ka-Ching" (Münze)
    this.playTone(1200, "sine", 0.1, 0.4);
    setTimeout(() => this.playTone(2000, "sine", 0.2, 0.4), 80);
  }

  playError(): void {
    // Dumpfes "Buzz"
    this.playTone(150, "sawtooth", 0.2, 0.3, 100);
  }

  playLevelUp(): void {
    // Fanfare "Ta-Da!"
    this.playTone(440, "triangle", 0.1, 0.4); // A4
    setTimeout(() => this.playTone(554, "triangle", 0.1, 0.4), 100); // C#5
    setTimeout(() => this.playTone(659, "triangle", 0.2, 0.4), 200); // E5
    setTimeout(() => this.playTone(880, "square", 0.4, 0.3, 1200), 300); // A5 (lang)
  }

  playLegendary(): void {
    // Epischer Sound für Artefakte/Legendäres
    [300, 400, 500, 600, 800].forEach((f, i) => {
      setTimeout(() => this.playTone(f, "sine", 0.3, 0.3), i * 60);
    });
  }

  updateVolume(val: number): void {
    this.sfxVolume = val / 100;
    this.checkContext();
  }

  // --- Kompatible Kurznamen (werden vom Spiel über game.* aufgerufen) ---
  playClickSound(): void {
    this.playClick();
  }

  playAchievementSound(): void {
    this.playLegendary();
  }

  playLevelUpSound(): void {
    this.playLevelUp();
  }

  playBuySound(): void {
    this.playBuy();
  }

  ladeAudioEinstellungen(): void {
    // 1. Audio laden
    const musicVolume = localStorage.getItem("musicVolume");
    const soundVolume = localStorage.getItem("soundVolume");
    const musicSlider = this.game.getById(
      "music-volume",
    ) as HTMLInputElement | null;
    const soundSlider = this.game.getById(
      "sound-volume",
    ) as HTMLInputElement | null;

    if (musicSlider && musicVolume !== null) musicSlider.value = musicVolume;
    if (soundSlider && soundVolume !== null) soundSlider.value = soundVolume;
    this.setzeLautstaerke();

    // 2. Benachrichtigungen laden (DAS HIER IST WICHTIG)
    const toastSetting = localStorage.getItem("setting_toasts");
    const desktopSetting = localStorage.getItem("setting_desktop");

    const toastCheck = this.game.getById(
      "setting-toast-toggle",
    ) as HTMLInputElement | null;
    const desktopCheck = this.game.getById(
      "setting-desktop-toggle",
    ) as HTMLInputElement | null;

    // Standard: Toasts AN (true), wenn noch nichts gespeichert wurde
    this.game.settingsToasts =
      toastSetting === null ? true : toastSetting === "true";
    this.game.settingsDesktop = desktopSetting === "true";

    if (toastCheck) toastCheck.checked = this.game.settingsToasts;
    if (desktopCheck) desktopCheck.checked = this.game.settingsDesktop;
  }

  setzeLautstaerke(): void {
    const musicVolume =
      parseFloat(localStorage.getItem("musicVolume") || "100") / 100;
    const soundVolume =
      parseFloat(localStorage.getItem("soundVolume") || "100") / 100;
    const musicPlayer = this.game.getById(
      "background-music",
    ) as HTMLMediaElement | null;
    if (musicPlayer) musicPlayer.volume = musicVolume;
    // Klick-Sound wird live generiert, nutzt soundVolume direkt beim Abspielen
  }
}
