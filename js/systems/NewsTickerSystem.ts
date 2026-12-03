// js/systems/NewsTickerSystem.ts – News-Ticker

import type { SmileyGame } from "../SG";

export class NewsTickerSystem {
  game: SmileyGame;

  constructor(game: SmileyGame) {
    this.game = game;
  }

  updateNewsTicker(manualText: string | null = null): void {
    const ticker = document.getElementById("news-ticker-text");
    if (!ticker) return;

    // 1. Priorität: Manuelle Events (z.B. "Inflation!")
    if (manualText) {
      ticker.innerText = manualText;
      ticker.style.color = "#ff5252"; // Alarm-Rot
      return;
    }

    // 2. Nachrichten-Pool basierend auf Fortschritt sammeln
    let newsOptions = [
      "Eilmeldung: Smileys zur neuen Weltwährung erklärt!",
      "Wissenschaftler bestätigen: Lächeln verlängert das Leben, Klicken verkürzt die Maus-Lebensdauer.",
      "Lokaler Spieler bekommt Finger-Krampf – verklagt Maushersteller.",
      "Börsen-Crash: Investoren verkaufen Gold und kaufen gelbe Pixel.",
      "Gerücht: Gibt es ein geheimes Kuh-Level? Der Entwickler schweigt.",
      "Wettervorhersage: Heiter bis wolkig mit Aussicht auf Diamanten.",
      "Vermisst: Ein trauriges Gesicht. Wurde zuletzt in der Mine gesehen.",
      "Studie: 9 von 10 Zahnärzten empfehlen, mehr Smileys zu sammeln.",
      "Breaking: Unbekanntes Artefakt im Museum fängt an zu leuchten!",
      "Tipp: Iss zwischendurch mal einen Apfel. Das ist gesund.",
    ];

    const smileys = this.game.gameState.aktuelle_smileys;
    const sps = this.game.gameState.totalSPS;
    const clicks = this.game.gameState.totalClicksLifetime;

    // --- Phase 1: Der Anfang (Armut) ---
    if (smileys < 100) {
      newsOptions.push("Spieler sucht Kleingeld unter dem Sofa.");
      newsOptions.push("Nachbarn beschweren sich über Klick-Geräusche.");
    }

    // --- Phase 2: Der Aufstieg ---
    if (smileys > 10000) {
      newsOptions.push("Lokale Wirtschaft boomt dank Smiley-Export.");
      newsOptions.push("Smiley-Aktienkurs steigt um 500%.");
    }

    // --- Phase 3: Reichtum ---
    if (smileys > 1000000) {
      // 1 Million
      newsOptions.push("Spieler kauft sich eine eigene Insel.");
      newsOptions.push("Forbes Liste: Du bist jetzt unter den Top 100.");
      newsOptions.push("Regierung erwägt Smiley-Steuer.");
    }

    // --- Phase 4: Gebäude-Spezifisch ---
    // Cursor (Index 0)
    if (this.game.gameState.buildingCounts[0] > 50) {
      newsOptions.push("Autonomer Mauszeiger entwickelt Bewusstsein.");
    }
    // Oma (Index 1)
    if (this.game.gameState.buildingCounts[1] > 0) {
      newsOptions.push("Omas backen Kekse... äh, Smileys.");
      newsOptions.push("Keks-Markt bricht ein, Smiley-Markt steigt.");
    }
    // Fabrik (Index 4 - Beispiel)
    if (this.game.gameState.buildingCounts[4] > 10) {
      newsOptions.push("Rauchwolken über der Smiley-Fabrik gesichtet.");
      newsOptions.push("Gewerkschaft der Smileys fordert Urlaub.");
    }

    // --- Phase 5: Prestige ---
    if (this.game.gameState.prestigeResets > 0) {
      newsOptions.push("Déjà-vu? Wir haben das doch schon mal gemacht...");
      newsOptions.push("Zeitreisen verursachen Kopfschmerzen, sagen Experten.");
      newsOptions.push("Das Universum fühlt sich heute anders an.");
    }

    // 3. Zufällige Nachricht auswählen und anzeigen
    const randomNews =
      newsOptions[Math.floor(Math.random() * newsOptions.length)];

    // Sanfter Übergang (Fade Effect Simulation via CSS opacity wäre ideal, hier direkt Text)
    ticker.style.opacity = "0";
    setTimeout(() => {
      ticker.innerText = randomNews;
      ticker.style.color = "#009FFD"; // Standard Blau/Cyan
      ticker.style.opacity = "1";
    }, 500);
  }
}
