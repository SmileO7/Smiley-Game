# Firebase einrichten

Das Spiel nutzt drei Teile von Firebase. Die Werte stehen in `.env.local` (Vorlage: `.env.example`, Werte aus Firebase-Konsole → Projekteinstellungen → Deine Apps). Sie werden beim Build eingebaut, nach einer Änderung also Dev-Server neu starten. Ohne sie läuft das Spiel normal weiter, nur ohne Cloud. Die Werte sind kein Geheimnis (sie stehen im ausgelieferten Spiel); geschützt wird über Regeln und die Domain-Beschränkung des API-Schlüssels. Für einen Build auf GitHub (Actions) legst du dieselben `VITE_FIREBASE_…`-Namen als Repository-Variablen an und gibst sie dem Build-Schritt als `env` mit.

| Teil | Wofür | Pfade |
| --- | --- | --- |
| Authentication | anonyme Anmeldung beim Start, optional Google | – |
| Realtime Database | Chat, Gilden, Gilden-Boss | `chat/global`, `chat/guilds/<Gilde>`, `guilds/<Gilde>/{members,upgrades,boss}` |
| Firestore | Cloud-Spielstand (nur Google-Login) | `users/<uid>` |

## Einmalig in der Firebase-Konsole

1. **Authentication → Sign-in method**: *Anonym* und *Google* aktivieren.
2. **Authentication → Settings → Authorized domains**: die Domain eintragen, auf der das Spiel läuft.
3. **Google Cloud → APIs & Dienste → Anmeldedaten**: den API-Schlüssel auf diese Domain beschränken (Websites).
4. Regeln veröffentlichen (siehe unten).

## Regeln

Die Regeln liegen im Repo: `database.rules.json` (Realtime Database) und `firestore.rules`. Veröffentlichen mit der Firebase-CLI:

```
firebase deploy --only database,firestore
```

Was sie erzwingen:

- Alles nur für angemeldete Nutzer (anonym reicht für Chat und Gilden).
- Der eigene Mitglieds-Eintrag (`guilds/<Gilde>/members/<uid>`) ist nur für den Besitzer beschreibbar.
- Gilden-Chat, Upgrades und Boss schreiben nur Mitglieder dieser Gilde.
- Chat-Nachrichten: höchstens 200 Zeichen, `userId` muss die eigene ID sein, Zeitstempel kommt vom Server, keine Änderungen oder Löschungen.
- Zahlen dürfen nicht negativ sein; unbekannte Felder werden abgelehnt.
- Cloud-Spielstand: nur der Besitzer, nur mit Google-Konto (nicht anonym), nur die Felder `savedGame` und `date`.

Grenzen: Wert wie Smileys, Spenden oder Boss-Schaden meldet der Client selbst. Die Regeln halten Fremde und Unfug draußen, verhindern aber kein Schummeln durch Mitspieler mit Entwickler-Werkzeugen. Wer in eine Gilde will, schreibt seinen Mitglieds-Eintrag selbst; Einladungen gibt es nicht.

## Spieler-ID

Chat, Gilden und Boss laufen unter der Firebase-ID (`gameState.playerId`), die auch anonym existiert. Meldet sich ein anonymer Spieler mit Google an, wird das Konto verknüpft und die ID bleibt gleich. Gibt es das Google-Konto schon (anderes Gerät), wechselt das Spiel in dieses Konto; nach der Anmeldung fragt es, ob der Cloud-Stand den lokalen überschreiben soll.

Gildennamen werden für die Datenbank mit `toGuildKey` (`src/cloud/text.ts`) bereinigt: Buchstaben, Ziffern, `_`, `-`, höchstens 20 Zeichen. Angezeigt wird immer mit `escapeHtml`.
