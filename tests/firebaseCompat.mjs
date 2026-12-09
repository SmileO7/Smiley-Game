// Prüft die Firebase-Kompatibilitätsschicht gegen eine In-Memory-Attrappe der
// modularen SDK (kein Netzwerk). Aufruf: node tests/firebaseCompat.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// TypeScript-Modul ohne Build laden (funktioniert auch mit Node 20).
const source = readFileSync(
  new URL("../src/cloud/firebaseCompat.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
});
const { createFirebaseCompat } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);

// --- Attrappe: ein Pfad-Speicher mit Listenern ---------------------------
const store = new Map();
const listeners = [];
const TS = { ".sv": "timestamp" };
let apps = [{}];

const snap = (value) => ({
  val: () => value,
  forEach(cb) {
    for (const [key, child] of Object.entries(value || {})) {
      if (cb(snap(child)) === true) return true;
    }
    return false;
  },
});
const notify = (path) =>
  listeners.filter((l) => l.path === path).forEach((l) => l.fire());

const api = {
  ref: (_db, path) => ({ path }),
  query: (ref, ...constraints) => ({ ref: ref.ref || ref, constraints }),
  limitToLast: (n) => ({ limit: n }),
  onValue(q, cb) {
    const path = (q.ref || q).path;
    const l = { path, fire: () => cb(snap(store.get(path))) };
    listeners.push(l);
    l.fire();
    return () => listeners.splice(listeners.indexOf(l), 1);
  },
  onChildAdded(q, cb) {
    const path = (q.ref || q).path;
    const limit = q.constraints?.[0]?.limit ?? Infinity;
    let seen = 0;
    const l = {
      path,
      fire: () => {
        const entries = Object.values(store.get(path) || {});
        entries.slice(Math.max(seen, entries.length - limit)).forEach((v) => cb(snap(v)));
        seen = entries.length;
      },
    };
    listeners.push(l);
    l.fire();
    return () => listeners.splice(listeners.indexOf(l), 1);
  },
  push(ref, value) {
    const list = store.get(ref.path) || {};
    list["k" + Object.keys(list).length] = value;
    store.set(ref.path, list);
    notify(ref.path);
    return Promise.resolve({ key: "k" });
  },
  async update(ref, values) {
    store.set(ref.path, { ...(store.get(ref.path) || {}), ...values });
    notify(ref.path);
  },
  async runTransaction(ref, fn) {
    const next = fn(store.get(ref.path) ?? null);
    if (next === undefined) return { committed: false, snapshot: snap(store.get(ref.path)) };
    store.set(ref.path, next);
    notify(ref.path);
    return { committed: true, snapshot: snap(next) };
  },
  serverTimestamp: () => TS,
  getApps: () => apps,
};

const firebase = createFirebaseCompat(api, {});
let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed++;
  console.log("  ✓", name);
};

console.log("Firebase-Kompatibilitätsschicht");

await test("apps und ServerValue.TIMESTAMP", () => {
  assert.equal(firebase.apps.length, 1);
  apps = [];
  assert.equal(firebase.apps.length, 0);
  apps = [{}];
  assert.equal(firebase.database.ServerValue.TIMESTAMP, TS);
});

await test("update + on('value') liefert val()", async () => {
  const ref = firebase.database().ref("guilds/a/boss");
  const seen = [];
  ref.on("value", (s) => seen.push(s.val()));
  await ref.update({ hp: 5 });
  assert.deepEqual(seen.at(-1), { hp: 5 });
  ref.off();
});

await test("push + limitToLast(2).on('child_added'), off() am Basis-Ref", async () => {
  const ref = firebase.database().ref("chat/global");
  const texts = [];
  ref.limitToLast(2).on("child_added", (s) => texts.push(s.val().text));
  for (const t of ["a", "b", "c"]) await ref.push({ text: t });
  assert.deepEqual(texts, ["a", "b", "c"]);
  ref.off(); // entfernt auch den über limitToLast registrierten Listener
  await ref.push({ text: "d" });
  assert.deepEqual(texts, ["a", "b", "c"]);
});

await test("push gibt ein Promise mit catch zurück", () => {
  const p = firebase.database().ref("chat/x").push({ text: "hi" });
  assert.equal(typeof p.catch, "function");
  return p;
});

await test("transaction: Promise-Form, committed + snapshot", async () => {
  const ref = firebase.database().ref("guilds/a/boss/hp");
  store.set("guilds/a/boss/hp", 100);
  const res = await ref.transaction((hp) => hp - 30);
  assert.equal(res.committed, true);
  assert.equal(res.snapshot.val(), 70);
});

await test("transaction: Abbruch (undefined) -> committed false", async () => {
  const ref = firebase.database().ref("guilds/a/bank");
  store.set("guilds/a/bank", 1);
  const res = await ref.transaction(() => undefined);
  assert.equal(res.committed, false);
});

await test("transaction: Callback-Form (error, committed, snapshot)", async () => {
  const ref = firebase.database().ref("guilds/a/upgrades");
  store.set("guilds/a/upgrades", { level: 1 });
  let args;
  await ref.transaction(
    (d) => ({ level: d.level + 1 }),
    (...a) => (args = a),
  );
  assert.equal(args[0], null);
  assert.equal(args[1], true);
  assert.deepEqual(args[2].val(), { level: 2 });
});

await test("snapshot.forEach: true bricht ab", () => {
  let count = 0;
  const s = snap({ a: 1, b: 2, c: 3 });
  // über die Schicht: Ergebnis von callback wird durchgereicht
  const wrapped = firebase.database().ref("m");
  store.set("m", { a: 1, b: 2, c: 3 });
  wrapped.on("value", (sn) => sn.forEach(() => (++count, true)));
  assert.equal(count, 1);
  wrapped.off();
  assert.equal(s.val().a, 1);
});

await test("unbekanntes Event wirft", () => {
  assert.throws(() => firebase.database().ref("x").on("child_removed", () => {}), /Nicht unterstütztes/);
});

console.log(`\n${passed} Checks bestanden`);
