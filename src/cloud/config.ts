// Die Firebase-Werte kommen aus Umgebungsvariablen (.env.local, siehe .env.example)
// und werden beim Build eingebaut. Ohne sie bleibt die Cloud aus (null).

export function readFirebaseConfig(): object | null {
  const env = import.meta.env;
  if (!env.VITE_FIREBASE_API_KEY) return null;
  return {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    databaseURL: env.VITE_FIREBASE_DATABASE_URL,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
}
