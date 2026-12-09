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

// Der Browser kann kein TypeScript laden: getestet wird immer der Vite-Build (dist/).
// Anderes Verzeichnis per SMOKE_ROOT.
const ROOT = path.resolve(
  process.env.SMOKE_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist"),
);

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
    // Wie Vite: Dateien aus public/ liegen im Browser im Wurzelverzeichnis
    if (!fs.existsSync(file)) {
      const pub = path.join(root, "public", path.relative(root, file));
      if (fs.existsSync(pub)) file = pub;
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

/** Wartet, bis `condition()` wahr wird (Polling), sonst Fehler nach `timeoutMs`. */
async function waitUntil(condition, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Bedingung wurde nicht rechtzeitig wahr");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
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

  await check("Spielstand-Import über den Button übernimmt den Code", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const raw = await page.evaluate(() => {
      const game = window.gameInstance;
      game.gameState.playerName = "Importiert";
      game.saveSystem.save();
      const code = localStorage.getItem("smileyGameSave");
      game.gameState.playerName = "Alt";
      game.saveSystem.save();
      return code;
    });
    page.on("dialog", (d) => d.accept());
    await page.evaluate((code) => {
      document.getElementById("save-data-textarea").value = code;
    }, raw);
    const reloaded = page.waitForNavigation();
    await page.evaluate(() => document.getElementById("import-save-button").click());
    await reloaded;
    await page.waitForFunction(() => window.gameInstance);
    const name = await page.evaluate(() => window.gameInstance.gameState.playerName);
    await page.context().close();
    assert.equal(name, "Importiert");
  });

  await check("Klick auf Skill-Button aktiviert den Skill", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const result = await page.evaluate(() => {
      const game = window.gameInstance;
      game.gameState.prestigeResets = 1;
      game.activeSkillSystem.checkSkillUnlocks();
      document.getElementById("btn-skill-frenzy").click();
      return game.gameState.skills.frenzy.active;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(result, true);
  });

  await check("Forschungs-Upgrades wirken (Gebäude-Bonus, Kosten, Combo)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = window.gameInstance;
      const state = game.gameState;
      state.buildingCounts[0] = 10;
      game.applyAllBoni();
      const spsBefore = game.computeTotalSPS();
      const costBefore = game.getBuildingCost(0, 5);

      // ID 6: "Auto-Klicker +25%" (building_mult), ID 12: "Auto-Klicker Kosten -10%"
      state.researchStatus[6] = true;
      game.applyAllBoni();
      const spsAfter = game.computeTotalSPS();

      state.researchStatus[12] = true;
      game.applyAllBoni();
      const costAfter = game.getBuildingCost(0, 5);

      // Ohne Combo-Upgrades ist bei x3 Schluss, mit ID 113 (Limit-Break) geht es höher
      const clicks = (n) => { for (let i = 0; i < n; i++) game.klickeSmiley(null); return game.comboMulti; };
      const comboPlain = clicks(250);
      state.researchStatus[113] = true;
      const comboBoost = clicks(1);
      return { spsBefore, spsAfter, costBefore, costAfter, comboPlain, comboBoost };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(r.spsAfter > r.spsBefore, `SPS ${r.spsBefore} -> ${r.spsAfter}`);
    assert.ok(r.costAfter < r.costBefore, `Kosten ${r.costBefore} -> ${r.costAfter}`);
    assert.equal(r.comboPlain, 3);
    assert.ok(r.comboBoost > 3, `Combo ${r.comboBoost}`);
  });

  await check("Prestige- und Diamanten-Boni wirken (Kosten, Krit, Minen-Ertrag, Effizienz)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = window.gameInstance;
      const state = game.gameState;
      state.buildingCounts[0] = 10;
      state.gesamt_prestige_punkte = 100;
      game.applyAllBoni();
      const base = {
        cost: game.getBuildingCost(0, 5),
        sps: game.computeTotalSPS(),
      };

      // Prestige-Upgrade 100: "Kosten -20%" muss Gebäude verbilligen
      state.prestigeUpgradeStatus[100] = true;
      game.applyAllBoni();
      const costWithPrestige = game.getBuildingCost(0, 5);
      state.prestigeUpgradeStatus[100] = false;

      // Diamanten-Shop: 4 = Krit-Linse, 6 = Diamant-Bohrer, 2 = Prestige-Beschleuniger
      state.diamondShopPurchases = { 4: 3, 6: 1, 2: 1 }; // 4 = alter Mehrfachkauf, zählt nur einmal
      game.applyAllBoni();
      const shop = {
        crit: state.critChance,
        mine: state.diamondMineBoost,
        sps: game.computeTotalSPS(),
      };

      // Minen-Ertrag: Gold-Kachel zahlt mit Bonus mehr aus
      state.mineGrid = Array.from({ length: 25 }, (_, i) => ({ id: i, type: "gold", revealed: false, content: 1000 }));
      state.mineInventory.pickaxe = 5;
      const before = state.aktuelle_smileys;
      game.mineSystem.processTile(0);
      const goldGain = state.aktuelle_smileys - before;
      state.diamondShopPurchases = {};
      return { base, costWithPrestige, shop, goldGain };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(r.costWithPrestige < r.base.cost, `Kosten ${r.base.cost} -> ${r.costWithPrestige}`);
    assert.ok(Math.abs(r.shop.crit - 0.15) < 1e-9, `Krit ${r.shop.crit}`);
    assert.ok(Math.abs(r.shop.mine - 0.5) < 1e-9, `Minen-Boost ${r.shop.mine}`);
    assert.ok(r.shop.sps > r.base.sps, `SPS ${r.base.sps} -> ${r.shop.sps}`);
    assert.equal(r.goldGain, 1500);
  });

  await check("Gems, Haustiere und Gilden-Boni wirken", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = window.gameInstance;
      const state = game.gameState;

      // System-Reboot setzt laufende Skills samt Timern zurück
      state.prestigeResets = 1;
      game.activeSkillSystem.checkSkillUnlocks();
      game.activeSkillSystem.useSkill("frenzy");
      const wasActive = state.skills.frenzy.active;
      state.gems = 100;
      game.gemSystem.buyUpgrade("gem_refresh");
      const btn = document.getElementById("btn-skill-frenzy");
      const reboot = {
        wasActive,
        active: state.skills.frenzy.active,
        btnDisabled: btn.disabled,
        timers: game.activeSkillSystem.timers.size,
      };

      // Schwarzmarkt-Fenster wird nach dem Kauf neu gezeichnet
      const box = document.createElement("div");
      box.id = "gem_shop_container_main";
      document.body.appendChild(box);
      state.gems = 100;
      game.gemSystem.renderGemShop("gem_shop_container_main");
      const before = box.textContent;
      game.gemSystem.buyUpgrade("gem_luck");
      const shopRefreshed = box.textContent !== before;

      // Bello: Beschreibung zeigt Klicks pro Sekunde (= Level)
      state.petsUnlocked = true;
      state.petLevels.pet_dog = 3;
      game.petSystem.renderPetShop();
      const dogText = document.querySelector('.pet-item[data-id="pet_dog"] .pet-desc').textContent;

      // Söldner-XP: Elite-Ausbildung Stufe 5 = +10%
      state.guildMercenaries = [{ id: "m1", name: "T", type: "fighter", level: 1, xp: 0, maxXp: 1000, status: "busy", questId: 1, talents: { choices: {} } }];
      state.guildActiveQuests = [{ id: 1, assignedMerc: "m1", startTime: Date.now() - 1e6, duration: 1, rewards: { mercXP: 100, guildXP: 0, smileys: 0, diamonds: 0, gems: 0 } }];
      state.guildServerUpgrades = { guild_mercs: { level: 5, invested: 0 } };
      game.guildSystem.claimQuest(1);
      return { reboot, shopRefreshed, dogText, mercXp: state.guildMercenaries[0].xp };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.reboot.wasActive, true);
    assert.equal(r.reboot.active, false);
    assert.equal(r.reboot.btnDisabled, false);
    assert.equal(r.reboot.timers, 0);
    assert.ok(r.shopRefreshed, "Schwarzmarkt nach Kauf nicht neu gezeichnet");
    assert.ok(r.dogText.includes("3x"), r.dogText);
    assert.equal(r.mercXp, 110);
  });

  await check("neues Spiel ohne Spielstand startet ohne Fehler", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const counts = await page.evaluate(() => window.gameInstance.gameState.buildingCounts);
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(Array.isArray(counts) && counts.length > 0);
  });

  await check("rendert 15 vollständige Gebäudekarten", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const result = await page.evaluate(() => {
      const cards = [...document.querySelectorAll("#building-grid .building-item")];
      const problems = [];
      cards.forEach((card, i) => {
        const text = (selector) => card.querySelector(selector)?.innerText.trim();
        if (!text(".building-title")) problems.push(`Karte ${i}: Name fehlt`);
        for (const id of [`building-count-${i}`, `building-sps-${i}`, `buy-btn-${i}`]) {
          if (!card.querySelector(`#${id}`)) problems.push(`Karte ${i}: #${id} fehlt`);
        }
        const cost = text(`#buy-cost-${i}`);
        if (!cost || cost === "---" || cost === "...") problems.push(`Karte ${i}: Kosten "${cost}"`);
      });
      return { count: cards.length, problems };
    });
    await page.context().close();
    assert.equal(result.count, 15);
    assert.deepEqual(result.problems, []);
  });

  await check("Kauf erhöht Besitz und senkt Smileys", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const before = await page.evaluate(() => {
      const state = window.gameInstance.gameState;
      state.aktuelle_smileys = 1e9;
      window.gameInstance.updateUI();
      return { smileys: state.aktuelle_smileys, count: state.buildingCounts[0] };
    });
    await page.click("#buy-btn-0");
    const after = await page.evaluate(() => ({
      smileys: window.gameInstance.gameState.aktuelle_smileys,
      count: window.gameInstance.gameState.buildingCounts[0],
    }));
    await page.context().close();
    assert.equal(after.count, before.count + 1);
    assert.ok(after.smileys < before.smileys, "Smileys sind nicht gesunken");
  });

  await check("Kauf ohne Geld ändert nichts", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const result = await page.evaluate(() => {
      const game = window.gameInstance;
      game.gameState.aktuelle_smileys = 0;
      game.updateUI();
      const count0 = game.gameState.buildingCounts[0];
      const disabled = document.getElementById("buy-btn-0").disabled;
      game.kaufeMehrereGebaeude(0, 1);
      return {
        disabled,
        unchanged: game.gameState.buildingCounts[0] === count0,
        smileys: game.gameState.aktuelle_smileys,
      };
    });
    await page.context().close();
    assert.equal(result.disabled, true);
    assert.equal(result.unchanged, true);
    assert.ok(result.smileys >= 0, `Smileys sind negativ: ${result.smileys}`);
  });

  await check("Klick auf Smiley erhöht Smileys", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const before = await page.evaluate(() => window.gameInstance.gameState.aktuelle_smileys);
    await page.click("#smiley_button");
    await page.click("#smiley_button");
    const after = await page.evaluate(() => window.gameInstance.gameState.aktuelle_smileys);
    await page.context().close();
    assert.ok(after > before, `Smileys ${before} -> ${after}`);
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Hotkey 2 kauft Gebäude 2", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const before = await page.evaluate(() => {
      window.gameInstance.gameState.aktuelle_smileys = 1e9;
      return window.gameInstance.gameState.buildingCounts[1];
    });
    await page.keyboard.press("2");
    const after = await page.evaluate(() => window.gameInstance.gameState.buildingCounts[1]);
    await page.context().close();
    assert.equal(after, before + 1);
  });

  await check("Wiki-Seiten rendern", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const empty = await page.evaluate(() => {
      const names = ["buildings", "upgrades", "prestige", "achievements", "pets", "stats", "museum", "gem_empire"];
      const emptyPages = [];
      for (const name of names) {
        window.gameInstance.openWikiPage(name);
        const area = document.getElementById("wiki-content-area");
        if (!area || area.children.length === 0) emptyPages.push(name);
      }
      return emptyPages;
    });
    await page.context().close();
    assert.deepEqual(empty, [], `leere Wiki-Seiten: ${empty.join(", ")}`);
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Prestige-/Skill-UI und Upgrade-Liste ohne Fehler", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const upgrades = await page.evaluate(() => {
      const game = window.gameInstance;
      Object.assign(game.gameState, {
        aktuelle_smileys: 5e6,
        lifetime_smileys: 5e9,
        gesamt_prestige_punkte: 50,
        prestige_punkte_verfügbar: 50,
      });
      for (const name of [
        "updatePrestigeUI", "updatePrestigeUIView", "renderSkillUI", "renderPrestigeTree",
        "drawPrestigeLines", "createPrestigeUpgradeElements", "updateGlobalUpgradeUI",
        "renderMuseum", "updateUI",
      ]) {
        game[name]();
      }
      return document.querySelectorAll("#global-upgrades-container .research-item").length;
    });
    await page.context().close();
    assert.ok(upgrades >= 1, "Upgrade-Liste ist leer");
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Prestige-Baum: 500 Knoten, saubere Verknüpfung, neue Effekte wirken", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = window.gameInstance;
      const U = game.prestigeUpgrades;
      const state = game.gameState;
      const ids = new Set(U.map((u) => u.id));
      const badReq = U.filter((u) => u.requirements.some((q) => !ids.has(q))).length;
      let overlap = 0;
      for (let i = 0; i < U.length; i++)
        for (let j = i + 1; j < U.length; j++)
          if (Math.hypot(U[i].x - U[j].x, U[i].y - U[j].y) < 40) overlap++;

      // neue Effekte: Krit-Schaden und Minen-Ertrag
      const crit = U.find((u) => u.type === "crit_damage");
      const mine = U.find((u) => u.type === "mine_boost");
      game.applyAllBoni();
      const before = { cd: state.critDamageMult, mb: state.diamondMineBoost };
      state.prestigeUpgradeStatus[crit.id] = true;
      state.prestigeUpgradeStatus[mine.id] = true;
      game.applyAllBoni();
      const after = { cd: state.critDamageMult, mb: state.diamondMineBoost };
      state.prestigeUpgradeStatus.fill(false);

      Object.assign(state, { gesamt_prestige_punkte: 50, prestige_punkte_verfügbar: 50 });
      game.renderPrestigeTree();
      const gainAt = (lifetime) => {
        state.lifetime_smileys = lifetime;
        state.gesamt_prestige_punkte = 0;
        return game.calculatePrestigeGain();
      };
      const gain = { low: gainAt(1e8), mid: gainAt(6.54e15), late: gainAt(2.91e23) };
      return {
        gain,
        count: U.length, unique: ids.size, badReq, overlap,
        dom: document.querySelectorAll("#prestige-tree-world .skill-node").length,
        lenStatus: state.prestigeUpgradeStatus.length,
        before, after, critGain: crit.value, mineGain: mine.value,
      };
    });
    await page.context().close();
    assert.equal(r.gain.low, 10, "Kubik-Kurve bis Level 10 unverändert (1e8 -> 10 Punkte)");
    assert.ok(r.gain.mid >= 495 && r.gain.mid <= 505, `Level 500: ${r.gain.mid}`);
    assert.ok(r.gain.late >= 22900 && r.gain.late <= 23100, `Spätkurve: ${r.gain.late}`);
    assert.equal(r.count, 501);
    assert.equal(r.unique, r.count);
    assert.equal(r.badReq, 0, "Requirement verweist auf unbekannte ID");
    assert.equal(r.overlap, 0, "Knoten überlappen");
    assert.equal(r.dom, r.count);
    assert.equal(r.lenStatus, r.count);
    assert.ok(Math.abs(r.after.cd - r.before.cd - r.critGain) < 1e-9, "Krit-Schaden wirkt nicht");
    assert.ok(Math.abs(r.after.mb - r.before.mb - r.mineGain) < 1e-9, "Minen-Ertrag wirkt nicht");
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Prestige-Baum: Suche, Sprungziele und Treffer-Hervorhebung", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    await page.evaluate(() => {
      window.gameInstance.gameState.prestige_punkte_verfügbar = 5;
      window.gameInstance.openModal("skill_tree_modal");
      window.gameInstance.renderPrestigeTree();
    });
    const chips = await page.locator(".tree-jump-chip").count();

    await page.fill("#prestige-tree-search", "krit schaden");
    const first = await page.evaluate(() => {
      const ps = gameInstance.prestigeSystem;
      const container = document.getElementById("prestige-tree-container");
      const target = gameInstance.prestigeUpgrades.find((u) => u.id === ps.treeMatches[0]);
      const toWorld = () => ({
        x: (container.clientWidth / 2 - ps.treeX) / ps.treeZoom,
        y: (container.clientHeight / 2 - ps.treeY) / ps.treeZoom,
      });
      return {
        matches: ps.treeMatches.length,
        allCrit: ps.treeMatches.every((id) => {
          const u = gameInstance.prestigeUpgrades.find((x) => x.id === id);
          return /krit/i.test(u.description);
        }),
        centered: Math.hypot(toWorld().x - target.x, toWorld().y - target.y) < 1,
        dom: document.querySelectorAll(".skill-node.search-match").length,
        current: document.querySelectorAll(".skill-node.search-current").length,
        dimmed: document.querySelectorAll(".skill-node.search-dim").length,
        count: document.getElementById("prestige-tree-search-count").textContent,
      };
    });
    await page.press("#prestige-tree-search", "Enter");
    const idx = await page.evaluate(() => gameInstance.prestigeSystem.treeMatchIndex);
    // Highlight überlebt einen Neuaufbau des Baums
    const afterRender = await page.evaluate(() => {
      gameInstance.renderPrestigeTree();
      return document.querySelectorAll(".skill-node.search-match").length;
    });
    await page.fill("#prestige-tree-search", "gibtesnicht");
    const none = await page.textContent("#prestige-tree-search-count");
    await page.fill("#prestige-tree-search", "");
    const cleared = await page.evaluate(() => document.querySelectorAll(".skill-node.search-dim, .skill-node.search-match").length);
    // Sprung zu einem Sternbild und zum kaufbaren Knoten
    await page.locator(".tree-jump-chip", { hasText: "HIMMELSSTÜRMER" }).click();
    const jump = await page.evaluate(() => gameInstance.prestigeSystem.treeY);
    await page.click("#prestige-tree-jump-available");
    await page.context().close();

    assert.ok(chips >= 13, `Sprungziele: ${chips}`);
    assert.ok(first.matches >= 8, `Treffer: ${first.matches}`);
    assert.ok(first.allCrit, "Treffer passen nicht zur Suche");
    assert.ok(first.centered, "Ansicht ist nicht auf den ersten Treffer zentriert");
    assert.equal(first.dom, first.matches);
    assert.equal(first.current, 1);
    assert.equal(first.dimmed, 501 - first.matches);
    assert.equal(first.count, `1 / ${first.matches}`);
    assert.equal(idx, 1, "Enter springt nicht zum nächsten Treffer");
    assert.equal(afterRender, first.matches);
    assert.equal(none, "Keine Treffer");
    assert.equal(cleared, 0);
    assert.ok(jump > 0, "Sprung zum Sternbild Norden bewegt die Ansicht nicht nach unten");
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Prestige-Prognose: nächster Punkt und Punkte pro Zeit", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = window.gameInstance;
      const state = game.gameState;
      const read = () => {
        game.updateUI();
        return document.getElementById("prestige-forecast").textContent;
      };
      state.lifetime_smileys = 5e4;
      state.totalSPS = 0;
      game.computeTotalSPS = () => 0; // kein Einkommen
      const none = read();
      // Einkommen 1000/s: 5e4 -> 1e5 in 50 s
      game.computeTotalSPS = () => (state.totalSPS = 1000);
      state.buildingCounts[0] = 1;
      game.applyAllBoni();
      state.totalSPS = 1000;
      const soon = read();
      state.lifetime_smileys = 2e5; // schon Punkte bereit
      const ready = read();
      return { none, soon, ready };
    });
    await page.context().close();
    assert.ok(r.none.includes("–") || r.none.includes("Nächster Punkt"), r.none);
    assert.ok(/Nächster Punkt/.test(r.soon), r.soon);
    assert.equal(r.ready, "Prestige bereit");
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Prestige-Baum: Ketten-Kauf (Weg, nächstes Notable, Punkte reichen nicht)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = window.gameInstance;
      const ps = game.prestigeSystem;
      const state = game.gameState;
      const U = game.prestigeUpgrades;
      const bought = () => state.prestigeUpgradeStatus.filter(Boolean).length;

      // Ziel weit draußen: der Weg dorthin besteht aus lauter Vorgängern
      const far = U.find((u) => u.name === "Orkanfaust"); // erstes Notable im Sternbild Himmelsstürmer
      const plan = ps.planPrestigeChain(far);
      const order = plan.every((n, i) => n.requirements.every((q) => state.prestigeUpgradeStatus[q] || plan.slice(0, i).some((p) => p.id === q)));

      // Plan ändert nichts am Spielstand
      const before = bought();
      ps.planPrestigeChain(far);
      const unchanged = bought() === before;

      // Ohne Punkte: nichts gekauft
      state.prestige_punkte_verfügbar = 0;
      const none = ps.buyPrestigeChain(U[0]);

      // Nexus (kleiner Startknoten, kaufbar) -> Kette bis zum nächsten großen Knoten
      state.prestige_punkte_verfügbar = 1000;
      const nexus = U[0];
      const chainPlan = ps.planPrestigeChain(U[1]);
      state.prestige_punkte_verfügbar = 1000;
      const n1 = ps.buyPrestigeChain(nexus);

      // zu wenig Punkte für den ganzen Weg: es wird so weit gekauft, wie es reicht
      state.prestigeUpgradeStatus.fill(false);
      const fullCost = plan.reduce((s, n) => s + n.cost, 0);
      state.prestige_punkte_verfügbar = Math.floor(fullCost / 2);
      const partial = ps.buyPrestigeChain(far);
      const left = state.prestige_punkte_verfügbar;
      const cheapest = Math.min(...plan.map((n) => n.cost));

      // Voller Betrag: Ziel danach gekauft
      state.prestigeUpgradeStatus.fill(false);
      state.prestige_punkte_verfügbar = fullCost;
      const all = ps.buyPrestigeChain(far);
      return {
        planLen: plan.length, order, unchanged, none, n1, fullCost,
        partial, partialLessThanPlan: partial < plan.length, left, cheapest,
        all, farBought: !!state.prestigeUpgradeStatus[far.id], pointsAfter: state.prestige_punkte_verfügbar,
        chainPlanLen: chainPlan.length,
      };
    });
    await page.context().close();
    assert.ok(r.planLen > 5, `Weg zu Orkanfaust: ${r.planLen}`);
    assert.ok(r.order, "Vorgänger müssen vor dem Knoten gekauft werden");
    assert.ok(r.unchanged);
    assert.equal(r.none, 0);
    assert.ok(r.n1 >= 1);
    assert.ok(r.partial >= 1 && r.partialLessThanPlan, `teilweise: ${r.partial}`);
    assert.ok(r.left < r.cheapest * 100 && r.left >= 0);
    assert.equal(r.all, r.planLen);
    assert.ok(r.farBought);
    assert.equal(r.pointsAfter, 0);
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Sternbild-Bonus: wirkt erst bei allen Knoten, Anzeige und Meldung", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = window.gameInstance;
      const ps = game.prestigeSystem;
      const state = game.gameState;
      const U = game.prestigeUpgrades;
      const stormIds = U.filter((u) => u.category === "storm").map((u) => u.id);
      const total = stormIds.length;
      // Alle Knoten außer dem letzten: Effekte nur aus den Knoten selbst
      state.prestigeUpgradeStatus.fill(false);
      stormIds.slice(0, -1).forEach((id) => (state.prestigeUpgradeStatus[id] = true));
      const partial = game.calculatePrestigeEffects();
      const critDmgPartial = partial.critDamageBonus;
      const lastNode = U.find((u) => u.id === stormIds[stormIds.length - 1]);
      // Der Abschluss-Keystone gibt selbst click_mult: critDamage darf trotzdem nicht springen
      state.prestigeUpgradeStatus[lastNode.id] = true;
      const full = game.calculatePrestigeEffects();
      const critDmgFull = full.critDamageBonus;
      const ownCritDamage = U.filter((u) => u.category === "storm" && u.type === "crit_damage").reduce((s, u) => s + u.value, 0);

      // Anzeige
      game.openModal("skill_tree_modal");
      game.renderPrestigeTree();
      const chip = document.querySelector('.tree-jump-chip[data-category="storm"]');

      // Meldung beim Vollenden über den Einzelkauf
      state.prestigeUpgradeStatus[lastNode.id] = false;
      state.prestige_punkte_verfügbar = 1e6;
      const messages = [];
      const orig = game.showNotification.bind(game);
      game.showNotification = (m, t) => { messages.push(m); return orig(m, t); };
      ps.tryBuyPrestigeUpgrade(lastNode);
      game.showNotification = orig;
      return {
        total, critDmgPartial, critDmgFull, ownCritDamage,
        chipText: chip.textContent, chipDone: chip.classList.contains("done"), chipTitle: chip.title,
        announced: messages.some((m) => m.includes("Sternbild vollendet") && m.includes("HIMMELSSTÜRMER")),
      };
    });
    await page.context().close();
    assert.equal(r.total, 50);
    const ownPartial = r.ownCritDamage; // alle Krit-Schaden-Knoten des Sternbilds liegen vor dem Abschluss
    assert.ok(Math.abs(r.critDmgPartial - ownPartial) < 1e-9, `ohne Abschluss: ${r.critDmgPartial}`);
    assert.ok(Math.abs(r.critDmgFull - (ownPartial + 1)) < 1e-9, `mit Abschluss: ${r.critDmgFull}`);
    assert.ok(r.chipText.includes("✓") && r.chipDone, r.chipText);
    assert.ok(r.chipTitle.includes("Auge des Sturms"));
    assert.ok(r.announced, "Meldung beim Vollenden fehlt");
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Minen-Forschung rendert 3 Karten", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const cards = await page.evaluate(() => {
      const div = document.createElement("div");
      document.body.appendChild(div);
      gameInstance.mineSystem.renderMineResearch(div);
      return div.querySelectorAll("#research-grid .info-upgrade-item").length;
    });
    await page.context().close();
    assert.equal(cards, 3);
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Prestige-Reset (Urknall) läuft durch", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    page.on("dialog", (d) => d.accept());
    const r = await page.evaluate(() => {
      const s = gameInstance.gameState;
      s.aktuelle_smileys = 1e60;
      s.lifetime_smileys = 1e60;
      s.buildingCounts[0] = 5;
      gameInstance.prestigeReset();
      return { resets: s.prestigeResets, b0: s.buildingCounts[0], len: s.buildingCounts.length };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.resets, 1);
    assert.equal(r.b0, 0);
  });

  await check("Gilden-System: Quests, Ansicht, Boss, Talente ohne Fehler", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const g = gameInstance.guildSystem;
      const s = gameInstance.gameState;
      s.guildsUnlocked = true;
      s.aktuelle_smileys = 1e60;
      const out = {};
      g.generateGuildQuests(true);
      out.quests = (s.guildAvailableQuests || s.guildQuests || []).length;
      g.renderGuildsContent();
      g.updateGuildTimers();
      g.updateBossUI();
      g.checkBossAlarm();
      out.bonus = typeof g.getMercenaryTalentBonus({ level: 1, talents: {} }, "x");
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.bonus, "number");
  });

  await check("Söldner-Talente: Risiko, Smaragd, Werkzeuge, Items wirken", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      const g = game.guildSystem;
      const mk = (type, choices) => ({
        id: "m_" + Math.random(), name: "T", level: 10, xp: 0, maxXp: 100, type,
        status: "busy", questId: 1, talents: { availablePoints: 0, spentPoints: 2, choices },
      });
      const out = {};

      // Mine: Smaragde (Tiefe 10) und Werkzeuge zählen
      const count = (type) => {
        let n = 0;
        for (let i = 0; i < 400; i++) {
          s.mineDepth = 10; s.isTreasureRoom = false;
          game.mineSystem.generateMineGrid();
          n += s.mineGrid.filter((t) => t.type === type).length;
        }
        return n;
      };
      s.guildMercenaries = [];
      const emBase = count("emerald"), toolBase = count("tool_tnt") + count("tool_drill");
      s.guildMercenaries = [mk("miner", { level5: "geologist" })];
      out.emRatio = count("emerald") / emBase;
      s.guildMercenaries = [mk("miner", { level5: "blaster" })];
      out.toolRatio = (count("tool_tnt") + count("tool_drill")) / toolBase;

      // Schatzkammer: Bohrer müssen vorkommen können
      let drills = 0;
      for (let i = 0; i < 100; i++) {
        s.mineDepth = 10; s.isTreasureRoom = true;
        game.mineSystem.generateMineGrid();
        drills += s.mineGrid.filter((t) => t.type === "tool_drill").length;
      }
      s.isTreasureRoom = false;
      out.treasureDrills = drills;

      // Quests: Fehlschlag mit/ohne Leibwächter
      const claim = (merc, roll) => {
        const orig = Math.random;
        Math.random = () => roll; // 0.2 < 0.3 (episch) -> Fehlschlag, 0.2 > 0.225 nein
        s.guildMercenaries = [merc];
        s.guildActiveQuests = [{ id: 1, name: "q", rarity: { name: "Episch" }, duration: 1, failRisk: 0.3,
          rewards: { smileys: 0, diamonds: 10, gems: 0, guildXP: 0, mercXP: 50 },
          assignedMerc: merc.id, startTime: Date.now() - 5000 }];
        s.guildAvailableQuests = [];
        const dia = s.diamanten;
        g.claimQuest(1);
        Math.random = orig;
        return { gained: s.diamanten - dia, status: merc.status, rec: !!merc.recoveryUntil };
      };
      out.fail = claim(mk("fighter", {}), 0.2);
      out.guard = claim(mk("fighter", { level5: "bodyguard" }), 0.2); // 0.3*0.75=0.225 -> 0.2 scheitert noch
      out.guard2 = claim(mk("fighter", { level5: "bodyguard" }), 0.25); // 0.25 > 0.225 -> Erfolg
      out.plain25 = claim(mk("fighter", {}), 0.25); // 0.25 < 0.3 -> Fehlschlag

      // Items: Schatzsucher erhöht die Chance (Zufall 0.12: Basis 10% -> nein, mit Talent 12.5% -> ja)
      const tnt0 = s.mineInventory.tnt + s.mineInventory.drill;
      const orig = Math.random;
      const seq = [0.12, 0.1];
      Math.random = () => seq.shift() ?? 0.5;
      const found = g.rollQuestItem(mk("scout", { level10: "treasure_hunter" }));
      Math.random = orig;
      out.found = found;
      out.invDelta = s.mineInventory.tnt + s.mineInventory.drill - tnt0;
      Math.random = () => 0.12;
      out.notFound = g.rollQuestItem(mk("scout", {}));
      Math.random = orig;
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(r.emRatio > 1.5, `Smaragd-Verhältnis ${r.emRatio}`);
    assert.ok(r.toolRatio > 1.3, `Werkzeug-Verhältnis ${r.toolRatio}`);
    assert.deepEqual([r.fail.gained, r.fail.status, r.fail.rec], [5, "recovering", true]);
    assert.deepEqual([r.guard.gained, r.guard.status], [5, "recovering"]);
    assert.deepEqual([r.guard2.gained, r.guard2.status], [10, "idle"]);
    assert.ok(r.treasureDrills > 0, "Schatzkammer hat keine Bohrer");
    assert.equal(r.plain25.status, "recovering");
    assert.ok(r.found === "tnt" || r.found === "drill");
    assert.equal(r.invDelta, 1);
    assert.equal(r.notFound, null);
  });

  await check("Artefakte und Minen-Forschung wirken (Rabatt, Cooldown, Offline, TNT)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      const out = {};
      s.collectedArtifacts = [];
      game.applyAllBoni();
      const base = s.globalCostReduction;
      s.collectedArtifacts = ["art_void", "art_crystal", "art_crown"];
      game.applyAllBoni();
      out.costRed = s.globalCostReduction - base;
      out.cooldownRed = s.artifactCooldownRed;
      out.offline = s.artifactOfflineBoost;
      // SPS-Artefakt wirkt als Faktor, auch bei großem Gilden-Multiplikator (Lv 20 = x10)
      s.guildLevel = 20;
      s.collectedArtifacts = [];
      game.applyAllBoni();
      const m0 = s.globalSPSMultiplier;
      s.collectedArtifacts = ["art_coin"]; // +5 %
      game.applyAllBoni();
      out.spsFactor = s.globalSPSMultiplier / m0;
      s.guildLevel = 1;
      s.collectedArtifacts = ["art_void", "art_crystal", "art_crown"];
      game.applyAllBoni();
      // Skill-Cooldown: readyAt nutzt den verkürzten Wert
      const sk = s.skills.overdrive;
      sk.active = false; sk.cooldown = false;
      const t0 = Date.now();
      game.activeSkillSystem.useSkill("overdrive");
      out.ready = sk.readyAt - t0 - sk.duration;
      out.fullCd = sk.cooldownTime;
      // TNT-Forschung: Gold auf gesprengten Feldern
      const gold = (lvl) => {
        s.mineResearch.explosive_yield = lvl;
        s.mineDepth = 1; s.isTreasureRoom = false;
        s.mineGrid = Array.from({ length: 25 }, (_, i) => ({ id: i, type: "diamond", revealed: false, content: 100 }));
        s.mineInventory.tnt = 1;
        s.diamondMineBoost = 0;
        const before = s.diamanten;
        game.mineSystem.useTNT(12);
        return s.diamanten - before;
      };
      out.tnt0 = gold(0);
      out.tnt3 = gold(3);
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(Math.abs(r.costRed - 0.03) < 1e-9, `Rabatt ${r.costRed}`);
    assert.ok(Math.abs(r.spsFactor - 1.05) < 1e-9, `SPS-Faktor ${r.spsFactor}`);
    assert.equal(r.cooldownRed, 0.05);
    assert.equal(r.offline, 1);
    assert.ok(r.ready < r.fullCd && r.ready >= Math.floor(r.fullCd * 0.95) - 50, `Cooldown ${r.ready}/${r.fullCd}`);
    assert.ok(r.tnt3 > r.tnt0, `TNT ${r.tnt0} -> ${r.tnt3}`);
  });

  await check("Mine: Artefakte werden gefunden, Analyse stimmt mit Erzeugung überein", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      const m = game.mineSystem;
      const out = {};
      s.guildMercenaries = [];
      s.mineDepth = 10;
      const ch = m.getNormalTileChances(10);
      out.sum = Object.values(ch).reduce((a, b) => a + b, 0);
      // Erzeugte Häufigkeit gegen Tabelle
      s.collectedArtifacts = [];
      const counts = {};
      let total = 0;
      for (let i = 0; i < 600; i++) {
        s.isTreasureRoom = false;
        m.generateMineGrid();
        s.mineGrid.forEach((t) => {
          if (t.type === "passage" || t.type === "secret_passage") return; // feste Felder
          counts[t.type] = (counts[t.type] || 0) + 1; total++;
        });
      }
      out.goldDiff = Math.abs(counts.gold / total - ch.gold);
      out.stoneDiff = Math.abs(counts.stone / total - ch.stone);
      out.artifactTiles = counts.artifact || 0;
      // Artefakt aufdecken -> eingesammelt, Bonus aktiv
      s.mineGrid = Array.from({ length: 25 }, (_, i) => ({ id: i, type: "stone", revealed: false, content: 0 }));
      s.mineGrid[3] = { id: 3, type: "artifact", revealed: false, content: "art_coin" };
      m.processTile(3);
      out.collected = [...s.collectedArtifacts];
      // Alle gesammelt -> keine Artefakt-Felder mehr
      s.collectedArtifacts = game.artifactsData.map((a) => a.id);
      let more = 0;
      for (let i = 0; i < 200; i++) {
        s.isTreasureRoom = false;
        m.generateMineGrid();
        more += s.mineGrid.filter((t) => t.type === "artifact").length;
      }
      out.more = more;
      const host = document.createElement("div");
      document.body.appendChild(host);
      m.renderMineResearch(host);
      out.analysis = host.textContent.includes("Analyse");
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(Math.abs(r.sum - 1) < 1e-9, `Summe ${r.sum}`);
    assert.ok(r.goldDiff < 0.02 && r.stoneDiff < 0.02, `Abweichung ${r.goldDiff} ${r.stoneDiff}`);
    assert.ok(r.artifactTiles > 0, "keine Artefakt-Felder erzeugt");
    assert.deepEqual(r.collected, ["art_coin"]);
    assert.equal(r.more, 0);
    assert.ok(r.analysis);
  });

  await check("Klick-Rechnung: Gewinn-Verdoppler und Gott-Modus zählen einmal, Anzeige stimmt", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      s.gemUpgrades = {};
      s.diamondShopPurchases = {};
      s.skills.frenzy.active = false;
      s.skills.shards.active = false;
      s.klickKraft = 1000;
      game.applyAllBoni();
      const base = game.getClickStrength();
      s.gemUpgrades = { gem_double: 1 };
      game.applyAllBoni();
      const doubled = game.getClickStrength();
      s.gemUpgrades = {};
      s.diamondShopPurchases = { 9: 1 }; // Göttliche Energie: x1.5 auf alles
      game.applyAllBoni();
      const god = game.getClickStrength();
      game.updateUI();
      const shown = document.getElementById("smileys_pro_klick_anzeige").innerText;
      return { base, doubled, god, shown, expected: game.formatNumber(god) };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.doubled, r.base * 2, `Verdoppler ${r.base} -> ${r.doubled}`);
    assert.ok(Math.abs(r.god / r.base - 1.5) < 0.01, `Gott-Modus ${r.base} -> ${r.god}`);
    assert.equal(r.shown, r.expected, "Klick-Anzeige weicht vom echten Wert ab");
  });

  await check("Stats-Box zeigt aktive Werte (Skills, Combo, Crit)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      const text = (id) => document.getElementById(id).innerText;
      const out = {};
      s.klickKraft = 100;
      game.applyAllBoni();
      game.updateUI();
      out.boostBefore = text("globaler_multiplikator_anzeige");
      s.skills.overdrive.active = true;
      game.updateUI();
      out.boostOverdrive = text("globaler_multiplikator_anzeige");
      out.expected = "x" + (s.globalerPrestigeMultiplikator * 2).toFixed(2);
      s.skills.critStorm.active = true;
      game.updateUI();
      out.crit = text("crit_chance_anzeige");
      out.avg = text("click_damage_anzeige");
      out.click = text("smileys_pro_klick_anzeige");
      out.combo = text("klick_multiplikator_anzeige");
      out.comboHtml = document.getElementById("klick_multiplikator_anzeige").parentElement.innerText;
      s.skills.overdrive.active = false;
      s.skills.critStorm.active = false;
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.boostBefore, "x1.00");
    assert.equal(r.boostOverdrive, r.expected);
    assert.equal(r.crit, "100.0");
    assert.ok(parseFloat(r.avg) > parseFloat(r.click), `Ø ${r.avg} <= Klick ${r.click}`);
    assert.ok(!r.comboHtml.includes("xx"), `Combo-Text ${r.comboHtml}`);
  });

  await check("Upgrade-Anzeige: nur das günstigste verfügbare, nachrückend", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      const box = document.getElementById("global-upgrades-container");
      const out = { seq: [] };
      s.aktuelle_smileys = 1e60;
      s.buildingCounts = s.buildingCounts.map(() => 5);
      for (let i = 0; i < 12; i++) {
        game.updateGlobalUpgradeUI();
        out.count = box.querySelectorAll(".research-item").length;
        const next = game.getNextGlobalUpgrade();
        out.seq.push({ id: next.id, type: next.type, cost: game.getGlobalUpgradeCost(next) });
        game.kaufeGlobalUpgrade(next.id);
      }
      // Gleiches Upgrade: DOM-Element bleibt beim Update erhalten
      s.aktuelle_smileys = 0;
      game.updateGlobalUpgradeUI();
      const el = box.querySelector(".research-item");
      s.aktuelle_smileys = 5;
      game.updateGlobalUpgradeUI();
      out.sameNode = el === box.querySelector(".research-item");
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.count, 1);
    const costs = r.seq.map((x) => x.cost);
    assert.deepEqual(costs, [...costs].sort((a, b) => a - b), `nicht aufsteigend: ${costs}`);
    assert.ok(new Set(r.seq.map((x) => x.id)).size === r.seq.length, "Upgrade doppelt vorgeschlagen");
    assert.ok(new Set(r.seq.map((x) => x.type)).size > 1, `nur ein Typ: ${r.seq.map((x) => x.type)}`);
    assert.ok(r.sameNode, "Eintrag wurde unnötig neu aufgebaut");
  });

  await check("Skilltree-Tooltip sitzt am Mauszeiger, zeigt Voraussetzungen, verschwindet beim Schließen", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(async () => {
      const game = gameInstance;
      game.gameState.prestige_punkte_verfügbar = 0;
      game.openModal("skill_tree_modal");
      game.renderPrestigeTree();
      const tip = document.getElementById("prestige-tooltip-modal");
      const locked = [...document.querySelectorAll("#prestige-tree-container .skill-node.locked")][0];
      locked.scrollIntoView({ block: "center", inline: "center" });
      const rect = locked.getBoundingClientRect();
      const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
      locked.dispatchEvent(new MouseEvent("mouseenter", { clientX: cx, clientY: cy, bubbles: true }));
      const t = tip.getBoundingClientRect();
      const out = {
        parentIsBody: tip.parentElement === document.body,
        dx: t.x - cx, dy: t.y - cy,
        inView: t.x >= 0 && t.y >= 0 && t.right <= innerWidth && t.bottom <= innerHeight,
        text: tip.innerText,
        shown: getComputedStyle(tip).display,
      };
      game.closeModal("skill_tree_modal");
      out.afterClose = getComputedStyle(tip).display;
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(r.parentIsBody, "Tooltip hängt nicht an body");
    assert.ok(r.inView, "Tooltip ragt aus dem Fenster");
    assert.ok(Math.abs(r.dx) < 400 && Math.abs(r.dy) < 400, `Tooltip weit vom Zeiger: ${r.dx}/${r.dy}`);
    assert.ok(r.dx >= -400 && r.shown === "block");
    assert.ok(/Kosten:.*du hast/.test(r.text), `Text: ${r.text}`);
    assert.equal(r.afterClose, "none");
  });

  await check("Schließen-Buttons: Skilltree, Erfolge, Gilde schließen ihr Fenster", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const out = {};
      const pairs = {
        close_skill_tree_button: "skill_tree_modal",
        close_achievements_button: "achievements_info_modal",
        close_guilds_button: "guilds-modal",
      };
      for (const [btn, modal] of Object.entries(pairs)) {
        gameInstance.openModal(modal);
        const opened = document.getElementById(modal).classList.contains("is-open");
        document.getElementById(btn).click();
        out[btn] = [opened, document.getElementById(modal).classList.contains("is-open")];
      }
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    for (const [btn, [opened, stillOpen]] of Object.entries(r)) {
      assert.ok(opened && !stillOpen, `${btn}: geöffnet=${opened}, nach Klick offen=${stillOpen}`);
    }
  });

  await check("Erfolge: SPS-Bonus zählt nur zur Hälfte (Snowball-Bremse)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      s.collectedArtifacts = [];
      s.achievementsUnlocked = [];
      game.applyAllBoni();
      const m0 = s.globalSPSMultiplier;
      // alle Erfolge: Summe sps_mult 3.8 + global_mult 8.95 (siehe achievements.ts)
      s.achievementsUnlocked = Array(300).fill(true);
      game.applyAllBoni();
      return { factor: s.globalSPSMultiplier / m0 };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(Math.abs(r.factor - 7.375) < 1e-6, `Faktor aller Erfolge ${r.factor}, erwartet 7.375`);
  });

  await check("Erfolge zeigen ihre Belohnung (offen: Belohnung, freigeschaltet: Aktiv)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      game.gameState.achievementsUnlocked[0] = true;
      game.openModal("achievements_info_modal");
      game.createInfoAchievementElements();
      const items = [...document.querySelectorAll("#info_achievements_container .info-upgrade-item")];
      return {
        count: items.length,
        first: items[0].textContent,
        second: items[1].textContent,
        withoutReward: items.filter((i) => !/(Belohnung|Aktiv):/.test(i.textContent)).length,
      };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.ok(r.count >= 40, `nur ${r.count} Erfolge`);
    assert.equal(r.withoutReward, 0, "Erfolge ohne Belohnungszeile");
    assert.ok(/Aktiv:\s*\+10% Klick-Stärke/.test(r.first), r.first);
    assert.ok(/Belohnung:/.test(r.second), r.second);
  });

  await check("Keine doppelten IDs, auch nach dem Öffnen aller Wiki-Seiten", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const dupes = await page.evaluate(() => {
      for (const p of ["buildings", "upgrades", "prestige", "achievements", "pets", "stats", "museum"]) {
        gameInstance.openWikiPage(p);
      }
      const ids = {};
      document.querySelectorAll("[id]").forEach((e) => (ids[e.id] = (ids[e.id] || 0) + 1));
      return Object.entries(ids).filter(([, n]) => n > 1).map(([id]) => id);
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.deepEqual(dupes, []);
  });

  // Spielstand mit gekauften Upgrades: die Boni müssen direkt nach dem Laden wirken
  const UPGRADE_SAVE = {
    buildingCounts: [10],
    researchStatus: Array(200).fill(true),
    diamondShopPurchases: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, 1])),
  };
  const readBonuses = () => ({
    clickMulti: gameInstance.gameState.klickKraftMultiplier,
    critDamage: gameInstance.gameState.critDamageMult,
    perClick: gameInstance.getClickStrength(),
  });
  /** Was herauskommt, wenn alle Boni frisch berechnet werden. */
  const recalculated = () => {
    gameInstance.applyAllBoni();
    gameInstance.updateUI();
  };

  await check("Boni wirken direkt nach dem Laden eines Spielstands", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { save: encodeSave(UPGRADE_SAVE), errors });
    const loaded = await page.evaluate(readBonuses);
    await page.evaluate(recalculated);
    const expected = await page.evaluate(readBonuses);
    await page.context().close();
    assert.ok(expected.clickMulti > 1 && expected.critDamage > 1, "Testdaten wirken nicht");
    assert.deepEqual(loaded, expected);
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Boni wirken direkt nach dem Cloud-Laden (loadGame)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    await page.evaluate((save) => gameInstance.loadGame(save), UPGRADE_SAVE);
    const loaded = await page.evaluate(readBonuses);
    await page.evaluate(recalculated);
    const expected = await page.evaluate(readBonuses);
    await page.context().close();
    assert.deepEqual(loaded, expected);
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Urknall lässt die Basis-Klickkraft unverändert", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    page.on("dialog", (d) => d.accept());
    const r = await page.evaluate(() => {
      const s = gameInstance.gameState;
      const before = s.klickKraft;
      s.lifetime_smileys = 1e12;
      gameInstance.prestigeReset();
      return { before, after: s.klickKraft, resets: s.prestigeResets };
    });
    await page.context().close();
    assert.equal(r.resets, 1);
    assert.equal(r.after, r.before);
  });

  const offlineSave = (secondsAgo) =>
    encodeSave({
      aktuelle_smileys: 0,
      buildingCounts: [100],
      lastSaveTime: Date.now() - secondsAgo * 1000,
    });

  await check("Offline-Einnahmen: werden gutgeschrieben, Fenster lässt sich schließen", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { save: offlineSave(3600), errors });
    const r = await page.evaluate(() => ({
      smileys: gameInstance.gameState.aktuelle_smileys,
      sps: gameInstance.gameState.totalSPS,
    }));
    assert.ok(r.sps > 0, "Testdaten ergeben keine SPS");
    // eine Stunde Produktion, plus höchstens ein paar laufende Sekunden
    assert.ok(r.smileys >= r.sps * 3600 && r.smileys < r.sps * 3700, `${r.smileys} bei ${r.sps} SPS`);
    assert.ok(await page.locator("#offline-modal").isVisible(), "Fenster nicht sichtbar");
    assert.equal(await page.locator("#offline-time-display").innerText(), "1 Std 0 Min");
    await page.click("#close-offline-modal");
    // Ausblenden ist animiert: auf das Verschwinden warten
    await page.locator("#offline-modal").waitFor({ state: "hidden", timeout: 3000 });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Offline-Einnahmen: nicht bei kurzer Abwesenheit", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { save: offlineSave(30), errors });
    const smileys = await page.evaluate(() => gameInstance.gameState.aktuelle_smileys);
    const sps = await page.evaluate(() => gameInstance.gameState.totalSPS);
    assert.ok(smileys < sps * 10, `unerwartet gutgeschrieben: ${smileys}`);
    assert.ok(await page.locator("#offline-modal").isHidden());
    await page.context().close();
  });

  // Attrappe für window.cloudSystem (Firebase ist im Test blockiert)
  const installCloudStub = () => {
    window.cloudCalls = { saved: [], loads: 0 };
    window.cloudUser = { uid: "u1", email: "test@example.test" };
    window.cloudSystem = {
      getUser: () => window.cloudUser,
      saveToCloud: async (data) => (window.cloudCalls.saved.push(data), true),
      loadFromCloud: async () => (window.cloudCalls.loads++, { aktuelle_smileys: 4242 }),
    };
  };

  await check("Cloud-Knöpfe: Anzeige je nach Login, Speichern, Laden, Auto-Save", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    await page.clock.install();
    await page.reload();
    await page.waitForFunction(() => window.gameInstance && document.querySelector("#building-grid .building-item"));
    await page.evaluate(installCloudStub);
    await page.evaluate(() => gameInstance.openModal("settings-modal"));
    await page.clock.runFor(1100);

    await page.locator("#user-email-display").waitFor({ state: "visible", timeout: 3000 });
    const email = await page.locator("#user-email-display").innerText();
    assert.ok(email === "Verbunden als: test@example.test", `E-Mail-Anzeige: "${email}"`);
    assert.ok(await page.locator("#google-login-btn").isHidden(), "Login-Knopf noch sichtbar");

    await page.click("#cloud-save-btn");
    const n1 = await page.evaluate(() => window.cloudCalls.saved.length);
    assert.ok(n1 === 1, `gespeichert nach Klick: ${n1}`);
    assert.ok(await page.evaluate(() => "aktuelle_smileys" in window.cloudCalls.saved[0]));

    await page.click("#cloud-load-btn");
    await page.waitForFunction(() => gameInstance.gameState.aktuelle_smileys >= 4242);

    await page.clock.runFor(60000);
    const n2 = await page.evaluate(() => window.cloudCalls.saved.length);
    assert.ok(n2 === 2, `nach 60 s gespeichert: ${n2}`);

    await page.evaluate(() => (window.cloudUser = null));
    await page.clock.runFor(1100);
    assert.ok(await page.locator("#cloud-save-btn").isHidden(), "Speichern ohne Login sichtbar");
    assert.ok(await page.locator("#google-login-btn").isVisible(), "Login-Knopf fehlt");

    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Cloud-Speichern: nur Werte, die Firestore annimmt", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    await page.evaluate(installCloudStub);
    const problems = await page.evaluate(() => {
      // etwas Spielstand erzeugen, damit auch Mine und Gilde im Save stehen
      gameInstance.openModal("diamond-mine-modal");
      gameInstance.mineSystem.renderDiamondMineContent();
      gameInstance.guildSystem.generateGuildQuests(true);
      gameInstance.cloudSaveSystem.saveToCloud(true);
      // Firestore lehnt `undefined` und direkt verschachtelte Arrays ab
      const found = [];
      const walk = (value, key, inArray) => {
        if (value === undefined) found.push(`undefined: ${key}`);
        else if (Array.isArray(value)) {
          if (inArray) found.push(`verschachteltes Array: ${key}`);
          value.forEach((v, i) => walk(v, `${key}[${i}]`, true));
        } else if (value && typeof value === "object") {
          Object.entries(value).forEach(([k, v]) => walk(v, `${key}.${k}`, false));
        }
      };
      walk(window.cloudCalls.saved[0], "save", false);
      return found;
    });
    await page.context().close();
    assert.ok(problems.length === 0, problems.slice(0, 8).join(", "));
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
  });

  await check("Fehler nach dem Start werden erkannt (Harness-Selbsttest)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    await page.evaluate(() => {
      setTimeout(() => { throw new Error("harness-selbsttest"); }, 0);
    });
    await waitUntil(() => errors.some((e) => e.includes("harness-selbsttest")));
    await page.context().close();
  });

  await check("Mine: erstes Öffnen zeigt Titel, Werkzeuge und verdeckte Felder", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const g = window.gameInstance;
      g.gameState.diamondMineUnlocked = true;
      g.updateDiamondMineStatus();
      g.openModal("diamond-mine-modal");
      return {
        title: document.getElementById("mine-title")?.textContent,
        hidden: document.querySelectorAll(".mine-tile.hidden").length,
      };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.match(r.title, /Ebene/);
    assert.equal(r.hidden, 25);
  });

  await check("Pet-Shop: nach dem Kauf der Lizenz zeigt das Fenster den Shop statt Zutritt verweigert", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const g = window.gameInstance;
      const before = document.getElementById("pet-lock-message").style.display;
      g.gameState.prestigeUpgradeStatus[35] = true;
      g.computeTotalSPS();
      g.updatePetButtons();
      document.getElementById("open_pet_shop_button").click();
      return {
        before,
        lock: document.getElementById("pet-lock-message").style.display,
        grid: document.getElementById("pet-shop-grid").style.display,
      };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.before, "block");
    assert.equal(r.lock, "none");
    assert.equal(r.grid, "grid");
  });

  await check("Fenster: jedes öffnet sich mit aktuellem Stand und ohne Fehler (Stale-Check)", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const g = window.gameInstance;
      const s = g.gameState;
      const out = {};
      const visible = (id) => {
        const el = document.getElementById(id);
        return !!el && getComputedStyle(el).display !== "none";
      };
      const closeAll = () => document.querySelectorAll(".modal").forEach((m) => g.closeModal(m.id));
      const open = (btnId, modalId, label) => {
        closeAll();
        const b = document.getElementById(btnId);
        if (b.style.display === "none") b.style.display = "block";
        b.click();
        out[label] = {
          shown: visible(modalId),
          len: (document.getElementById(modalId)?.textContent || "").trim().length,
        };
        closeAll();
      };

      // Zustand ändern, während alle Fenster zu sind
      s.prestige_punkte_verfügbar = 77;
      s.prestigeUpgradeStatus[35] = true; // Süße Begleiter
      s.prestigeUpgradeStatus[33] = true;
      s.diamondMineUnlocked = true;
      s.gems = 5;
      s.corruptedSmileys = 5;
      g.computeTotalSPS();

      open("nav-prestige", "prestige-shop-modal", "prestige");
      open("open_wiki_btn", "wiki-modal", "wiki");
      open("open-settings-button", "settings-modal", "settings");
      open("open_pet_shop_button", "pet-shop-modal", "pets");
      out.petsLocked = document.getElementById("pet-lock-message").style.display !== "none";
      open("open_diamond_mine_button", "diamond-mine-modal", "mine");
      open("open_guilds_button", "guilds-modal", "guilds");
      open("open_blackmarket_button", "blackmarket-modal", "market");
      open("open_wardrobe_button", "wardrobe-modal", "wardrobe");
      open("show_achievements_button", "achievements_info_modal", "achievements");

      // Skilltree: Punkte im Fenster müssen dem Stand entsprechen
      closeAll();
      g.openModal("prestige-shop-modal");
      document.getElementById("open_skill_tree_button").click();
      out.skill = {
        shown: visible("skill_tree_modal"),
        points: document.getElementById("prestige_punkte_verfügbar_modal")?.textContent,
      };
      closeAll();
      return out;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    for (const [name, v] of Object.entries(r)) {
      if (typeof v !== "object") continue;
      assert.ok(v.shown, `${name}: Fenster nicht sichtbar`);
      if (v.len !== undefined) assert.ok(v.len > 20, `${name}: Fenster leer`);
    }
    assert.equal(r.petsLocked, false, "Pet-Shop zeigt noch die Sperre");
    assert.equal(r.skill.points.trim(), "77");
  });

  await check("Mine-Tabs: Labor und Shop zeigen nach einem Kauf sofort den neuen Stand", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const g = window.gameInstance;
      const s = g.gameState;
      s.diamondMineUnlocked = true;
      s.fossilien = 100;
      s.diamanten = 1000;
      g.updateDiamondMineStatus();
      g.openModal("diamond-mine-modal");
      g.mineSystem.switchMineTab("research");
      document.querySelector("#research-grid button").click();
      const lab = document.querySelector("#research-grid h4").textContent;
      const fos = document.getElementById("res-fossil").textContent;
      g.mineSystem.switchMineTab("shop");
      document.querySelector("#diamond-shop-grid-inner .btn-buy-diamond").click();
      const shopBtn = document.querySelector("#diamond-shop-grid-inner .btn-buy-diamond");
      return { lab, fos, shop: shopBtn.textContent.trim(), dias: document.getElementById("res-dias").textContent };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.match(r.lab, /Lv\. 1\//);
    assert.equal(r.fos, "95");
    assert.match(r.shop, /GEKAUFT/);
    assert.equal(r.dias, "750");
  });

  await check("Gildenname: kein HTML in der Ansicht, sauberer Datenbank-Schlüssel", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    const r = await page.evaluate(() => {
      const game = gameInstance;
      const s = game.gameState;
      s.guildsUnlocked = true;
      s.aktuelle_smileys = 1e60;
      game.guildSystem.foundGuild("<img src=x onerror=window.__pwned=1>");
      game.guildSystem.renderGuildsContent();
      const injected = document.querySelectorAll("#guilds-content img").length;
      // Datenbank-Pfad mit Sonderzeichen im Namen
      const paths = [];
      window.firebase = {
        database: Object.assign(
          () => ({ ref: (p) => (paths.push(p), { update: () => Promise.resolve() }) }),
          { ServerValue: { TIMESTAMP: 1 } },
        ),
      };
      s.guildName = "Die Nacht/Wächter.$";
      game.guildSystem.syncGuildStats();
      return { injected, pwned: window.__pwned, nameLen: "x", path: paths[0], id: s.playerId };
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r.injected, 0);
    assert.equal(r.pwned, undefined);
    assert.equal(r.path, `guilds/Die_NachtWächter/members/${r.id}`);
  });

  await check("Auto-Mine (Diamant-Shop): liefert nur mit dem Kauf Diamanten pro Sekunde", async () => {
    const errors = [];
    const page = await newGame(browser, server.port, { errors });
    await page.clock.install();
    await page.reload();
    await page.waitForFunction(() => window.gameInstance && document.querySelector("#building-grid .building-item"));
    const r = await page.evaluate(() => {
      const s = gameInstance.gameState;
      s.diamanten = 0;
      s.mineDepth = 1;
      s.autoDiamondMineUnlocked = false;
      return s.diamanten;
    });
    await page.clock.runFor(10500);
    const without = await page.evaluate(() => gameInstance.gameState.diamanten);
    await page.evaluate(() => { gameInstance.gameState.autoDiamondMineUnlocked = true; });
    await page.clock.runFor(10500);
    const withMine = await page.evaluate(() => gameInstance.gameState.diamanten);
    // gekauft, dann Spielstand laden: Markierung bleibt (Bonus wird aus dem Kauf berechnet)
    const afterReload = await page.evaluate(() => {
      const g = gameInstance;
      g.gameState.diamondShopPurchases[3] = 1;
      g.applyAllBoni();
      return g.gameState.autoDiamondMineUnlocked;
    });
    await page.context().close();
    assert.equal(errors.length, 0, `JS-Fehler: ${errors.join(" | ")}`);
    assert.equal(r, 0);
    assert.equal(without, 0, "ohne Kauf keine Diamanten");
    // 10 Sekunden, ca. 0,1 x 3 x 1,15 Diamanten pro Sekunde
    assert.ok(withMine > 2 && withMine < 6, `Diamanten nach 10 s: ${withMine}`);
    assert.equal(afterReload, true);
  });

  // --- weitere Checks oberhalb dieser Zeile ergänzen ---
} finally {
  await browser.close();
  server.close();
}

console.log(failed ? `\n${failed} Check(s) fehlgeschlagen` : "\nAlle Checks bestanden");
process.exit(failed ? 1 : 0);
