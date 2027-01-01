import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { chromium } from "playwright";
import { MemoryFirestore } from "./memory-firestore.js";

const root = resolve(import.meta.dirname, "..");
const results = resolve(root, "test-results");
await mkdir(results, { recursive: true });
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".jpeg": "image/jpeg",
};
const server = createServer(async (req, res) => {
  try {
    const path = resolve(
      root,
      "." +
        new URL(req.url, "http://localhost").pathname.replace(
          /\/$/,
          "/index.html",
        ),
    );
    if (!path.startsWith(root + "/")) throw new Error();
    res.writeHead(200, {
      "Content-Type": types[extname(path)] || "text/plain",
    });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const db = new MemoryFirestore(),
  errors = [],
  watchers = new Map();
let browser;
async function notify() {
  await Promise.all(
    [...watchers].flatMap(([page, subs]) =>
      [...subs].map(async ([id, sub]) => {
        if (page.isClosed()) return;
        try {
          await page.evaluate(
            ({ id, data }) => window.notifyTestSnapshot?.(id, data),
            { id, data: db.read(sub.path, sub.collection) },
          );
        } catch {
          /* Page navigated. */
        }
      }),
    ),
  );
}
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BUSTRINKER_BROWSER_EXECUTABLE || undefined,
    args: ["--no-sandbox"],
  });
  async function pageAt(width = 390) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      isMobile: width < 600,
      hasTouch: width < 600,
    });
    // Fonts are not a dependency of gameplay, and tests don't need network access.
    await context.route("https://fonts.**/*", (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on("pageerror", (error) => errors.push(error.message));
    watchers.set(page, new Map());
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) watchers.get(page).clear();
    });
    await page.exposeFunction("firestoreBridge", async (type, data) => {
      if (type === "read") return db.read(data.path);
      if (type === "subscribe") {
        watchers.get(page).set(data.id, data);
        return db.read(data.path, data.collection);
      }
      if (type === "unsubscribe") {
        watchers.get(page).delete(data.id);
        return;
      }
      if (type === "commit") {
        const ok = db.commit(data.reads, data.writes);
        if (ok) await notify();
        return ok;
      }
    });
    await page.addInitScript({
      content: await readFile(resolve(root, "tests/browser-db.js"), "utf8"),
    });
    return page;
  }
  async function fit(page) {
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  }
  const screen=await pageAt(1366);
  await screen.setViewportSize({width:1366,height:768});
  // Deterministic first draft includes a raft and spikes.
  await screen.addInitScript(()=>{Math.random=()=>0;});
  await screen.goto(base);
  await screen.getByText("Auf die Klippe",{exact:false}).first().click();
  await screen.screenshot({path:resolve(results,"klippe-home.png")});
  await screen.getByText("Raum erstellen",{exact:false}).click();
  const code=await screen.locator(".code").innerText();
  const phones=await Promise.all([pageAt(320),pageAt(390)]);
  const [a,b]=phones;
  await b.addInitScript(()=>{window.RTCPeerConnection=undefined;});
  await Promise.all(phones.map(async (phone,i)=>{
    await phone.goto(base+"/kritzelklippe.html?room="+code);
    await phone.getByLabel("Name",{exact:true}).fill(i?"Bob":"Ada");
    await phone.getByText("Leeren",{exact:true}).click();
    await phone.locator("#editor").tap();
    await fit(phone);
    await phone.getByText("Beitreten  →",{exact:true}).tap();
    await phone.locator(".code").waitFor();
  }));
  for(const phone of phones) assert.equal(await phone.locator("select").count(),0);
  await a.getByText("Vollbild",{exact:true}).tap();
  await a.waitForFunction(()=>!!document.fullscreenElement);
  await a.getByText("Verkleinern",{exact:true}).tap();
  await a.waitForFunction(()=>!document.fullscreenElement);
  async function checkCross(phone) {
    const [up,left,right,down]=await Promise.all(["up","left","right","down"].map(dir=>
      phone.locator(".pad ."+dir).boundingBox()));
    const pad=await phone.locator(".pad").boundingBox();
    assert.ok(right.x>=pad.x+pad.width*.65 && left.x<pad.x+1);
    assert.ok(Math.abs(up.x+up.width/2-pad.x-pad.width/2)<1);
    assert.ok(up.y<left.y && left.y<down.y && left.x<up.x && up.x<right.x);
    assert.ok(Math.abs(up.x-down.x)<1 && Math.abs(left.y-right.y)<1);
  }
  const current=()=>db.read("rooms/"+code).value;
  assert.equal(current().players.length,2);
  assert.ok(current().players.every(p=>/^0*10*$/.test(p.face)));
  await screen.screenshot({path:resolve(results,"klippe-lobby.png")});
  await screen.getByLabel("Runden").selectOption("3");
  await a.setViewportSize({width:640,height:320});
  await b.setViewportSize({width:844,height:390});
  await screen.getByText("Partie starten").click();
  await a.locator(".tiles").waitFor();
  await a.screenshot({path:resolve(results,"klippe-pick.png"),fullPage:true});
  await Promise.all(phones.map(phone=>phone.locator(".tiles button").filter({hasText:"Fähre"}).tap({timeout:1500}).catch(()=>{})));
  await screen.waitForFunction(()=>document.querySelectorAll(".chip").length===2 &&
    [...document.querySelectorAll(".chip")].some(n=>n.textContent.includes(" · ")));
  assert.equal(current().players.filter(p=>p.pick).length,1);
  const loser=current().players.find(p=>!p.pick).name==="Ada"?a:b;
  await loser.locator(".tiles button.claimed").waitFor();
  const winner=loser===a?b:a;
  await loser.locator(".tiles button").filter({hasText:"Kleber"}).tap();
  await b.locator(".pad").waitFor();
  await b.reload();
  await b.locator(".pad").waitFor();
  await fit(a);
  await a.screenshot({path:resolve(results,"klippe-build.png"),fullPage:true});
  await a.locator(".pad").waitFor();
  for(const phone of phones) {
    await fit(phone);
    await checkCross(phone);
    const [left,map,right]=await Promise.all([".pad",".board",".actions"].map(s=>phone.locator(s).boundingBox()));
    assert.ok(left.x+left.width<=map.x && map.x+map.width<=right.x+1);
    assert.ok(await phone.evaluate(()=>[...document.querySelectorAll(".builder button")].every(b=>{
      const r=b.getBoundingClientRect();
      return r.top>=0 && r.bottom<=innerHeight;
    })));
  }
  await winner.locator(".pad button").last().tap();
  console.log("Builder",await winner.locator(".builder").innerText(),errors);
  await winner.getByText("Setzen",{exact:true}).tap();
  await winner.getByText("Bereit zum Start").waitFor();
  await loser.getByText("Haftet an Fähre.",{exact:true}).waitFor();
  assert.equal(await loser.getByText("Testlauf").count(),0);
  await loser.getByText("Vollbild",{exact:true}).waitFor();
  await fit(loser);
  await loser.screenshot({path:resolve(results,"klippe-glue.png"),fullPage:true});
  await loser.getByText("Ankleben",{exact:true}).tap();
  await a.locator(".controls").waitFor();
  await b.locator(".controls").waitFor();
  await a.getByText("Direkt verbunden").waitFor();
  await b.getByText("Über Firebase").waitFor();
  await fit(a);
  await screen.screenshot({path:resolve(results,"klippe-race.png")});
  await checkCross(a);
  await checkCross(b);
  const duck=a.getByRole("button",{name:"Ducken",exact:true});
  await duck.hover();
  await a.mouse.down();
  await a.locator(".crouch.held").waitFor();
  await a.mouse.up();
  await a.locator(".crouch.held").waitFor({state:"hidden"});
  const left=a.locator(".controls button").first();
  assert.equal(await left.evaluate(b=>getComputedStyle(b).userSelect),"none");
  await left.hover();
  await a.mouse.down();
  await a.locator(".controls .held").waitFor();
  await a.evaluate(()=>window.dispatchEvent(new Event("orientationchange")));
  assert.equal(await a.locator(".controls .held").count(),0);
  await a.mouse.up();
  await Promise.all(phones.map(async phone=>{
    const box=await phone.locator(".controls button").nth(1).boundingBox();
    await phone.mouse.move(box.x+20,box.y+20);
    await phone.mouse.down();
  }));
  await screen.getByText("Zwischenstand").waitFor({timeout:13000});
  assert.equal(current().phase,"result");
  assert.ok(current().players.every(p=>p.result.time===null));
  await screen.getByText("Nächste Runde").click();
  await b.locator(".tiles").waitFor();
  assert.equal(current().round,2);
  assert.equal(current().blocks.length,2);
  const [raft,spikes]=current().blocks;
  assert.equal(raft.y,9);
  assert.equal(spikes.parent,raft.uid);
  assert.equal(spikes.kind,"gum");
  assert.deepEqual(errors,[]);
  console.log("PASS catalog, display + 2 controllers, drawing, simultaneous picks, adhesive on raft, reload, WebRTC and Firestore input, scoring");
} finally {
  await browser?.close();
  server.close();
}
