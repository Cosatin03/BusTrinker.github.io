import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve, extname } from "node:path";
import { chromium } from "playwright";
import {
  GAMES,
  GROUP,
  createLocal,
  transition,
  optionList,
  seeded,
} from "../olympiad-core.js";
const root = resolve(import.meta.dirname, ".."),
  results = resolve(root, "test-results");
await mkdir(results, { recursive: true });
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".jpeg": "image/jpeg",
};
const server = createServer(async (req, res) => {
  try {
    const path = resolve(
      root,
      "." + new URL(req.url, "http://localhost").pathname,
    );
    if (!path.startsWith(root + "/")) throw Error();
    res.writeHead(200, {
      "Content-Type": types[extname(path)] || "text/plain",
    });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/trinkspielolympiade.html`,
  key = "bustrinker.olympiad.v1";
const move = (s, id, type, extra = {}) =>
  transition(
    s,
    id,
    { type, revision: s.revision, round: s.round, match: s.match, ...extra },
    seeded(654),
  );
function start(id) {
  return createLocal(
    ["Alex", "Kim"],
    { capital: 5, rounds: 1, enabled: [id] },
    seeded(77),
  );
}
function resolved(s) {
  let count = 0;
  while (s.phase === "play" && s.game.stage !== "reveal") {
    assert.ok(++count < 20);
    const g = s.game,
      id = g.ids[g.index];
    if (g.stage === "bet")
      s = move(s, id, "bet", { stake: 1, choice: optionList(s, id)[0] || "" });
    else if (g.stage === "blackjack") s = move(s, id, "stand");
    else if (g.stage === "door-choice")
      s = move(s, id, "door", { choice: "1" });
    else if (g.stage === "door-final")
      s = move(s, id, "door-final", { choice: "switch" });
    else if (g.stage === "memorize") s = move(s, id, "memorized");
    else if (g.stage === "memory-choice")
      s = move(s, id, "memory", { choice: g.memory });
    else assert.fail(g.stage);
  }
  return s;
}
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.BUSTRINKER_BROWSER_EXECUTABLE || undefined,
  args: ["--no-sandbox"],
});
const errors = [];
async function pageAt(s, width = 390) {
  const context = await browser.newContext({
    viewport: { width, height: 844 },
  });
  await context.route("https://fonts.**/*", (r) => r.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.evaluate(
    ({ key, s }) => localStorage.setItem(key, JSON.stringify(s)),
    { key, s },
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Gespeicherte Olympiade fortsetzen" })
    .click();
  return { page, context };
}
async function noOverflow(page) {
  const dim = await page.evaluate(() => ({
    full: document.documentElement.scrollWidth,
    visible: innerWidth,
  }));
  assert.ok(
    dim.full <= dim.visible + 1,
    `${page.url()} horizontal overflow ${JSON.stringify(dim)}`,
  );
}
try {
  // Real slot UI: every reel physically scrolls, stops at the engine's actual value, and waits before moving on.
  const { page: slot, context: slotContext } = await pageAt(
    start("slots"),
    360,
  );
  await slot.getByRole("button", { name: "Alex ist bereit" }).click();
  await slot.getByRole("button", { name: "★", exact: true }).click();
  await slot.screenshot({
    path: resolve(results, "olympiad-slots-ready.png"),
    fullPage: true,
  });
  await slot
    .getByRole("button", { name: "Einsatz setzen", exact: true })
    .click();
  await slot.getByRole("button", { name: "Kim ist bereit" }).click();
  await slot.getByRole("button", { name: "♦", exact: true }).click();
  await slot
    .getByRole("button", { name: "Walzen starten", exact: true })
    .click();
  await slot.locator(".os-reel-track.spinning").first().waitFor();
  const transforms = () =>
    slot
      .locator(".os-reel-track")
      .evaluateAll((es) => es.map((e) => getComputedStyle(e).transform));
  await slot.waitForTimeout(200);
  const first = await transforms();
  await slot.waitForTimeout(700);
  const second = await transforms();
  assert.ok(
    first.every((v, i) => v !== second[i]),
    "all three reels actually move",
  );
  assert.equal(
    await slot.getByRole("button", { name: "Endauswertung" }).count(),
    0,
  );
  await slot.screenshot({
    path: resolve(results, "olympiad-slots-spinning.png"),
    fullPage: true,
  });
  await slot.getByRole("button", { name: "Endauswertung" }).waitFor();
  const final = await slot.locator(".os-reel").evaluateAll((reels) =>
    reels.map((reel) => {
      const r = reel.getBoundingClientRect(),
        cy = (r.top + r.bottom) / 2;
      const visible = [...reel.querySelectorAll(".os-reel-cell")].find((el) => {
        const c = el.getBoundingClientRect();
        return c.top <= cy && c.bottom >= cy;
      });
      return [reel.dataset.result, visible?.dataset.symbol];
    }),
  );
  for (const [expected, actual] of final)
    assert.equal(actual, expected, "the payline matches the stored symbol");
  await noOverflow(slot);
  await slot.screenshot({
    path: resolve(results, "olympiad-slots-result.png"),
    fullPage: true,
  });
  await slot.reload();
  await slot
    .getByRole("button", { name: "Gespeicherte Olympiade fortsetzen" })
    .click();
  await slot.locator(".os-reel-track.spinning").first().waitFor();
  await slot.getByRole("button", { name: "Endauswertung" }).click();
  await slot.getByRole("heading", { name: "🏆 Endauswertung" }).waitFor();
  await slotContext.close();
  console.log(
    "PASS slot reels move independently, match result, lock progression and survive reload",
  );

  const { page: scratch, context: scratchContext } = await pageAt(
    start("scratch"),
    320,
  );
  await scratch.getByRole("button", { name: "Alex ist bereit" }).click();
  assert.equal(await scratch.locator(".os-scratch-foil").count(), 3);
  await scratch.getByRole("button", { name: "Feld 1 aufreiben" }).click();
  await scratch.waitForFunction(
    () => document.querySelectorAll(".os-scratch-foil").length === 2,
  );
  const field = scratch.getByRole("button", { name: "Feld 2 aufreiben" });
  const r = await field.boundingBox();
  await scratch.mouse.move(r.x + r.width * 0.15, r.y + r.height * 0.25);
  await scratch.mouse.down();
  await scratch.mouse.move(r.x + r.width * 0.85, r.y + r.height * 0.3, {
    steps: 6,
  });
  await scratch.mouse.move(r.x + r.width * 0.15, r.y + r.height * 0.65, {
    steps: 6,
  });
  await scratch.mouse.move(r.x + r.width * 0.85, r.y + r.height * 0.8, {
    steps: 6,
  });
  await scratch.mouse.up();
  await scratch.locator(".os-scratch-field.scratched").nth(1).waitFor();
  await scratch.getByRole("button", { name: "Feld 3 aufreiben" }).click();
  await scratch.getByRole("button", { name: "Weitergeben" }).waitFor();
  await noOverflow(scratch);
  await scratch.screenshot({
    path: resolve(results, "olympiad-scratch.png"),
    fullPage: true,
  });
  await scratchContext.close();
  console.log(
    "PASS scratch canvas, pointer rubbing, reveal and purchase controls",
  );

  // Cover every other discipline's actual preview and its persisted resolution scene.
  const games = GAMES.filter((g) => !["slots", "scratch"].includes(g.id));
  for (let i = 0; i < games.length; i += 4) {
    await Promise.all(
      games.slice(i, i + 4).map(async (game) => {
        const { page, context } = await pageAt(start(game.id), 320);
        try {
          await page.locator(".os-scene.preview").first().waitFor();
          await noOverflow(page);
          const s = resolved(start(game.id));
          assert.ok(
            s.game.animation?.type,
            `${game.id} has no resolution animation`,
          );
          await page.evaluate(
            ({ key, s }) => localStorage.setItem(key, JSON.stringify(s)),
            { key, s },
          );
          await page.reload();
          await page
            .getByRole("button", { name: "Gespeicherte Olympiade fortsetzen" })
            .click();
          await page.locator(".os-scene.running").first().waitFor();
          assert.ok(
            await page.locator(".os-scene.running .os-stage-body > *").count(),
          );
          // The game result remains hidden until the visual sequence finishes.
          const next = GROUP.includes(game.id)
            ? page.getByRole("button", { name: "Endauswertung", exact: true })
            : page.getByRole("button", {
                name: "Weiter zum nächsten Spieler",
                exact: true,
              });
          assert.equal(await next.count(), 0);
          await next.waitFor();
          await noOverflow(page);
          assert.ok(await page.locator(".os-scene.resolved").count());
          if (
            ["dice", "seven", "parity", "coin", "roulette"].includes(game.id)
          ) {
            const canvas = page.locator(".os-scene.resolved .os-webgl canvas");
            await canvas.waitFor();
            assert.ok(
              await canvas.evaluate((e) => e.width > 0 && e.height > 0),
            );
          }
          if (
            [
              "horse",
              "dice",
              "blackjack",
              "roulette",
              "highcard",
              "bingo",
              "target",
              "doors",
            ].includes(game.id)
          )
            await page.screenshot({
              path: resolve(results, `olympiad-${game.id}-result.png`),
              fullPage: true,
            });
          console.log("PASS visual arena:", game.title);
        } finally {
          await context.close();
        }
      }),
    );
  }
  for (const [game, option] of [
    ["mines", "Feld 1"],
    ["treasure", "Kiste 2"],
    ["bingo", "Zahl 3"],
  ]) {
    const { page, context } = await pageAt(start(game), 320);
    await page.getByRole("button", { name: "Alex ist bereit" }).click();
    const control = page.getByRole("button", { name: option, exact: true });
    await control.click();
    assert.equal(await control.getAttribute("aria-pressed"), "true");
    await page
      .getByRole("button", { name: "Einsatz setzen", exact: true })
      .click();
    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      key,
    );
    assert.equal(saved.game.bets[saved.game.ids[0]].choice, option.at(-1));
    await context.close();
  }
  const { page: door, context: dc } = await pageAt(start("doors"), 320);
  await door.getByRole("button", { name: "Alex ist bereit" }).click();
  await door
    .getByRole("button", { name: "Einsatz setzen", exact: true })
    .click();
  await door.getByRole("button", { name: "Tür 1", exact: true }).click();
  await door.locator(".os-door-frame.open-door").waitFor();
  await door.getByRole("button", { name: "Wechseln", exact: true }).click();
  await door.locator(".os-scene.running.os-doors").waitFor();
  await dc.close();
  console.log("PASS interactive mines, treasure, bingo and doors");
  const { page: fallback, context: fc } = await pageAt(
    resolved(start("coin")),
    320,
  );
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      if (String(kind).startsWith("webgl")) return null;
      return original.call(this, kind, ...args);
    };
  });
  await fallback.reload();
  await fallback
    .getByRole("button", { name: "Gespeicherte Olympiade fortsetzen" })
    .click();
  await fallback.locator(".ol-coin-disc").waitFor();
  await fallback
    .getByRole("button", { name: "Endauswertung", exact: true })
    .waitFor();
  await noOverflow(fallback);
  await fc.close();
  console.log(
    "PASS WebGL unavailable: animated fallback and result remain playable",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
