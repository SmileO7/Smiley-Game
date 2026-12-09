// src/cloud/firebaseSdk.d.ts
//
// Minimale Typen für die Teile der modularen Firebase-SDK (v10.7.1), die
// firebase-logic.ts von der Google-CDN lädt. Die SDK selbst ist keine
// npm-Abhängigkeit, daher beschreiben wir hier nur, was wir wirklich aufrufen.

declare module "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js" {
  export interface FirebaseApp {
    readonly name: string;
  }
  export function initializeApp(options: object): FirebaseApp;
  export function getApp(): FirebaseApp;
  export function getApps(): FirebaseApp[];
}

declare module "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js" {
  import type { FirebaseApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
  export interface User {
    uid: string;
    email: string | null;
    displayName: string | null;
    isAnonymous: boolean;
  }
  export interface Auth {
    readonly currentUser: User | null;
  }
  export class GoogleAuthProvider {
    static credentialFromError(error: unknown): AuthCredential | null;
  }
  export interface AuthCredential {}
  export function getAuth(app?: FirebaseApp): Auth;
  export function signInWithPopup(
    auth: Auth,
    provider: GoogleAuthProvider,
  ): Promise<{ user: User }>;
  export function signInAnonymously(auth: Auth): Promise<{ user: User }>;
  export function linkWithPopup(
    user: User,
    provider: GoogleAuthProvider,
  ): Promise<{ user: User }>;
  export function signInWithCredential(
    auth: Auth,
    credential: AuthCredential,
  ): Promise<{ user: User }>;
  export function signOut(auth: Auth): Promise<void>;
  export function onAuthStateChanged(
    auth: Auth,
    callback: (user: User | null) => void,
  ): () => void;
}

declare module "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js" {
  import type { FirebaseApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
  export interface Firestore {}
  export interface DocumentReference {}
  export interface DocumentSnapshot {
    exists(): boolean;
    data(): any;
  }
  export function getFirestore(app?: FirebaseApp): Firestore;
  export function doc(db: Firestore, path: string, ...segments: string[]): DocumentReference;
  export function setDoc(ref: DocumentReference, data: object): Promise<void>;
  export function getDoc(ref: DocumentReference): Promise<DocumentSnapshot>;
}

declare module "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js" {
  import type { FirebaseApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
  export interface Database {}
  export interface DatabaseReference {}
  export interface DataSnapshot {
    exists(): boolean;
    val(): any;
    forEach(callback: (child: DataSnapshot) => boolean | void): boolean;
  }
  export function getDatabase(app?: FirebaseApp): Database;
  export function ref(db: Database, path?: string): DatabaseReference;
  export function get(query: unknown): Promise<DataSnapshot>;
  export function set(ref: DatabaseReference, value: unknown): Promise<void>;
  export function push(ref: DatabaseReference, value?: unknown): unknown;
  export function update(ref: DatabaseReference, values: object): Promise<void>;
  export function query(ref: unknown, ...constraints: unknown[]): unknown;
  export function limitToLast(n: number): unknown;
  export function onValue(query: unknown, callback: (snap: DataSnapshot) => void): () => void;
  export function onChildAdded(query: unknown, callback: (snap: DataSnapshot) => void): () => void;
  export function runTransaction(
    ref: DatabaseReference,
    updateFn: (current: any) => unknown,
  ): Promise<{ committed: boolean; snapshot: DataSnapshot }>;
  export function serverTimestamp(): unknown;
}
