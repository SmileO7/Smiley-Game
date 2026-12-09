// Gilden-Beitritt und Mitgliedschaftsprüfung in der Realtime Database.
// Der Gilden-Schlüssel kommt aus toGuildKey, damit er zu den übrigen Stellen
// und zu den Datenbank-Regeln passt.

import type { Auth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { ref, get, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import type { Database } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { toGuildKey } from "./text";

export function createGuildAccess(auth: Auth, rtdb: Database) {
  return {
    joinGuild: async (guildName: string): Promise<void> => {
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
    },
  };
}
