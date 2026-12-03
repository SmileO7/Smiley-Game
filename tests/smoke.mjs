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

  // --- weitere Checks oberhalb dieser Zeile ergänzen ---
} finally {
  await browser.close();
  server.close();
}

console.log(failed ? `\n${failed} Check(s) fehlgeschlagen` : "\nAlle Checks bestanden");
process.exit(failed ? 1 : 0);
