// js/firebase.d.ts – minimale Typen für das globale `firebase` (Compat-SDK),
// soweit der Code es benutzt. Hinweis: Dieses Global wird aktuell von
// nirgends geladen (siehe docs/NEXT_STEPS.md).

interface FirebaseSnapshot {
  val(): any;
  forEach(callback: (child: FirebaseSnapshot) => void): void;
}

interface FirebaseRef {
  limitToLast(n: number): FirebaseRef;
  on(event: string, callback: (snapshot: FirebaseSnapshot) => void): void;
  off(): void;
  push(value: unknown): Promise<unknown>;
  update(value: unknown): Promise<void>;
}

declare const firebase: {
  apps: unknown[];
  database: {
    (): { ref(path: string): FirebaseRef };
    ServerValue: { TIMESTAMP: unknown };
  };
};
