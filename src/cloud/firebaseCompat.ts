// src/cloud/firebaseCompat.ts
//
// Kompatibilitätsschicht: stellt das alte globale `firebase` (Compat-API)
// auf Basis der modularen Firebase-SDK bereit. ChatSystem, GuildSystem und
// guild/boss.js rufen `firebase.database().ref(...)` auf und kommen so ohne
// Umbau wieder an die Realtime Database.
//
// Unterstützt genau das, was der Code benutzt: ref, limitToLast, on("value" |
// "child_added"), off, push, update, transaction (mit Promise und mit
// Callback) und ServerValue.TIMESTAMP.
//
// Die SDK-Funktionen werden hineingereicht (statt importiert), weil
// firebase-logic.js sie von der CDN lädt – so lässt sich die Schicht auch
// ohne Netzwerk testen.

/** Der Teil der modularen SDK, den die Schicht braucht. */
export interface RtdbApi {
  ref(db: unknown, path: string): unknown;
  query(ref: unknown, ...constraints: unknown[]): unknown;
  limitToLast(n: number): unknown;
  onValue(query: unknown, callback: (snap: any) => void): () => void;
  onChildAdded(query: unknown, callback: (snap: any) => void): () => void;
  push(ref: unknown, value?: unknown): unknown;
  update(ref: unknown, values: object): Promise<void>;
  runTransaction(
    ref: unknown,
    updateFn: (current: any) => unknown,
  ): Promise<{ committed: boolean; snapshot: any }>;
  serverTimestamp(): unknown;
  getApps(): unknown[];
}

export interface CompatSnapshot {
  val(): any;
  forEach(callback: (child: CompatSnapshot) => unknown): boolean;
}

export interface CompatRef {
  limitToLast(n: number): CompatRef;
  on(event: "value" | "child_added", callback: (snap: CompatSnapshot) => void): void;
  off(): void;
  push(value: unknown): Promise<unknown>;
  update(values: object): Promise<void>;
  transaction(
    updateFn: (current: any) => unknown,
    onComplete?: (
      error: Error | null,
      committed: boolean,
      snapshot: CompatSnapshot | null,
    ) => void,
  ): Promise<{ committed: boolean; snapshot: CompatSnapshot }>;
}

export interface CompatFirebase {
  readonly apps: unknown[];
  database: {
    (): { ref(path: string): CompatRef };
    ServerValue: { TIMESTAMP: unknown };
  };
}

export function createFirebaseCompat(api: RtdbApi, db: unknown): CompatFirebase {
  const wrapSnapshot = (snap: any): CompatSnapshot => ({
    val: () => snap.val(),
    // Rückgabewert bleibt erhalten: `true` bricht die Schleife ab (wie im Original).
    forEach: (callback) => snap.forEach((child: any) => callback(wrapSnapshot(child))),
  });

  // `unsubscribers` wird zwischen Ref und abgeleiteten Queries geteilt, damit
  // `ref.off()` auch Listener entfernt, die über `ref.limitToLast(n).on()`
  // registriert wurden (wie im Compat-SDK).
  const wrapRef = (
    baseRef: unknown,
    query: unknown = baseRef,
    unsubscribers: Array<() => void> = [],
  ): CompatRef => ({
    limitToLast: (n) =>
      wrapRef(baseRef, api.query(query, api.limitToLast(n)), unsubscribers),

    on(event, callback) {
      const handler = (snap: any) => callback(wrapSnapshot(snap));
      if (event === "value") unsubscribers.push(api.onValue(query, handler));
      else if (event === "child_added")
        unsubscribers.push(api.onChildAdded(query, handler));
      else throw new Error(`Nicht unterstütztes Firebase-Event: ${event}`);
    },

    off() {
      unsubscribers.splice(0).forEach((unsubscribe) => unsubscribe());
    },

    push: (value) => Promise.resolve(api.push(baseRef, value)),

    update: (values) => api.update(baseRef, values),

    transaction(updateFn, onComplete) {
      const result = api
        .runTransaction(baseRef, updateFn)
        .then(({ committed, snapshot }) => ({
          committed,
          snapshot: wrapSnapshot(snapshot),
        }));
      if (onComplete) {
        result.then(
          ({ committed, snapshot }) => onComplete(null, committed, snapshot),
          (error) => onComplete(error, false, null),
        );
      }
      return result;
    },
  });

  const database = Object.assign(
    () => ({ ref: (path: string) => wrapRef(api.ref(db, path)) }),
    { ServerValue: { TIMESTAMP: api.serverTimestamp() } },
  );

  return {
    get apps() {
      return api.getApps();
    },
    database,
  };
}
