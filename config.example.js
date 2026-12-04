// Kopiere diese Datei nach public/config.js und trage deine Firebase-Werte ein
// (Firebase-Konsole -> Projekteinstellungen -> Deine Apps -> Web-App).
// public/config.js steht in .gitignore und kommt nicht ins Repo.
// Ohne diese Datei läuft das Spiel normal, nur Login, Cloud-Speicher, Chat und
// Gilden-Sync sind aus (der 404 auf /config.js im Browser ist dann erwartet).
export default {
  apiKey: "DEIN_API_KEY",
  authDomain: "DEIN_PROJEKT.firebaseapp.com",
  databaseURL: "https://DEIN_PROJEKT-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "DEIN_PROJEKT",
  storageBucket: "DEIN_PROJEKT.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000",
};
