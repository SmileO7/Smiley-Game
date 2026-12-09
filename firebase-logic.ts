// --- IMPORTS ---
import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
  getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged,
  signInAnonymously, linkWithPopup, signInWithCredential,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import {
  getDatabase, ref, get, set, push, update, query, limitToLast,
  onValue, onChildAdded, runTransaction, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { createFirebaseCompat } from "./js/cloud/firebaseCompat";
import { toGuildKey } from "./js/cloud/text";
// Die Firebase-Werte kommen aus Umgebungsvariablen (.env.local, siehe .env.example)
// und werden beim Build eingebaut. Ohne sie bleibt die Cloud aus.
const env = import.meta.env;
const firebaseConfig: object | null = env.VITE_FIREBASE_API_KEY
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: env.VITE_FIREBASE_DATABASE_URL,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }
  : null;
if (!firebaseConfig) console.warn("Firebase-Werte fehlen (.env.local) – Cloud-Funktionen sind deaktiviert.");

async function initCloud(firebaseConfig: object) {

// 1. Initialisierung (Verhindert "No App created" Fehler)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app);
const rtdb = getDatabase(app); // WICHTIG: rtdb hier definieren!
const provider = new GoogleAuthProvider();

// Chat, Gilden und Boss brauchen einen angemeldeten Nutzer (siehe database.rules.json).
// Wer sich nicht mit Google anmeldet, wird anonym angemeldet und behält dieselbe ID,
// solange der Browser-Speicher bleibt. Ein späterer Google-Login verknüpft dieses Konto.
await new Promise<void>((resolve) => {
  const off = onAuthStateChanged(auth, () => { off(); resolve(); });
});
if (!auth.currentUser) {
  try {
    await signInAnonymously(auth);
  } catch (error) {
    console.warn("Anonyme Anmeldung fehlgeschlagen (in der Firebase-Konsole aktivieren?):", error);
  }
}

// ChatSystem, GuildSystem und guild/boss.js benutzen das alte globale `firebase`
// (Compat-API). Diese Schicht stellt es auf Basis der modularen SDK bereit.
window.firebase = createFirebaseCompat(
  { ref, query, limitToLast, onValue, onChildAdded, push, update, runTransaction, serverTimestamp, getApps },
  rtdb,
);

// Gilden-Beitritt (rtdb). Der Gilden-Schlüssel kommt aus toGuildKey, damit er zu den
// übrigen Stellen und zu den Datenbank-Regeln passt.
const joinGuild = async (guildName: string): Promise<void> => {
    const user = auth.currentUser;
    const game = window.gameInstance;
    if (!user || !game) return;
    const displayName = guildName.trim().slice(0, 20);
    const key = toGuildKey(displayName);
    if (!key) {
        alert("Bitte gib einen gültigen Gildennamen ein.");
        return;
    }
    if (game.gameState.guildName) {
        alert("Du bist schon in einer Gilde.");
        return;
    }
    try {
        await set(ref(rtdb, `guilds/${key}/members/${user.uid}`), {
            role: "Member",
            joinedAt: Date.now(),
            name: game.gameState.playerName || "Smiley",
            smileys: Math.floor(game.gameState.aktuelle_smileys || 0),
            lastSeen: Date.now(),
        });
        game.gameState.guildName = displayName;
        game.speichereSpiel();
        location.reload(); // Seite neu laden, um UI zu refreshen
    } catch (error) {
        alert("Fehler beim Beitritt: " + (error as Error).message);
    }
};

/** Nach einem Google-Login: Cloud-Stand laden, aber nie still den lokalen überschreiben. */
async function offerCloudSave(): Promise<void> {
    const game = window.gameInstance;
    const cloudData = await window.cloudSystem!.loadFromCloud();
    if (!cloudData || !game) return;
    const ok = window.confirm(
        "Es gibt einen Cloud-Spielstand für dieses Konto.\n\n" +
        "OK: Cloud-Stand laden (der lokale Fortschritt auf diesem Gerät wird überschrieben).\n" +
        "Abbrechen: lokalen Stand behalten (der nächste Cloud-Save ersetzt dann den Cloud-Stand).",
    );
    if (!ok) return;
    game.loadGame(cloudData);
    game.updateUI();
}

window.cloudSystem = {
    joinGuild,
    // Nur echte (Google-)Konten zählen als "angemeldet" für Cloud-Speicher und Anzeige.
    getUser: () => (auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser : null),
    // Die ID für Chat und Gilden (auch anonym vorhanden).
    getUid: () => auth.currentUser?.uid ?? null,

    login: async () => {
        try {
            const current = auth.currentUser;
            if (current && current.isAnonymous) {
                // Anonymes Konto behalten und mit Google verknüpfen (gleiche ID).
                try {
                    await linkWithPopup(current, provider);
                } catch (error) {
                    if ((error as { code?: string }).code !== "auth/credential-already-in-use") throw error;
                    // Dieses Google-Konto gibt es schon (anderes Gerät): in dieses wechseln.
                    const credential = GoogleAuthProvider.credentialFromError(error);
                    if (!credential) throw error;
                    await signInWithCredential(auth, credential);
                }
            } else {
                await signInWithPopup(auth, provider);
            }
            console.log("Eingeloggt als:", auth.currentUser?.displayName);
            await offerCloudSave();
        } catch (error) {
            console.error("Login Fehler:", error);
        }
    },

    logout: async () => {
        await signOut(auth);
        await signInAnonymously(auth).catch(() => {});
        console.log("Ausgeloggt.");
    },

    // 2. Umbenennen von load zu loadFromCloud (damit der Listener unten funktioniert)
    loadFromCloud: async () => {
        const user = auth.currentUser;
        if (!user) return null;
        try {
            const docSnap = await getDoc(doc(db, "users", user.uid));
            if (docSnap.exists()) {
                return docSnap.data().savedGame;
            }
        } catch (e) {
            console.error("Fehler beim Laden:", e);
        }
        return null;
    },

    // 3. Umbenennen von save zu saveToCloud
    saveToCloud: async (jsonData: unknown) => {
    const user = auth.currentUser;
    if (!user) return Promise.reject(new Error("Nicht eingeloggt")); 

    try {
        await setDoc(doc(db, "users", user.uid), { 
            savedGame: jsonData, 
            date: new Date().toISOString()
        });
        console.log("☁️ Gespeichert in Firestore.");
        return true; // Wichtig für das .then()
    } catch (e) {
        console.error("Fehler beim Speichern:", e);
        throw e; // Wichtig für das .catch()
    }
},

    // Nur die eigene Gilde prüfen (die Regeln erlauben kein Auflisten aller Gilden).
    checkUserGuild: async () => {
        const user = auth.currentUser;
        const guildName = window.gameInstance?.gameState.guildName;
        if (!user || !guildName) return null;
        try {
            const key = toGuildKey(guildName);
            const snapshot = await get(ref(rtdb, `guilds/${key}/members/${user.uid}`));
            if (snapshot.exists()) {
                return { name: guildName, data: { members: { [user.uid]: snapshot.val() } } };
            }
        } catch (error) {
            console.error("Gilden-Check Fehler:", error);
        }
        return null;
    }
};

// --- STATUS ÜBERWACHUNG ---
// Die ID für Chat und Gilden ist die Firebase-ID (bei anonymem und bei Google-Konto).
onAuthStateChanged(auth, (user) => {
    const game = window.gameInstance;
    if (user && game) game.gameState.playerId = user.uid;
    // Der alte Beitritts-Kasten wird nur gebraucht, solange man in keiner Gilde ist.
    const inputCont = document.querySelector<HTMLElement>('.guild-input-container');
    if (inputCont && game?.gameState.guildName) inputCont.style.display = 'none';
});

// Event Listener
// Dieses Modul wird erst nach dem Seitenstart geladen: DOMContentLoaded ist dann oft schon vorbei.
const bindButtons = () => {
    const loginBtn = document.getElementById("google-login-btn");
    const logoutBtn = document.getElementById("google-logout-btn");
    if (loginBtn) loginBtn.addEventListener("click", window.cloudSystem!.login);
    if (logoutBtn) logoutBtn.addEventListener("click", window.cloudSystem!.logout);

    const joinBtn = document.getElementById("join-guild-btn");
    const inputField = document.getElementById("guild-name-input") as HTMLInputElement | null;
    if (joinBtn && inputField) {
        joinBtn.addEventListener("click", () => {
            const name = inputField.value.trim();
            if (name) window.cloudSystem!.joinGuild(name);
        });
    }
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindButtons);
else bindButtons();

// Erst jetzt melden: Anmeldung, firebase und cloudSystem sind bereit.
window.dispatchEvent(new Event("firebase-ready"));
}

if (firebaseConfig) await initCloud(firebaseConfig);
