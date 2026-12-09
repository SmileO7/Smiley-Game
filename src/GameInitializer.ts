// src/GameInitializer.ts

import { SaveSystem } from "./systems/SaveSystem";
import { InputSystem } from "./systems/InputSystem";
import { ModalSystem } from "./systems/ModalSystem";
import { DiamondMine } from "./systems/DiamondMine";
import { GuildSystem } from "./systems/GuildSystem";
import { PetSystem } from "./systems/PetSystem";
import { ChatSystem } from "./systems/ChatSystem";
import { SoundSystem } from "./systems/SoundSystem";
import { GemSystem } from "./systems/GemSystem";
import { SkinSystem } from "./systems/SkinSystem";
import { WikiSystem } from "./systems/WikiSystem";
import { PrestigeSystem } from "./systems/PrestigeSystem";
import { BuildingSystem } from "./systems/BuildingSystem";
import { ListenerSystem } from "./systems/ListenerSystem";
import { CloudSaveSystem } from "./systems/CloudSaveSystem";
import { RandomEventSystem } from "./systems/RandomEventSystem";
import { NewsTickerSystem } from "./systems/NewsTickerSystem";
import { ActiveSkillSystem } from "./systems/ActiveSkillSystem";
import { ClickSystem } from "./systems/ClickSystem";
import { ProgressSystem } from "./systems/ProgressSystem";
import { UISystem } from "./systems/UISystem";
import { OfflineSystem } from "./systems/OfflineSystem";
import { GameLoopSystem } from "./systems/GameLoopSystem";
import { Mechanicalc } from "./Mechanicalc";
import type { SmileyGame } from "./SG";

export class GameInitializer {
  game: SmileyGame;

  constructor(game: SmileyGame) {
    this.game = game;
  }

  async init() {
    this.registerSystems();
    this.createSystemAliases();
    this.initializeSystems();
    this.initializeGameContent();
    this.setupEventListeners();
    this.startGameProcesses();
    this.initializeOnlineFeatures();

    this.game.updateUI();

    // Zuletzt: braucht alle Boni (applyAllBoni) und ein fertiges UI
    this.game.checkOfflineProgress();
  }

  registerSystems() {
    const game = this.game;

    game.mechanicalc = new Mechanicalc(game);

    game.systems = {
      save: new SaveSystem(game),
      input: new InputSystem(game),
      modal: new ModalSystem(game),

      buildings: new BuildingSystem(game),
      mine: new DiamondMine(game),
      guild: new GuildSystem(game),
      chat: new ChatSystem(game),
      pet: new PetSystem(game),
      sound: new SoundSystem(game),
      gem: new GemSystem(game),
      skin: new SkinSystem(game),
      wiki: new WikiSystem(game),
      prestige: new PrestigeSystem(game),
      listeners: new ListenerSystem(game),
      cloudSave: new CloudSaveSystem(game),
      randomEvents: new RandomEventSystem(game),
      newsTicker: new NewsTickerSystem(game),
      activeSkills: new ActiveSkillSystem(game),
      click: new ClickSystem(game),
      progress: new ProgressSystem(game),
      ui: new UISystem(game),
      offline: new OfflineSystem(game),
      gameLoop: new GameLoopSystem(game),
    };
  }

  createSystemAliases() {
    const game = this.game;
    const systems = game.systems;

    game.saveSystem = systems.save;
    game.inputSystem = systems.input;
    game.modalSystem = systems.modal;

    game.buildingSystem = systems.buildings;
    game.mineSystem = systems.mine;
    game.guildSystem = systems.guild;
    game.chatSystem = systems.chat;
    game.petSystem = systems.pet;
    game.soundSystem = systems.sound;
    game.gemSystem = systems.gem;
    game.skinSystem = systems.skin;
    game.wikiSystem = systems.wiki;
    game.prestigeSystem = systems.prestige;
    game.listenerSystem = systems.listeners;
    game.cloudSaveSystem = systems.cloudSave;
    game.randomEventSystem = systems.randomEvents;
    game.newsTickerSystem = systems.newsTicker;
    game.activeSkillSystem = systems.activeSkills;
    game.clickSystem = systems.click;
    game.progressSystem = systems.progress;
    game.uiSystem = systems.ui;
    game.offlineSystem = systems.offline;
    game.gameLoopSystem = systems.gameLoop;
  }

  initializeSystems() {
    const { game } = this;

    game.saveSystem.init();
    // Der Spielstand speichert nur, was gekauft wurde: Multiplikatoren, Crit-Werte
    // und Gebäude-Boni müssen daraus neu berechnet werden.
    game.applyAllBoni();
    game.modalSystem.init();
    game.inputSystem.init();
  }

  initializeGameContent() {
    const { game } = this;

    game.createBuildingElements();
    game.renderPetShop();
    game.renderSkillUI();
    game.updateGlobalUpgradeUI();
    game.updatePrestigeUI();
    game.soundSystem.ladeAudioEinstellungen();
    game.skinSystem.updateSmileyAppearance();
  }

  setupEventListeners() {
    const { game } = this;

    game.listenerSystem.setupMainEventListeners();
    game.prestigeSystem.setupPrestigeButtons();
    game.listenerSystem.setupSettingsModalListeners();
    game.setupSkillTreeControls();
    game.listenerSystem.setupTooltips();
    game.activeSkillSystem.setupButtons();
  }

  startGameProcesses() {
    const { game } = this;

    game.activeSkillSystem.restoreCooldowns();
    game.activeSkillSystem.checkSkillUnlocks();
    game.startIntervals();
    game.updatePetInterval();
    game.newsTickerSystem.updateNewsTicker();
  }

  initializeOnlineFeatures() {
    const { game } = this;

    game.cloudSaveSystem.init();
    removeOldServiceWorkers();

    const start = () => {
      // Chat und Gilden laufen unter der Firebase-ID (auch anonym), nicht unter der Geräte-ID.
      const uid = window.cloudSystem?.getUid();
      if (uid) game.gameState.playerId = uid;
      game.guildSystem.listenToGuildData();
      game.initChat();
    };

    // `firebase` stellt firebase-logic.js bereit (asynchron, nur mit Firebase-Werten).
    // Ist es noch nicht da, warten wir auf das Signal.
    if (typeof firebase !== "undefined") start();
    else window.addEventListener("firebase-ready", start, { once: true });
  }
}

/** Frühere Versionen haben einen Service Worker registriert; der würde Altes ausliefern. */
function removeOldServiceWorkers(): void {
  navigator.serviceWorker
    ?.getRegistrations()
    .then((registrations) => registrations.forEach((r) => r.unregister()));
}
