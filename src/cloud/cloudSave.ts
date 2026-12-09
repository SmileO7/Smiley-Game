// Cloud-Spielstand in Firestore (users/<uid>), nur mit Google-Konto.

import type { FirebaseApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import type { Auth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

export function createCloudSave(app: FirebaseApp, auth: Auth) {
  const db = getFirestore(app);

  return {
    loadFromCloud: async (): Promise<unknown> => {
      const user = auth.currentUser;
      if (!user) return null;
      try {
        const docSnap = await getDoc(doc(db, "users", user.uid));
        if (docSnap.exists()) return docSnap.data().savedGame;
      } catch (e) {
        console.error("Fehler beim Laden:", e);
      }
      return null;
    },

    saveToCloud: async (jsonData: unknown): Promise<boolean> => {
      const user = auth.currentUser;
      if (!user) throw new Error("Nicht eingeloggt");
      try {
        await setDoc(doc(db, "users", user.uid), {
          savedGame: jsonData,
          date: new Date().toISOString(),
        });
        console.log("☁️ Gespeichert in Firestore.");
        return true;
      } catch (e) {
        console.error("Fehler beim Speichern:", e);
        throw e;
      }
    },
  };
}

/** Nach einem Google-Login: Cloud-Stand laden, aber nie still den lokalen überschreiben. */
export async function offerCloudSave(loadFromCloud: () => Promise<unknown>): Promise<void> {
  const game = window.gameInstance;
  const cloudData = await loadFromCloud();
  if (!cloudData || !game) return;
  const ok = window.confirm(
    "Es gibt einen Cloud-Spielstand für dieses Konto.\n\n" +
    "OK: Cloud-Stand laden (der lokale Fortschritt auf diesem Gerät wird überschrieben).\n" +
    "Abbrechen: lokalen Stand behalten (der nächste Cloud-Save ersetzt dann den Cloud-Stand).",
  );
  if (!ok) return;
  game.loadGame(cloudData as Parameters<typeof game.loadGame>[0]);
  game.updateUI();
}
