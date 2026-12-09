// Balance-Simulator für Smiley Clicker.
// Start: `npm run balance`   (baut vorher den Smoke-Build; Optionen: --clicks 5 --ratio 0.5 --hours 3000)
// Prüfmodus (CI): `--min-days 7 --max-days 56` bricht mit Exit-Code 1 ab, wenn der volle Baum
// schneller oder langsamer als gewünscht gekauft ist (oder gar nicht innerhalb von --hours).
//
// Spielt das echte Spiel (dist/, Chromium) mit einem einfachen Spieler-Modell
// durch und schreibt eine Zeitleiste: wann welches Prestige-Level, wann welche
// Sternbilder, wann der volle Baum.
//
// Spieler-Modell (bewusst einfach, damit Ergebnisse vergleichbar bleiben):
//   - Einkommen = SPS + Klicks pro Sekunde × Klickstärke × Krit-Erwartung.
//   - Kauft immer, was sich am schnellsten amortisiert (15 Gebäude + günstigste Forschungen).
//   - Prestige, sobald die neuen Punkte >= ratio × bisherige Gesamtpunkte (mind. 1, mind. 2 Min Abstand).
//   - Prestige-Punkte gehen in die beste Kette von bis zu 4 Knoten (Gewinn pro Punkt).
//   Nicht modelliert: Skills, Pets, Gilde, Mine, Offline, Zufalls-Events, Erfolge. Echte Spieler
//   sind dadurch etwas schneller; die Zahlen sind eine obere Schranke für die Zeit.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]]);
    return acc;
  }, []),
);
const OPTIONS = {
  clicks: Number(args.clicks ?? 5), // Klicks pro Sekunde, solange gespielt wird
  ratio: Number(args.ratio ?? 0.5), // Prestige ab diesem Anteil neuer Punkte
  hours: Number(args.hours ?? 3000), // Abbruch (Spielzeit)
  minDays: args["min-days"] ? Number(args["min-days"]) : 0,
  maxDays: args["max-days"] ? Number(args["max-days"]) : 0,
  trace: args.trace ? Number(args.trace) : 0, // Debug: Schritte ab dieser Sekunde ausgeben
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };

function startServer(root) {
  const server = http.createServer((req, res) => {
    let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
    if (file.endsWith(path.sep)) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) {
      const pub = path.join(root, "public", path.relative(root, file));
      if (fs.existsSync(pub)) file = pub;
    }
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }).end(data);
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ port: server.address().port, close: () => server.close() })),
  );
}

/** Läuft im Browser: spielt das Spiel durch und liefert die Zeitleiste. */
function simulate(opts) {
  const game = window.gameInstance;
  const state = game.gameState;
  window.confirm = () => true;
  const U = game.prestigeUpgrades;
  const BUILDINGS = game.buildingsData ? game.buildingsData.length : 15;
  const children = U.map(() => []);
  U.forEach((u) => u.requirements.forEach((r) => children[r].push(u.id)));
  const constellationOf = (u) => u.category || "grundbaum";

  let time = 0; // Sekunden Spielzeit
  let lastPrestige = 0;
  const log = [];
  const trace = [];
  const milestones = { levels: {}, nodes: {}, constellations: {} };
  const LEVELS = [1, 10, 50, 100, 250, 500, 1000, 2200, 5000, 10000, 20000];
  const NODE_COUNTS = [50, 101, 200, 300, 400, 501];

  const income = () => {
    game.applyAllBoni();
    const sps = game.computeTotalSPS();
    const click = game.getClickStrength();
    const crit = 1 + Math.min(1, state.critChance) * (state.critDamageMult - 1);
    return sps + opts.clicks * click * crit;
  };

  const buyBuilding = (i) => {
    const cost = game.getBuildingCost(i, state.buildingCounts[i]);
    state.aktuelle_smileys -= cost;
    state.buildingCounts[i] += 1;
  };

  /** Bestes Kaufziel: kleinste Amortisationszeit; liefert {cost, apply, undo} */
  const pickPurchase = (inc) => {
    let best = null;
    const consider = (cost, apply, undo) => {
      apply();
      const gain = income() - inc;
      undo();
      if (gain <= 0) return;
      const payback = cost / gain;
      if (!best || payback < best.payback) best = { cost, payback, apply };
    };
    for (let i = 0; i < BUILDINGS; i++) {
      const cost = game.getBuildingCost(i, state.buildingCounts[i]);
      if (!isFinite(cost)) continue;
      consider(cost, () => state.buildingCounts[i]++, () => state.buildingCounts[i]--);
    }
    // Forschungen: die drei günstigsten verfügbaren genügen als Kandidaten
    const open = [];
    for (const up of game.globalUpgrades || []) {
      if (state.researchStatus[up.id]) continue;
      const b = up.buildingIndex ?? -1;
      if (b >= 0 && !(state.buildingCounts[b] > 0)) continue;
      open.push({ up, cost: game.progressSystem.getGlobalUpgradeCost(up) });
    }
    open.sort((a, b) => a.cost - b.cost);
    for (const { up, cost } of open.slice(0, 3)) {
      consider(cost, () => (state.researchStatus[up.id] = true), () => (state.researchStatus[up.id] = false));
    }
    return best;
  };

  const lifetimeAdd = (amount) => {
    state.aktuelle_smileys += amount;
    state.lifetime_smileys += amount;
  };

  const boughtCount = () => state.prestigeUpgradeStatus.filter(Boolean).length;

  /** Kette ab Rand des gekauften Baums bis Tiefe 4; kauft die mit dem besten Gewinn je Punkt. */
  const spendPoints = () => {
    let bought = 0;
    for (let guard = 0; guard < 600; guard++) {
      const points = state.prestige_punkte_verfügbar;
      const inc0 = income();
      const frontier = U.filter(
        (u) => !state.prestigeUpgradeStatus[u.id] && u.requirements.every((r) => state.prestigeUpgradeStatus[r]),
      );
      let best = null;
      for (const start of frontier) {
        const stack = [[[start], start.cost]];
        while (stack.length) {
          const [chain, cost] = stack.pop();
          if (cost > points) continue;
          chain.forEach((n) => (state.prestigeUpgradeStatus[n.id] = true));
          const gain = Math.log(Math.max(1, income() / inc0));
          chain.forEach((n) => (state.prestigeUpgradeStatus[n.id] = false));
          // Knoten ohne Einkommenswirkung (Offline, Minen) zählen als kleiner Grundwert
          const score = (gain + 1e-4 * chain.length) / cost;
          if (!best || score > best.score) best = { score, chain };
          if (chain.length < 4) {
            for (const cid of children[chain[chain.length - 1].id]) {
              const c = U[cid];
              if (state.prestigeUpgradeStatus[cid]) continue;
              // Knoten mit mehreren Voraussetzungen nur, wenn alle anderen schon da sind
              if (c.requirements.every((r) => r === chain[chain.length - 1].id || state.prestigeUpgradeStatus[r])) {
                stack.push([[...chain, c], cost + c.cost]);
              }
            }
          }
        }
      }
      if (!best) break;
      for (const n of best.chain) {
        state.prestigeUpgradeStatus[n.id] = true;
        state.prestige_punkte_verfügbar -= n.cost;
        bought++;
      }
    }
    return bought;
  };

  const noteMilestones = () => {
    const level = state.gesamt_prestige_punkte;
    for (const l of LEVELS) if (level >= l && !(l in milestones.levels)) milestones.levels[l] = time;
    const n = boughtCount();
    for (const c of NODE_COUNTS) if (n >= c && !(c in milestones.nodes)) milestones.nodes[c] = time;
    for (const u of U) {
      if (!state.prestigeUpgradeStatus[u.id]) continue;
      const key = constellationOf(u);
      const total = U.filter((x) => constellationOf(x) === key).length;
      const have = U.filter((x) => constellationOf(x) === key && state.prestigeUpgradeStatus[x.id]).length;
      if (have === total && !(key in milestones.constellations)) milestones.constellations[key] = time;
    }
  };

  const maxTime = opts.hours * 3600;
  let steps = 0;
  while (time < maxTime && steps++ < 400000) {
    const inc = income();
    // Prestige?
    const gain = game.calculatePrestigeGain();
    const total = state.gesamt_prestige_punkte;
    if (gain >= 1 && gain >= Math.max(1, total * opts.ratio) && time - lastPrestige >= 120) {
      game.prestigeReset();
      const boughtNow = spendPoints();
      lastPrestige = time;
      noteMilestones();
      log.push({ t: time, points: state.gesamt_prestige_punkte, gain, nodes: boughtCount(), bought: boughtNow, inc: income() });
      if (boughtCount() === U.length) break;
      continue;
    }

    const target = pickPurchase(inc);
    // Wartezeit bis Kauf bzw. bis die Prestige-Schwelle erreicht ist
    let dt = 1;
    if (target) {
      const missing = target.cost - state.aktuelle_smileys;
      dt = missing > 0 ? missing / inc : 0;
    } else {
      dt = 60;
    }
    // Nicht zu weit springen, damit die Prestige-Schwelle zeitnah erkannt wird
    dt = Math.min(dt, Math.max(10, (time - lastPrestige) * 0.03));
    time += dt;
    lifetimeAdd(inc * dt);
    if (opts.trace && time > opts.trace && steps % 40 === 0) trace.push(`t=${time.toFixed(0)} dt=${dt.toFixed(1)} inc=${inc.toExponential(2)} sps=${state.totalSPS.toExponential(2)} glob=${state.globalerPrestigeMultiplikator.toExponential(2)} gsm=${state.globalSPSMultiplier.toExponential(2)} base=${game.getSmileysPerSecond().toExponential(2)} pts=${state.gesamt_prestige_punkte} life=${state.lifetime_smileys.toExponential(2)} cash=${state.aktuelle_smileys.toExponential(2)} gain=${gain} cnt=${state.buildingCounts.slice(0,15).join(",")}`);
    if (target && state.aktuelle_smileys >= target.cost) {
      state.aktuelle_smileys -= target.cost;
      target.apply();
    }
  }

  noteMilestones();
  return {
    time,
    steps,
    finalPoints: state.gesamt_prestige_punkte,
    nodes: boughtCount(),
    total: U.length,
    resets: state.prestigeResets,
    milestones,
    log,
    finalIncome: income(),
    trace,
  };
}

const fmtTime = (s) => {
  if (s === undefined) return "nicht erreicht";
  if (s < 3600) return `${(s / 60).toFixed(0)} Min`;
  if (s < 86400 * 2) return `${(s / 3600).toFixed(1)} Std`;
  return `${(s / 86400).toFixed(1)} Tage (${(s / 3600).toFixed(0)} Std)`;
};
const fmtNum = (n) => (n < 1e6 ? Math.round(n).toLocaleString("de-DE") : n.toExponential(2));

const server = await startServer(ROOT);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  await page.route((url) => !/^(localhost|127\.0\.0\.1)$/.test(url.hostname), (route) => route.abort());
  page.on("pageerror", (e) => console.error("JS-Fehler:", e.message));
  await page.goto(`http://127.0.0.1:${server.port}/index.html`);
  await page.waitForFunction(() => window.gameInstance);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 1000)));

  const started = Date.now();
  const result = await page.evaluate(simulate, OPTIONS);
  console.log(`\nBalance-Simulation (${OPTIONS.clicks} Klicks/s, Prestige ab ${OPTIONS.ratio * 100}% neue Punkte, ${((Date.now() - started) / 1000).toFixed(0)} s Rechenzeit)\n`);
  console.log(`Spielzeit gesamt:    ${fmtTime(result.time)}`);
  console.log(`Prestige-Resets:     ${result.resets}`);
  console.log(`Gesamtpunkte:        ${fmtNum(result.finalPoints)}`);
  console.log(`Knoten gekauft:      ${result.nodes} / ${result.total}`);
  console.log(`Einkommen am Ende:   ${fmtNum(result.finalIncome)} Smileys/s\n`);

  console.log("Prestige-Level erreicht nach:");
  for (const [level, t] of Object.entries(result.milestones.levels)) console.log(`  Level ${level.padStart(6)}  ${fmtTime(t)}`);
  console.log("\nKnotenzahl erreicht nach:");
  for (const [n, t] of Object.entries(result.milestones.nodes)) console.log(`  ${n.padStart(4)} Knoten  ${fmtTime(t)}`);
  console.log("\nSternbild komplett nach:");
  for (const [name, t] of Object.entries(result.milestones.constellations)) console.log(`  ${name.padEnd(10)} ${fmtTime(t)}`);

  console.log("\nVerlauf (jeder n-te Prestige):");
  const step = Math.max(1, Math.floor(result.log.length / 18));
  for (let i = 0; i < result.log.length; i += step) {
    const l = result.log[i];
    console.log(`  ${fmtTime(l.t).padEnd(22)} Punkte ${fmtNum(l.points).padStart(10)} (+${fmtNum(l.gain)})  Knoten ${String(l.nodes).padStart(3)}  Einkommen ${fmtNum(l.inc)}/s`);
  }
  if (result.trace.length) console.log(result.trace.join("\n"));
  console.log("");

  // Prüfmodus: Zeit bis zum vollen Baum muss im Zielfenster liegen
  if (OPTIONS.minDays || OPTIONS.maxDays) {
    const days = result.time / 86400;
    const complete = result.nodes === result.total;
    const problems = [];
    if (!complete) problems.push(`Baum nicht komplett (${result.nodes}/${result.total}) nach ${OPTIONS.hours} Std`);
    if (complete && OPTIONS.minDays && days < OPTIONS.minDays) problems.push(`zu schnell: ${days.toFixed(1)} Tage (Minimum ${OPTIONS.minDays})`);
    if (complete && OPTIONS.maxDays && days > OPTIONS.maxDays) problems.push(`zu langsam: ${days.toFixed(1)} Tage (Maximum ${OPTIONS.maxDays})`);
    if (problems.length) {
      console.error("Balance-Prüfung FEHLGESCHLAGEN: " + problems.join("; "));
      process.exitCode = 1;
    } else {
      console.log(`Balance-Prüfung ok: voller Baum nach ${days.toFixed(1)} Tagen (Ziel ${OPTIONS.minDays}–${OPTIONS.maxDays})`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
