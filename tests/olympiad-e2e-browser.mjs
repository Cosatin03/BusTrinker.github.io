import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve, extname } from "node:path";
import { chromium, webkit } from "playwright";
import { GAMES, GROUP } from "../olympiad-core.js";
const root = resolve(import.meta.dirname, "..");
const results = resolve(root, "test-results");
await mkdir(results, { recursive: true });
const mime = {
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
    res.writeHead(200, { "Content-Type": mime[extname(path)] || "text/plain" });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/trinkspielolympiade.html`;
const engine = process.env.OLYMPIAD_WEBKIT === "1" ? webkit : chromium;
const browser = await engine.launch({
  headless: true,
  ...(engine === chromium
    ? {
        args: ["--no-sandbox"],
        executablePath: process.env.BUSTRINKER_BROWSER_EXECUTABLE || undefined,
      }
    : {}),
});
const errors = [];
const tap = (page, name) =>
  page.getByRole("button", { name, exact: true }).tap();
async function motion(page, id, index) {
  const scene = page.locator(".os-cinematic");
  await scene.waitFor({ timeout: 25000 });
  await page.waitForFunction(
    () => document.querySelector(".os-cinematic")?.dataset.ready === "true",
    {},
    { timeout: 25000 },
  );
  const size = await scene.evaluate((el) => ({
    w: el.getBoundingClientRect().width,
    h: el.getBoundingClientRect().height,
    top: el.getBoundingClientRect().top,
    vw: innerWidth,
    vh: innerHeight,
    mode: document.body.dataset.olMotion,
    front: el.contains(
      document.elementFromPoint(innerWidth / 2, innerHeight / 2),
    ),
  }));
  assert.equal(size.mode, "full");
  assert.ok(
    size.front &&
      Math.abs(size.w - size.vw) < 2 &&
      Math.abs(size.h - size.vh) < 3 &&
      Math.abs(size.top) < 2,
    `not fullscreen: ${id} ${JSON.stringify(size)}`,
  );
  // Capture the visible arena directly. Locator screenshots wait for a stable layout,
  // which can cause the capture to miss a short, continuously moving scene.
  const capture = async () => {
    const clip = await page.evaluate(() => {
      const r = document
        .querySelector(".os-cinematic .os-stage-body")
        ?.getBoundingClientRect();
      if (!r) return null;
      const x = Math.max(0, Math.floor(r.left)),
        y = Math.max(0, Math.floor(r.top));
      return {
        x,
        y,
        width: Math.min(innerWidth - x, Math.floor(r.width)),
        height: Math.min(innerHeight - y, Math.floor(r.height)),
      };
    });
    assert.ok(
      clip && clip.width > 0 && clip.height > 0,
      "arena must be visible while capturing",
    );
    return page.screenshot({
      clip,
      timeout: 15000,
      animations: "allow",
      scale: "css",
    });
  };
  const before = await capture();
  const initial = await scene.evaluate((el) => ({
    elapsed: Number(el.dataset.elapsed || 0),
    duration: Number(el.dataset.duration),
  }));
  let changed = false;
  // Sampling multiple distinct moments avoids confusing a periodic animation with a static one.
  for (const delta of [300, 620, 950]) {
    const target = Math.min(initial.duration - 180, initial.elapsed + delta);
    await page.waitForFunction(
      (t) =>
        Number(document.querySelector(".os-cinematic")?.dataset.elapsed) > t,
      target,
      { timeout: 25000 },
    );
    const frame = await capture();
    if (!before.equals(frame)) {
      changed = true;
      break;
    }
  }
  assert.ok(changed, `no visible pixel change: ${id}`);
  if (["slots", "coin", "dice", "horse", "roulette"].includes(id))
    await page.screenshot({
      path: resolve(results, `arena-live-${id}-${index}.png`),
    });
  await scene.waitFor({ state: "detached", timeout: 30000 });
}
async function run(game) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  await context.route("https://fonts.**/*", (r) => r.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on("pageerror", (e) => errors.push(`${game.id}: ${e.message}`));
  try {
    await page.goto(url);
    await tap(page, "Spielegalerie");
    await page
      .locator(".ol-tile")
      .filter({
        has: page.getByRole("heading", { name: game.title, exact: true }),
      })
      .getByRole("button", { name: "Ausprobieren" })
      .tap();
    await page.getByLabel("Spieler 1", { exact: true }).fill("Alex");
    await page.getByLabel("Spieler 2", { exact: true }).fill("Kim");
    await tap(page, "Olympiade starten");
    const group = GROUP.includes(game.id);
    for (const [index, name] of ["Alex", "Kim"].entries()) {
      await tap(page, `${name} ist bereit`);
      if (game.id === "scratch") {
        for (let i = 1; i <= 3; i++) {
          await tap(page, `Feld ${i} aufreiben`);
          const peeling = page.locator(".os-scratch-field.peeling");
          await peeling.waitFor({ timeout: 1500 });
          assert.notEqual(
            await peeling
              .locator("canvas")
              .evaluate((el) => getComputedStyle(el).animationName),
            "none",
          );
          await peeling.waitFor({ state: "detached" });
        }
        await tap(page, "Weitergeben");
        continue;
      }
      if (game.id === "highcard") {
        const secret = page.getByRole("button", {
          name: "Karte gedrückt halten",
        });
        const box = await secret.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.locator(".ol-secret.revealed").waitFor();
        await page.mouse.up();
      }
      const options = page.locator("button[data-option]:enabled");
      if (await options.count()) await options.first().tap();
      await tap(page, "Einsatz setzen");
      if (group) continue;
      if (game.id === "blackjack") {
        await Promise.race([
          page.getByRole("button", { name: "Halten", exact: true }).waitFor(),
          page.locator(".os-cinematic").waitFor(),
        ]);
        const hold = page.getByRole("button", { name: "Halten", exact: true });
        if (await hold.isVisible()) await hold.tap();
      }
      if (game.id === "doors") {
        await tap(page, "Tür 1");
        await tap(page, "Wechseln");
      }
      if (game.id === "match") {
        await tap(page, "Gemerkte Karte verdecken");
        await tap(page, "⭐");
      }
      await motion(page, game.id, index);
      await tap(page, "Weiter zum nächsten Spieler");
    }
    if (group) await motion(page, game.id, 0);
    if (game.id === "coin") {
      await tap(page, "Animation erneut ansehen");
      await page.locator(".os-cinematic").waitFor();
      await page.waitForFunction(
        () =>
          Number(document.querySelector(".os-cinematic")?.dataset.elapsed) >
          300,
      );
      await tap(page, "Überspringen");
    }
    await tap(page, "Endauswertung");
    await page.getByRole("heading", { name: "🏆 Endauswertung" }).waitFor();
    const labels = await page.locator(".ol-rank").allTextContents();
    assert.ok(
      labels.some((x) => x.includes("Alex")) &&
        labels.some((x) => x.includes("Kim")),
    );
    assert.equal(await page.locator("#notice").textContent(), "");
    console.log("PASS actual touch gameplay and motion:", game.title);
  } catch (e) {
    await page
      .screenshot({ path: resolve(results, `arena-failure-${game.id}.png`) })
      .catch(() => {});
    throw new Error(`${game.id}: ${e.message}`, { cause: e });
  } finally {
    await context.close();
  }
}
try {
  const games = process.env.OLYMPIAD_GAMES
    ? GAMES.filter((g) => process.env.OLYMPIAD_GAMES.split(",").includes(g.id))
    : GAMES;
  for (let i = 0; i < games.length; i += 2)
    await Promise.all(games.slice(i, i + 2).map(run));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
