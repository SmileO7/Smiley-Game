// js/firebase.d.ts – Typ für das globale `firebase`, das
// js/cloud/firebaseCompat.ts (über firebase-logic.js) bereitstellt.
// Ohne config.js ist es zur Laufzeit nicht vorhanden (typeof firebase === "undefined").
declare const firebase: import("./cloud/firebaseCompat").CompatFirebase;
