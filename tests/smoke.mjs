// Smoke-Test für Smiley Clicker.
// Start: `npm test`  (einmalig vorher `npm install`)
//
// Startet einen lokalen Server, lädt das Spiel in Chromium ohne Zugriff auf
// externe Hosts (Firebase usw.) und führt benannte Checks aus.
// Exit-Code 1, sobald ein Check fehlschlägt.

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const CONTENT_TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

// ---------------------------------------------------------------- Helfer

/** Statischer Server auf einem freien Port. */
export function startServer(root) {
  const server = http.createServer((req, res) => {
    let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
    if (file.endsWith(path.sep)) file = path.join(file, "index.html");
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end();
        return;
      }
      const type = CONTENT_TYPES[path.extname(file)] || "application/octet-stream";
      res.writeHead(200, { "content-type": type }).end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () =>
      resolve({ port: server.address().port, close: () => server.close() }),
    );
  });
}

/**
 * Öffnet das Spiel in einem frischen Browser-Kontext.
 * - `save`: Wert für localStorage.smileyGameSave (vor dem Laden gesetzt)
 * - `errors`: hier landen JS-Fehler (pageerror + console.error, außer
 *   "Failed to load resource", z. B. fehlende config.js/mp3)
 */
async function newGame(browser, port, { save, errors }) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();

  // Alles außer localhost abbrechen (Firebase, Google Fonts, ...)
  await page.route(
    (url) => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname),
    (route) => route.abort(),
  );

  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) {
      errors.push(m.text());
    }
  });

  if (save !== undefined) {
    await page.addInitScript((value) => {
      localStorage.setItem("smileyGameSave", value);
    }, save);
  }

  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForFunction(() => window.gameInstance);
  // Die Initialisierung läuft asynchron weiter: kurz ausklingen lassen,
  // damit Fehler aus init() noch in `errors` landen.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 1000)));
  return page;
}

/** Base64 mit UTF-8-Escape, wie es das Spiel speichert. */
function encodeSave(obj) {
  const utf8 = encodeURIComponent(JSON.stringify(obj)).replace(
    /%([0-9A-F]{2})/g,
    (_, hex) => String.fromCharCode(parseInt(hex, 16)),
  );
  return btoa(utf8);
}

const LEGACY_SAVE = {
  version: "1.0.0",
  aktuelle_smileys: 12345,
  lifetime_smileys: 99999,
  playerName: "Tëst 😀",
  buildingCounts: [3, 1],
};

let failed = 0;

/** Führt einen Check aus und druckt ✓/✗. */
async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n      ${String(e.message).split("\n")[0]}`);
  }
}

// ---------------------------------------------------------------- Läufe

const server = await startServer(ROOT);
const launchOptions = process.env.CHROMIUM_PATH
  ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] }
  : {};
const browser = await chromium.launch(launchOptions);

console.log("Smiley Clicker – Smoke-Test");

try {
  await check("startet ohne JS-Fehler", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler beim Start: ${errors.join(" | ")}`);
  });

  await check("lädt Base64-Spielstand mit Emoji", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { save: encodeSave(LEGACY_SAVE), errors });
    const state = await page.evaluate(() => ({
      name: window.gameInstance.gameState.playerName,
      first: window.gameInstance.gameState.buildingCounts[0],
    }));
    await page.context().close();
    assert.equal(state.name, "Tëst 😀");
    assert.equal(state.first, 3);
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("lädt altes reines JSON", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { save: JSON.stringify(LEGACY_SAVE), errors });
    const first = await page.evaluate(() => window.gameInstance.gameState.buildingCounts[0]);
    await page.context().close();
    assert.equal(first, 3);
  });

  await check("schreibt Base64 beim Speichern", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const result = await page.evaluate(() => {
      const game = window.gameInstance;
      game.gameState.playerName = "Tëst 😀";
      game.saveSystem.save();
      const raw = localStorage.getItem("smileyGameSave");
      return { raw, name: game.saveSystem.decode(raw).playerName };
    });
    await page.context().close();
    assert.ok(!result.raw.startsWith("{"), "Spielstand wurde als reines JSON gespeichert");
    assert.equal(result.name, "Tëst 😀");
  });

  await check("neues Spiel ohne Spielstand startet ohne Fehler", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const counts = await page.evaluate(() => window.gameInstance.gameState.buildingCounts);
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(Array.isArray(counts) && counts.length > 0);
  });

  // --- weitere Checks oberhalb dieser Zeile ergänzen ---
} finally {
  await browser.close();
  server.close();
}

console.log(failed ? `\n${failed} Check(s) fehlgeschlagen` : "\nAlle Checks bestanden");
process.exit(failed ? 1 : 0);
