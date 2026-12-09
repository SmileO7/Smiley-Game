// js/systems/CloudSaveSystem.ts – Cloud-Knöpfe in den Einstellungen und Auto-Save
//
// Login/Logout und der Firebase-Zugriff selbst liegen in firebase-logic.ts
// (window.cloudSystem). Ohne Firebase-Werte gibt es das nicht, dann passiert hier nichts.

import type { SaveSystem } from "./SaveSystem";

/** Was CloudSaveSystem vom Spiel braucht (SmileyGame erfüllt das). */
interface CloudSaveHost {
  saveSystem: Pick<SaveSystem, "createSaveData">;
  loadGame(saveData?: Parameters<SaveSystem["applySaveData"]>[0]): void;
  showNotification(message: string, type?: string): void;
}

const STATUS_INTERVAL_MS = 1000;
const AUTO_SAVE_INTERVAL_MS = 60000;

export class CloudSaveSystem {
  game: CloudSaveHost;

  constructor(game: CloudSaveHost) {
    this.game = game;
  }

  init(): void {
    document
      .getElementById("cloud-save-btn")
      ?.addEventListener("click", () => this.saveToCloud());
    document
      .getElementById("cloud-load-btn")
      ?.addEventListener("click", () => this.loadFromCloud());

    // firebase-logic wird nachgeladen, der Login-Status ändert sich jederzeit
    setInterval(() => this.updateLoginStatus(), STATUS_INTERVAL_MS);

    setInterval(() => {
      if (window.cloudSystem?.getUser()) this.saveToCloud(true);
    }, AUTO_SAVE_INTERVAL_MS);
  }

  /** Blendet Login- bzw. Cloud-Knöpfe je nach Anmeldung ein. */
  updateLoginStatus(): void {
    const user = window.cloudSystem?.getUser() ?? null;
    const show = (id: string, display: string) => {
      const el = document.getElementById(id);
      if (el) el.style.display = display;
      return el;
    };

    show("google-login-btn", user ? "none" : "inline-block");
    const email = show("user-email-display", user ? "block" : "none");
    if (user && email) email.innerText = "Verbunden als: " + user.email;

    for (const id of ["cloud-save-btn", "cloud-load-btn", "google-logout-btn"]) {
      show(id, user ? "inline-block" : "none");
    }
  }

  /** @param silent Auto-Save: keine Meldung und kein Fehlerfenster */
  saveToCloud(silent = false): void {
    if (!window.cloudSystem) return;

    // Firestore lehnt Felder mit `undefined` ab (z. B. activeSkin in einem neuen
    // Spiel). Der JSON-Umweg lässt sie weg, wie beim lokalen Speichern.
    const data = JSON.parse(JSON.stringify(this.game.saveSystem.createSaveData()));

    window.cloudSystem
      .saveToCloud(data)
      .then(() => {
        if (silent) console.log("☁️ Auto-Save (Leise): OK");
        else this.game.showNotification("☁️ In Cloud gespeichert!", "success");
      })
      .catch((err: Error) => {
        if (!silent) alert("Fehler beim Speichern: " + err.message);
      });
  }

  loadFromCloud(): void {
    window.cloudSystem?.loadFromCloud().then((data) => {
      if (data) {
        this.game.loadGame(data as Parameters<SaveSystem["applySaveData"]>[0]);
      }
    });
  }
}
