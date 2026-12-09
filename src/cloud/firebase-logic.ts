// Einstieg der Cloud-Anbindung (wird von SG.ts lazy geladen, optional).
// Setzt zusammen: Anmeldung (auth), Cloud-Spielstand (cloudSave), Gilden (guildAccess)
// und die Compat-Schicht für das alte globale `firebase` (Chat, Gilden, Boss).

import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
  getDatabase, ref, push, update, query, limitToLast,
  onValue, onChildAdded, runTransaction, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { readFirebaseConfig } from "./config";
import { createAuth } from "./auth";
import { createCloudSave, offerCloudSave } from "./cloudSave";
import { createGuildAccess } from "./guildAccess";
import { createFirebaseCompat } from "./firebaseCompat";

async function initCloud(firebaseConfig: object): Promise<void> {
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  const rtdb = getDatabase(app);

  // Der Cloud-Stand wird erst nach dem Login angeboten; `cloud` steht dann schon.
  const cloud: { loadFromCloud?: () => Promise<unknown> } = {};
  const session = createAuth(app, () => offerCloudSave(cloud.loadFromCloud!));
  await session.ensureSignedIn();
  const save = createCloudSave(app, session.auth);
  cloud.loadFromCloud = save.loadFromCloud;
  const guilds = createGuildAccess(session.auth, rtdb);

  // ChatSystem, GuildSystem und guild/boss benutzen das alte globale `firebase`
  // (Compat-API). Diese Schicht stellt es auf Basis der modularen SDK bereit.
  window.firebase = createFirebaseCompat(
    { ref, query, limitToLast, onValue, onChildAdded, push, update, runTransaction, serverTimestamp, getApps },
    rtdb,
  );

  window.cloudSystem = {
    getUser: session.getUser,
    getUid: session.getUid,
    login: session.login,
    logout: session.logout,
    loadFromCloud: save.loadFromCloud,
    saveToCloud: save.saveToCloud,
    joinGuild: guilds.joinGuild,
    checkUserGuild: guilds.checkUserGuild,
  };

  session.watchPlayerId();

  // Dieses Modul wird erst nach dem Seitenstart geladen: DOMContentLoaded ist dann oft schon vorbei.
  const bindButtons = () => {
    document.getElementById("google-login-btn")?.addEventListener("click", session.login);
    document.getElementById("google-logout-btn")?.addEventListener("click", session.logout);

    const joinBtn = document.getElementById("join-guild-btn");
    const inputField = document.getElementById("guild-name-input") as HTMLInputElement | null;
    if (joinBtn && inputField) {
      joinBtn.addEventListener("click", () => {
        const name = inputField.value.trim();
        if (name) guilds.joinGuild(name);
      });
    }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindButtons);
  else bindButtons();

  // Erst jetzt melden: Anmeldung, firebase und cloudSystem sind bereit.
  window.dispatchEvent(new Event("firebase-ready"));
}

const firebaseConfig = readFirebaseConfig();
if (firebaseConfig) await initCloud(firebaseConfig);
else console.warn("Firebase-Werte fehlen (.env.local) – Cloud-Funktionen sind deaktiviert.");
