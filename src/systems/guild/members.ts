// src/systems/guild/members.ts – Gilden-Mitglieder: eigenen Stand melden, Liste anzeigen
// Methoden von GuildSystem (siehe applyMixin).

import { toGuildKey, escapeHtml } from "../../cloud/text";
import type { GuildSystem } from "../GuildSystem";

interface GuildMember {
  name: string;
  smileys: number;
  lastSeen: number;
  donated?: number;
}

export class GuildMembersMixin {
  syncGuildStats(this: GuildSystem): void {
    if (typeof firebase === "undefined" || !this.game.gameState.guildName)
      return;
    const state = this.game.gameState;
    if (!state.guildName || !state.playerId || typeof firebase === "undefined")
      return;

    // Wir säubern den Namen für Firebase
    const safeGuildName = toGuildKey(state.guildName);

    const myMemberRef = firebase
      .database()
      .ref(`guilds/${safeGuildName}/members/${state.playerId}`);

    const myStats = {
      name: state.playerName,
      smileys: Math.floor(state.aktuelle_smileys || 0),
      lastSeen: firebase.database.ServerValue.TIMESTAMP,
    };

    myMemberRef
      .update(myStats)
      .catch((err: unknown) => console.warn("Gilden-Sync Fehler:", err));
  }

  startGuildMemberListener(this: GuildSystem): void {
    const state = this.game.gameState;
    if (typeof firebase === "undefined" || !state.guildName) return;

    const safeGuildName = toGuildKey(state.guildName);

    const membersRef = firebase
      .database()
      .ref(`guilds/${safeGuildName}/members`);

    membersRef.on("value", (snapshot) => {
      const members: GuildMember[] = [];
      snapshot.forEach((child) => {
        members.push(child.val());
      });

      // Sortierung: Wer am meisten gespendet hat, ist Platz 1! 🏆
      members.sort((a, b) => (b.donated || 0) - (a.donated || 0));

      this.renderGuildMemberList(members);
    });
  }

  renderGuildMemberList(this: GuildSystem, members: GuildMember[]): void {
    const listBody = document.getElementById("guild-list-body");
    if (!listBody) return;
    listBody.innerHTML = "";

    members.forEach((member, index) => {
      const row = document.createElement("div");
      row.className = "guild-member-row";
      // Sauberes Flex-Layout für die Spalten
      row.style.cssText =
        "display:flex; justify-content:space-between; align-items:center; padding:8px 5px; border-bottom:1px solid rgba(255,255,255,0.05);";

      const isOnline = Date.now() - member.lastSeen < 5 * 60 * 1000;
      const statusIcon = isOnline ? "🟢" : "⚫";

      // Smileys formatieren
      let scoreDisplay: string | number = member.smileys;
      if (member.smileys >= 1000000000)
        scoreDisplay = (member.smileys / 1000000000).toFixed(2) + "B";
      else if (member.smileys >= 1000000)
        scoreDisplay = (member.smileys / 1000000).toFixed(2) + "M";
      else if (member.smileys >= 1000)
        scoreDisplay = (member.smileys / 1000).toFixed(1) + "k";

      // Spenden formatieren
      let donatedDisplay: string | number = member.donated || 0;
      if (donatedDisplay >= 1000000000)
        donatedDisplay = (donatedDisplay / 1000000000).toFixed(2) + "B";
      else if (donatedDisplay >= 1000000)
        donatedDisplay = (donatedDisplay / 1000000).toFixed(2) + "M";
      else if (donatedDisplay >= 1000)
        donatedDisplay = (donatedDisplay / 1000).toFixed(1) + "k";

      // Den eigenen Namen hervorheben
      const isMe =
        member.name === this.game.gameState.playerName
          ? "color:#009ffd; font-weight:bold;"
          : "color:#fff;";

      row.innerHTML = `
                <div style="flex:1; display:flex; gap:10px; align-items:center;">
                    <span style="color:#aaa; font-size:0.9em; width:20px;">#${index + 1}</span>
                    <span style="${isMe}">
                        ${statusIcon} ${escapeHtml(member.name)}
                    </span>
                </div>
                <div style="flex:1; text-align:right; display:flex; flex-direction:column; align-items:flex-end;">
                    <span style="color:#FFD700; font-size:0.9em;">🪙 ${scoreDisplay}</span>
                    <span style="color:#4CAF50; font-size:0.75em; background:rgba(76, 175, 80, 0.1); padding:2px 6px; border-radius:4px; margin-top:4px; border:1px solid rgba(76, 175, 80, 0.3);">
                        Gespendet: ${donatedDisplay}
                    </span>
                </div>
            `;
      listBody.appendChild(row);
    });
  }
}
