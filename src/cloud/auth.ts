// Anmeldung: anonym beim Start, optional mit Google (verknüpft das anonyme Konto).

import type { FirebaseApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
  getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged,
  signInAnonymously, linkWithPopup, signInWithCredential,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

export function createAuth(app: FirebaseApp, afterLogin: () => Promise<void>) {
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();

  /** Chat, Gilden und Boss brauchen einen Nutzer (siehe database.rules.json). */
  async function ensureSignedIn(): Promise<void> {
    await new Promise<void>((resolve) => {
      const off = onAuthStateChanged(auth, () => { off(); resolve(); });
    });
    if (auth.currentUser) return;
    try {
      await signInAnonymously(auth);
    } catch (error) {
      console.warn("Anonyme Anmeldung fehlgeschlagen (in der Firebase-Konsole aktivieren?):", error);
    }
  }

  /** Die Firebase-ID ist die Spieler-ID für Chat und Gilden (anonym wie mit Google). */
  function watchPlayerId(): void {
    onAuthStateChanged(auth, (user) => {
      const game = window.gameInstance;
      if (user && game) game.gameState.playerId = user.uid;
      // Der alte Beitritts-Kasten wird nur gebraucht, solange man in keiner Gilde ist.
      const inputCont = document.querySelector<HTMLElement>(".guild-input-container");
      if (inputCont && game?.gameState.guildName) inputCont.style.display = "none";
    });
  }

  return {
    auth,
    ensureSignedIn,
    watchPlayerId,
    // Nur echte (Google-)Konten zählen als "angemeldet" für Cloud-Speicher und Anzeige.
    getUser: () => (auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser : null),
    getUid: () => auth.currentUser?.uid ?? null,

    login: async (): Promise<void> => {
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
        await afterLogin();
      } catch (error) {
        console.error("Login Fehler:", error);
      }
    },

    logout: async (): Promise<void> => {
      await signOut(auth);
      await signInAnonymously(auth).catch(() => {});
      console.log("Ausgeloggt.");
    },
  };
}
