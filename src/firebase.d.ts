// src/firebase.d.ts – Typ für das globale `firebase`, das
// src/cloud/firebaseCompat.ts (über firebase-logic.js) bereitstellt.
// Ohne Firebase-Werte (.env.local) ist es zur Laufzeit nicht vorhanden (typeof firebase === "undefined").
declare const firebase: import("./cloud/firebaseCompat").CompatFirebase;

/** Schnittstelle, die firebase-logic.ts als `window.cloudSystem` bereitstellt (nur mit Firebase-Werten). */
interface CloudSystem {
  getUid(): string | null;
  getUser(): { uid: string; email: string | null; displayName: string | null } | null;
  login(): Promise<void>;
  logout(): Promise<void>;
  loadFromCloud(): Promise<unknown>;
  saveToCloud(jsonData: unknown): Promise<boolean>;
  checkUserGuild(): Promise<{ name: string; data: any } | null>;
  joinGuild(guildName: string): Promise<void>;
}

interface Window {
  cloudSystem?: CloudSystem;
  firebase?: typeof firebase;
}
