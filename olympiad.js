import {
  GAMES,
  GROUP,
  createLocal,
  transition,
  optionList,
  cardLabel,
  blackjackValue,
  VERSION,
} from "./olympiad-core.js";
import { OlympiadStore } from "./olympiad-store.js";
import {
  getIdentity,
  readSaved,
  save,
  removeSaved,
  normalizeCode,
} from "./session.js";
import { element } from "./cards.js";
const KEY = "bustrinker.olympiad.v1",
  ONLINE = "bustrinker.olympiad.online.v1";
const app = document.querySelector("#app"),
  notice = document.querySelector("#notice"),
  uid = getIdentity().id;
const defaults = {
  rounds: 5,
  capital: 5,
  enabled: GAMES.map((g) => g.id),
  teams: false,
  jokers: true,
};
let state = null,
  mode = "local",
  view = "home",
  config = { ...defaults, ...readSaved("olympiad.settings") },
  names = ["Spieler 1", "Spieler 2"],
  code = "",
  store,
  unsubscribe,
  busy = false,
  onlineReady = false,
  stake = 1,
  choice = "",
  lastActor = "",
  revealed = false,
  animationTimer;
const animationStarts = new Map();
const title = (id) => GAMES.find((g) => g.id === id)?.title || id;
const player = (id) => state.players.find((p) => p.id === id);
const actor = () =>
  mode === "online" ? uid : state.game?.ids[state.game.index];
const host = () => mode === "local" || state.host === uid;
const el = (tag, cls, txt) => element(tag, cls, txt);
const p = (text, cls = "ol-muted") => el("p", cls, text);
const section = (name, desc) => {
  const box = el("section", "ol-panel");
  if (name) box.append(el("h2", "", name));
  if (desc) box.append(p(desc));
  return box;
};
const button = (
  text,
  fn,
  { primary = false, disabled = false, cls = "" } = {},
) => {
  const b = el(
    "button",
    `${primary ? "ol-primary" : "ol-secondary"} ${cls}`,
    text,
  );
  b.type = "button";
  b.disabled = disabled || busy;
  b.onclick = fn;
  return b;
};
const row = (...els) => {
  const r = el("div", "ol-row");
  r.append(...els);
  return r;
};
function label(text, input) {
  const l = el("label", "ol-field");
  l.append(el("span", "", text), input);
  return l;
}
function input(type, value, min, max) {
  const i = el("input");
  i.type = type;
  i.value = value;
  if (min !== undefined) i.min = min;
  if (max !== undefined) i.max = max;
  return i;
}
function select(options, value) {
  const s = el("select");
  for (const [v, t] of options) {
    const o = el("option", "", t);
    o.value = v;
    s.append(o);
  }
  s.value = value;
  return s;
}
function say(text = "") {
  notice.textContent = text;
}
function go(v) {
  view = v;
  say();
  render();
}
function commit(next) {
  state = next;
  if (mode === "local") save(KEY, state);
  render();
}
async function send(id, type, extra = {}) {
  if (busy) return;
  const command = {
    type,
    revision: state.revision,
    round: state.round,
    match: state.match,
    ...extra,
  };
  say();
  if (mode === "local") {
    try {
      commit(transition(state, id, command));
    } catch (e) {
      say(e.message);
    }
    return;
  }
  if (!onlineReady) {
    say("Verbindung nicht bereit. Bitte erneut versuchen.");
    return;
  }
  busy = true;
  render();
  try {
    const next = await store.command(code, uid, command);
    if (!state || next.revision >= state.revision) state = next;
  } catch (e) {
    say(e.message);
  } finally {
    busy = false;
    render();
  }
}
function localStart() {
  try {
    lastActor = "";
    animationStarts.clear();
    config = { ...config, enabled: [...config.enabled] };
    save("olympiad.settings", config);
    state = createLocal(names, config);
    mode = "local";
    go("game");
    save(KEY, state);
  } catch (e) {
    say(e.message);
  }
}
function settingsForm(box, { online = false, settings = config } = {}) {
  const rounds = input("number", settings.rounds, 1, 50),
    capital = select(
      Array.from({ length: 9 }, (_, i) => [i + 2, `${i + 2} Punkte`]),
      settings.capital,
    );
  rounds.onchange = () => (settings.rounds = Number(rounds.value));
  capital.onchange = () => (settings.capital = Number(capital.value));
  box.append(row(label("Runden", rounds), label("Startkapital", capital)));
  const team = input("checkbox", "");
  team.checked = settings.teams;
  team.onchange = () => (settings.teams = team.checked);
  const jokers = input("checkbox", "");
  jokers.checked = settings.jokers;
  jokers.onchange = () => (settings.jokers = jokers.checked);
  box.append(row(label("Teamwertung (2 Teams)", team), label("Joker", jokers)));
  const picker = el("div", "ol-games");
  for (const g of GAMES) {
    const check = input("checkbox", g.id);
    check.checked = settings.enabled.includes(g.id);
    check.onchange = () => {
      settings.enabled = check.checked
        ? [...settings.enabled, g.id]
        : settings.enabled.filter((id) => id !== g.id);
    };
    picker.append(label(`${g.icon} ${g.title}`, check));
  }
  const details = el("details", "ol-details");
  details.append(el("summary", "", "Spiele auswählen / ausschließen"), picker);
  box.append(details);
  if (!online) {
    const count = select(
      Array.from({ length: 9 }, (_, i) => [i + 2, `${i + 2} Spieler`]),
      names.length,
    );
    count.onchange = () => {
      names = Array.from(
        { length: Number(count.value) },
        (_, i) => names[i] || `Spieler ${i + 1}`,
      );
      render();
    };
    box.append(label("Spieleranzahl", count));
    const grid = el("div", "ol-name-grid");
    names.forEach((name, i) => {
      const nameInput = input("text", name);
      nameInput.maxLength = 24;
      nameInput.oninput = () => (names[i] = nameInput.value);
      grid.append(label(`Spieler ${i + 1}`, nameInput));
    });
    box.append(grid);
  }
}
function home() {
  const box = section(
    "Spielmodus wählen",
    "Spielt reihum auf einem Gerät oder über eine gemeinsame Online-Lobby.",
  );
  box.append(
    button("Standardspiel · ein Handy", () => go("setup"), { primary: true }),
    button("Online-Multiplayer", () => go("online")),
    button("Spielegalerie", () => go("gallery")),
    button("Einstellungen", () => go("settings")),
  );
  const saved = readSaved(KEY);
  if (saved?.version === VERSION && saved.phase !== "finished")
    box.append(
      button(
        "Gespeicherte Olympiade fortsetzen",
        () => {
          state = saved;
          mode = "local";
          go("game");
        },
        { primary: true },
      ),
    );
  const session = readSaved(ONLINE);
  if (session?.code)
    box.append(
      button(`Online-Raum ${session.code} fortsetzen`, () =>
        connect(session.code, session.name, "resume"),
      ),
    );
  app.append(box);
}
function setup() {
  const box = section(
    view === "settings" ? "Einstellungen" : "Olympiade vorbereiten",
  );
  settingsForm(box);
  box.append(
    row(
      button("Zurück", () => go("home")),
      button(
        view === "settings" ? "Speichern" : "Olympiade starten",
        () => {
          if (view === "settings") {
            if (!config.enabled.length) {
              say("Wähle mindestens ein Spiel.");
              return;
            }
            save("olympiad.settings", config);
            go("home");
          } else localStart();
        },
        { primary: true },
      ),
    ),
  );
  app.append(box);
}
function gallery() {
  const box = section(
    "Alle Disziplinen",
    "Probiere jede Disziplin einzeln oder stelle deine eigene Olympiade zusammen.",
  );
  const grid = el("div", "ol-gallery");
  for (const g of GAMES) {
    const tile = el("article", "ol-tile");
    tile.append(
      el("span", "ol-icon", g.icon),
      el("h3", "", g.title),
      p(g.description),
      button("Ausprobieren", () => {
        config = { ...config, rounds: 1, enabled: [g.id] };
        go("setup");
      }),
    );
    grid.append(tile);
  }
  box.append(
    grid,
    p(
      "Joker: Plinko mit Multiplikatoren und Blackjack-Duell mit gemeinsam vereinbartem Einsatz.",
    ),
    button("Zurück", () => go("home")),
  );
  app.append(box);
}
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => {
      s.remove();
      reject(new Error("Firebase konnte nicht geladen werden."));
    };
    document.head.append(s);
  });
}
async function backend() {
  if (store) return;
  if (!window.firebase)
    await loadScript(
      "https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js",
    );
  if (!window.firebase.firestore)
    await loadScript(
      "https://www.gstatic.com/firebasejs/8.10.1/firebase-firestore.js",
    );
  if (!window.bustrinkerDb) await loadScript("config.js");
  store = new OlympiadStore(window.bustrinkerDb);
}
const randomCode = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
async function connect(target, name, action) {
  if (busy) return;
  name = String(name || "").trim();
  if (!name || name.length > 24) {
    say("Gib einen Namen mit 1–24 Zeichen ein.");
    return;
  }
  if (action !== "create" && !/^[A-Z0-9]{6}$/.test(target)) {
    say("Gib einen sechsstelligen Raum-Code ein.");
    return;
  }
  busy = true;
  say("Verbindung wird aufgebaut …");
  try {
    await backend();
    let next;
    if (action === "create") {
      for (let i = 0; i < 5; i++) {
        target = randomCode();
        try {
          next = await store.create(target, uid, name, config);
          break;
        } catch (e) {
          if (e.message !== "CODE_COLLISION") throw e;
        }
      }
      if (!next) throw new Error("Kein freier Raum-Code.");
    } else if (action === "resume") next = await store.resume(target, uid);
    else {
      try {
        next = await store.resume(target, uid);
      } catch {
        next = await store.command(target, uid, { type: "join", name });
      }
    }
    unsubscribe?.();
    lastActor = "";
    animationStarts.clear();
    mode = "online";
    code = target;
    state = next;
    onlineReady = true;
    view = "game";
    save(ONLINE, { code, name });
    unsubscribe = store.subscribe(
      code,
      (next) => {
        if (
          next.phase === "closed" ||
          !next.players.some((x) => x.id === uid)
        ) {
          disconnect();
          say("Raum wurde geschlossen.");
          return;
        }
        onlineReady = true;
        if (next.revision >= state.revision) state = next;
        render();
      },
      (e) => {
        onlineReady = false;
        say(e.message);
        render();
      },
    );
    say();
  } catch (e) {
    say(
      e.code === "permission-denied"
        ? "Firebase verweigert den Zugriff. Die Firestore-Regeln für Olympiade-Räume müssen freigeschaltet werden."
        : e.message,
    );
  } finally {
    busy = false;
    render();
  }
}
function online() {
  const box = section(
    "Online-Lobby",
    "Jede Person spielt auf ihrem eigenen Handy.",
  );
  const name = input(
    "text",
    getIdentity().nickname || readSaved(ONLINE)?.name || "",
  );
  name.maxLength = 24;
  const target = input(
    "text",
    new URLSearchParams(location.search).get("olympiad") || "",
  );
  target.maxLength = 6;
  box.append(
    label("Dein Name", name),
    button("Raum erstellen", () => connect("", name.value, "create"), {
      primary: true,
    }),
    label("Raum-Code", target),
    button("Raum beitreten", () =>
      connect(normalizeCode(target.value), name.value, "join"),
    ),
    button("Zurück", () => go("home")),
  );
  app.append(box);
}
function disconnect() {
  unsubscribe?.();
  unsubscribe = null;
  state = null;
  code = "";
  onlineReady = false;
  removeSaved(ONLINE);
  go("home");
}
function exit() {
  if (!confirm("Spielansicht verlassen? Dein Spielstand bleibt erhalten."))
    return;
  if (mode === "online") {
    unsubscribe?.();
    unsubscribe = null;
    onlineReady = false;
  }
  state = null;
  go("home");
}
function ranking(box, list = state.players) {
  const ranks = el("div", "ol-ranking");
  [...list]
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.balance - a.balance ||
        b.wins - a.wins,
    )
    .forEach((p, i) => {
      const r = el("div", "ol-rank");
      r.append(
        el("b", "ol-rank-num", String(i + 1).padStart(2, "0")),
        el(
          "span",
          "",
          p.name +
            (mode === "online" && p.id === uid ? " (du)" : "") +
            (!p.active ? " · raus" : "") +
            (state.settings.teams ? " · Team " + (p.team + 1) : ""),
        ),
        el("strong", "ol-points", `${p.balance} P`),
        el(
          "small",
          "",
          `${p.wins ?? 0} Siege${p.losses !== undefined ? ` · ${p.losses} Niederlagen · ${p.ties} Unentschieden` : ""}`,
        ),
      );
      ranks.append(r);
    });
  box.append(ranks);
  if (state.settings.teams) {
    const totals = [0, 1].map((t) =>
      list.filter((p) => p.team === t).reduce((a, p) => a + p.balance, 0),
    );
    box.append(
      p(totals.map((points, t) => `Team ${t + 1}: ${points} P`).join(" · ")),
    );
    if (state.phase === "finished")
      box.append(
        p(
          totals[0] === totals[1]
            ? "Teamwertung: Unentschieden"
            : `Team ${totals[0] > totals[1] ? 1 : 2} gewinnt die Teamwertung.`,
          "ol-positive",
        ),
      );
  }
}
function lobby() {
  const box = section(
    `Raum ${code}`,
    `${state.players.length} / 10 Spieler · ${host() ? "Du bist Host" : "Warte auf den Host"}`,
  );
  const list = el("div", "ol-ranking");
  state.players.forEach((p) =>
    list.append(
      el("div", "ol-rank", p.name + (p.id === state.host ? " · Host" : "")),
    ),
  );
  box.append(
    list,
    button("Einladungslink kopieren", async () => {
      const url = new URL(location.href);
      url.searchParams.set("olympiad", code);
      try {
        await navigator.clipboard.writeText(url.href);
        say("Einladungslink kopiert.");
      } catch {
        say(url.href);
      }
    }),
  );
  if (host()) {
    const copy = structuredClone(state.settings);
    settingsForm(box, { online: true, settings: copy });
    box.append(
      button("Einstellungen übernehmen", () =>
        send(uid, "settings", { settings: copy }),
      ),
      button(
        "Olympiade starten",
        () => send(uid, "start", { settings: copy }),
        { primary: true, disabled: state.players.length < 2 },
      ),
    );
  } else
    box.append(
      p(
        `${state.settings.rounds} Runden · ${state.settings.capital} Punkte Startkapital`,
      ),
    );
  box.append(
    button("Lobby verlassen", async () => {
      await send(uid, "leave");
      if (!state?.players.some((p) => p.id === uid)) disconnect();
    }),
  );
  app.append(box);
}
function hand(cards) {
  const r = el("div", "ol-cards");
  cards.forEach((c) => {
    const text = cardLabel(c);
    r.append(el("span", `ol-card ${/[♥♦]/.test(text) ? "red" : ""}`, text));
  });
  return r;
}
function available(id) {
  const g = state.game;
  return (
    state.phase === "play" &&
    (GROUP.includes(g.id)
      ? g.ids.includes(id) && !g.bets[id]
      : g.ids[g.index] === id)
  );
}
function betUI(box, id) {
  const g = state.game,
    me = player(id),
    max = Math.min(10, me.balance);
  const opts = ["doors", "match"].includes(g.id) ? [] : optionList(state, id);
  stake = Math.max(1, Math.min(stake, max));
  if (!opts.includes(choice)) choice = "";
  if (g.id === "higher") box.append(p("Vorherige Karte"), hand([g.reference]));
  if (g.id === "highcard") {
    const secret = button("Karte gedrückt halten", () => {}, {
      cls: "ol-secret",
    });
    const reveal = () => {
      secret.textContent = cardLabel(g.secret[id]);
      secret.classList.add("revealed");
    };
    const hide = () => {
      secret.textContent = "Karte gedrückt halten";
      secret.classList.remove("revealed");
    };
    secret.onpointerdown = (e) => {
      secret.setPointerCapture?.(e.pointerId);
      reveal();
    };
    secret.onpointerup = hide;
    secret.onpointercancel = hide;
    secret.onblur = hide;
    secret.onkeydown = (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        reveal();
      }
    };
    secret.onkeyup = hide;
    box.append(secret);
  }
  if (opts.length) {
    const list = el("div", "ol-choice-grid");
    opts.forEach((opt) => {
      const text =
        g.id === "horse"
          ? `🏇 Pferd ${opt}`
          : g.id === "mines"
            ? `▧ ${opt}`
            : g.id === "treasure"
              ? `🧰 ${opt}`
              : opt;
      const b = button(
        text,
        () => {
          choice = opt;
          list.querySelectorAll("button").forEach((x) => {
            x.classList.toggle("selected", x === b);
            x.setAttribute("aria-pressed", String(x === b));
          });
          confirmBet.disabled = false;
        },
        { cls: choice === opt ? "selected" : "" },
      );
      b.setAttribute("aria-pressed", String(choice === opt));
      list.append(b);
    });
    box.append(list);
  }
  const stakeRow = el("div", "ol-stakes");
  const value = el("output", "", `${stake} P`);
  const slider = input("range", stake, 1, max);
  slider.setAttribute("aria-label", "Punkteeinsatz");
  const minus = button("−", () => adjust(stake - 1)),
    plus = button("+", () => adjust(stake + 1));
  function adjust(v) {
    stake = Math.max(1, Math.min(max, v));
    slider.value = stake;
    value.value = `${stake} P`;
    minus.disabled = stake <= 1;
    plus.disabled = stake >= max;
  }
  slider.oninput = () => adjust(Number(slider.value));
  adjust(stake);
  stakeRow.append(minus, value, plus, slider);
  const confirmBet = button(
    "Einsatz setzen",
    () => {
      const chosen = choice;
      choice = "";
      send(id, "bet", { stake, choice: chosen });
    },
    { primary: true, disabled: opts.length > 0 && !choice },
  );
  box.append(p("Dein Einsatz · 1–10 Punkte"), stakeRow, confirmBet);
}
function play() {
  const g = state.game,
    game = GAMES.find((x) => x.id === g.id),
    id = actor(),
    me = player(id);
  const box = section(`${game.icon} ${game.title}`, game.description);
  box.prepend(
    el("p", "ol-kicker", `RUNDE ${state.round} / ${state.settings.rounds}`),
  );
  const bar = el("div", "ol-progress");
  bar.style.setProperty(
    "--progress",
    `${(state.round / state.settings.rounds) * 100}%`,
  );
  box.append(bar);
  if (GROUP.includes(g.id))
    box.append(
      p(`${Object.keys(g.bets).length} / ${g.ids.length} Einsätze bestätigt`),
    );
  if (!me || !available(id)) {
    box.append(
      p(
        `Warte auf ${GROUP.includes(g.id) ? "die anderen Spieler" : player(g.ids[g.index])?.name || "die Runde"} …`,
      ),
    );
  } else {
    const key = `${state.match}:${state.round}:${id}`;
    if (key !== lastActor) {
      lastActor = key;
      stake = 1;
      choice = "";
      revealed = mode === "online";
    }
    box.append(
      el(
        "div",
        "ol-turn",
        `${me.name} · ${me.balance} Punkte · ${me.wins} Siege`,
      ),
    );
    if (!revealed) {
      box.append(
        p("Gib das Handy weiter."),
        button(
          `${me.name} ist bereit`,
          () => {
            revealed = true;
            render();
          },
          { primary: true },
        ),
      );
    } else if (g.stage === "bet") betUI(box, id);
    else if (g.stage === "blackjack") {
      box.append(
        p(`Deine Hand · ${blackjackValue(g.hand)}`),
        hand(g.hand),
        p("Bank · eine Karte verdeckt"),
        hand([g.bank[0]]),
        row(
          button("Karte ziehen", () => send(id, "hit")),
          button("Halten", () => send(id, "stand"), { primary: true }),
        ),
      );
    } else if (g.stage === "scratch") {
      const tiles = el("div", "ol-choice-grid");
      g.ticket.values.forEach((v, i) => {
        const tile = button(
          g.ticket.open.includes(i) ? v : "▧ Aufreiben",
          () => send(id, "scratch", { field: i }),
          { disabled: g.ticket.open.includes(i), cls: "ol-scratch" },
        );
        let origin = null;
        tile.onpointerdown = (e) => {
          origin = { x: e.clientX, y: e.clientY };
          tile.setPointerCapture?.(e.pointerId);
        };
        tile.onpointermove = (e) => {
          if (
            origin &&
            Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 18
          ) {
            origin = null;
            send(id, "scratch", { field: i });
          }
        };
        tile.onpointerup = tile.onpointercancel = () => {
          origin = null;
        };
        tiles.append(tile);
      });
      box.append(tiles);
      if (g.ticket.open.length === 3)
        box.append(
          p(
            new Set(g.ticket.values).size === 1
              ? "Gewonnen! +10 Punkte"
              : "Kein Gewinn",
          ),
          row(
            button("Los kaufen · 2 P", () => send(id, "buy"), {
              disabled: me.balance < 2,
            }),
            button("Weitergeben", () => send(id, "pass"), { primary: true }),
          ),
        );
    } else if (g.stage === "door-choice") {
      box.append(
        row(
          ...["1", "2", "3"].map((choice) =>
            button(`🚪 ${choice}`, () => send(id, "door", { choice })),
          ),
        ),
      );
    } else if (g.stage === "door-final") {
      box.append(
        p(`Tür ${g.empty} ist leer. Du hast Tür ${g.selected}.`),
        row(
          button("Bleiben", () => send(id, "door-final", { choice: "stay" })),
          button(
            "Wechseln",
            () => send(id, "door-final", { choice: "switch" }),
            { primary: true },
          ),
        ),
      );
    } else if (g.stage === "memorize") {
      box.append(
        el("div", "ol-memory", g.memory),
        button("Gemerkte Karte verdecken", () => send(id, "memorized"), {
          primary: true,
        }),
      );
    } else if (g.stage === "memory-choice") {
      box.append(
        row(
          ...["★", "●", "♥", "♦", "♣"].map((choice) =>
            button(choice, () => send(id, "memory", { choice })),
          ),
        ),
      );
    }
  }
  if (g.results.length) {
    const last = g.results.at(-1);
    box.append(
      p(
        `${player(last.id).name}: ${last.detail} · ${last.delta >= 0 ? "+" : ""}${last.delta} P`,
      ),
    );
  }
  app.append(box);
  const stats = section("Aktueller Stand");
  ranking(stats);
  app.append(stats);
}
function animate(box, anim, key) {
  if (!anim) return;
  const durations = {
    horse: 6500,
    coin: 1800,
    dice: 2200,
    wheel: 3000,
    roulette: 2800,
    cards: 700,
    plinko: 3000,
  };
  const duration = durations[anim.type] || 0;
  key = `${state.match}:${key}`;
  if (!animationStarts.has(key)) {
    animationStarts.set(key, Date.now());
    clearTimeout(animationTimer);
    animationTimer = setTimeout(render, duration);
  }
  const elapsed = Date.now() - animationStarts.get(key),
    playing = elapsed < duration;
  const arena = el(
    "div",
    `ol-animation ${playing ? "running" : ""} ol-${anim.type}`,
  );
  arena.style.setProperty("--elapsed", `-${elapsed}ms`);
  if (anim.type === "horse") {
    for (let i = 1; i <= 4; i++) {
      const lane = el("div", "ol-lane");
      lane.append(el("span", "", `#${i}`));
      const runner = el(
        "span",
        `ol-horse-runner ${String(i) === anim.winner ? "winner" : ""}`,
        "🏇",
      );
      runner.style.setProperty(
        "--end",
        String(i) === anim.winner ? "100%" : `${78 + i * 3}%`,
      );
      runner.style.setProperty("--delay", `${i * 90}ms`);
      lane.append(runner);
      arena.append(lane);
    }
  } else if (anim.type === "coin") {
    const coin = el(
      "div",
      `ol-coin-disc ${anim.winner === "Zahl" ? "tails" : ""}`,
    );
    coin.append(el("span", "front", "K"), el("span", "back", "Z"));
    arena.append(coin);
  } else if (anim.type === "dice") {
    anim.values.forEach((n, i) => {
      const die = el("span", "ol-die", "⚀⚁⚂⚃⚄⚅"[n - 1]);
      die.style.animationDelay = `${i * 650 - elapsed}ms`;
      arena.append(die);
    });
  } else if (anim.type === "wheel") {
    const wheel = el("div", "ol-wheel-disc");
    const ids = state.game.ids,
      n = ids.length,
      colors = ["#dafa7a", "#ecc2a8", "#7ba8df", "#8ccef0", "#d4a3e8"];
    wheel.style.background = `conic-gradient(${ids.map((id, i) => `${colors[i % colors.length]} ${(i * 360) / n}deg ${((i + 1) * 360) / n}deg`).join(",")})`;
    wheel.style.setProperty(
      "--rotate",
      `${1440 - ((ids.indexOf(anim.winner) + 0.5) * 360) / n}deg`,
    );
    ids.forEach((id, i) => {
      const name = el("span", "ol-wheel-label", player(id).name);
      name.style.transform = `rotate(${((i + 0.5) * 360) / n}deg) translateY(-73px) rotate(-90deg)`;
      wheel.append(name);
    });
    arena.append(el("span", "ol-pointer", "▼"), wheel);
  } else if (anim.type === "roulette") {
    arena.append(
      el("span", "ol-roulette-disc", "◉"),
      el("strong", "", playing ? "Dreht …" : anim.winner),
    );
  } else if (anim.type === "cards") {
    state.game.ids.forEach((id) => {
      const tile = el(
        "div",
        state.game.results.find((r) => r.id === id)?.outcome === "win"
          ? "ol-winning-card"
          : "",
      );
      tile.append(hand([state.game.secret[id]]), p(player(id).name));
      arena.append(tile);
    });
  } else if (anim.type === "plinko") {
    const board = el("div", "ol-plinko-board");
    for (let r = 0; r < 8; r++) {
      const pins = el("div", "ol-pins");
      for (let k = 0; k <= r; k++) pins.append(el("i"));
      board.append(pins);
    }
    const ball = el("span", "ol-ball", "●");
    let x = 0;
    const keyframes = [{ left: "50%", top: "0%" }];
    anim.path.forEach((right, i) => {
      x += right ? 1 : -1;
      keyframes.push({ left: `${50 + x * 5}%`, top: `${(i + 1) * 10.5}%` });
    });
    board.append(ball);
    arena.append(
      board,
      row(
        ...[3, 2, 0.5, 1, 0.5, 1, 0.5, 2, 3].map((x) =>
          el("span", "ol-bin", `×${x}`),
        ),
      ),
    );
    if (playing)
      requestAnimationFrame(() => {
        if (ball.isConnected) {
          const a = ball.animate(keyframes, {
            duration,
            fill: "forwards",
            easing: "linear",
          });
          a.currentTime = elapsed;
        }
      });
    else {
      ball.style.left = keyframes.at(-1).left;
      ball.style.top = keyframes.at(-1).top;
    }
  }
  box.append(arena);
  return playing;
}
function distributor(box, from) {
  const targets = state.players.filter((x) => x.id !== from.id && x.active);
  const max = Math.min(
    from.balance - (state.phase === "summary" ? 1 : 0),
    from.balance - (from.duelLocked || 0),
  );
  if (!from.active || max < 1 || !targets.length) return;
  const target = select(
      targets.map((x) => [x.id, x.name]),
      targets[0].id,
    ),
    amount = input("number", 1, 1, max);
  box.append(
    row(
      label(`${from.name}: Punkte verschenken`, target),
      label("Punkte", amount),
      button("Verschenken", () =>
        send(from.id, "gift", {
          to: target.value,
          amount: Number(amount.value),
        }),
      ),
    ),
  );
}
function jokerUI(box) {
  const j = state.joker;
  if (j.type === "plinko") {
    box.append(el("h3", "", `${player(j.challenger).name} · Plinko`));
    if (
      !animate(
        box,
        { ...j, type: "plinko" },
        `plinko:${state.round}:${j.challenger}`,
      )
    ) {
      box.append(p(`${j.before} × ${j.factor} = ${j.after} Punkte`));
      if (host() || uid === j.challenger)
        box.append(
          button(
            "Weiter",
            () => send(mode === "local" ? state.host : uid, "joker-close"),
            { primary: true },
          ),
        );
    }
    return;
  }
  const a = player(j.challenger),
    b = player(j.opponent);
  box.append(el("h3", "", `${a.name} gegen ${b.name}`));
  if (j.stage === "offer") {
    box.append(p(`${a.name} schlägt ${j.offer} Punkte vor.`));
    if (mode === "local" || uid === b.id) {
      const amount = input(
        "number",
        j.offer,
        1,
        Math.min(10, a.balance, b.balance),
      );
      box.append(
        label("Dein Einsatzvorschlag", amount),
        row(
          button("Ablehnen", () =>
            send(b.id, "duel-answer", { decline: true }),
          ),
          button(
            "Duell beginnen",
            () => send(b.id, "duel-answer", { amount: Number(amount.value) }),
            { primary: true },
          ),
        ),
      );
    }
  } else if (j.stage === "play") {
    box.append(p(`Einsatz: ${j.stake} P · ${player(j.turn).name} ist dran`));
    if (mode === "local" || uid === j.turn) {
      box.append(
        hand(j.hands[j.turn]),
        p(`${blackjackValue(j.hands[j.turn])} Augen`),
        row(
          button("Ziehen", () => send(j.turn, "duel-hit")),
          button("Halten", () => send(j.turn, "duel-stand"), { primary: true }),
        ),
      );
    }
  } else {
    box.append(
      p(
        j.outcome === "tie"
          ? "Unentschieden"
          : `${j.outcome === "win" ? a.name : b.name} gewinnt ${j.stake} Punkte.`,
      ),
      p(`${a.name} · ${blackjackValue(j.hands[a.id])}`),
      hand(j.hands[a.id]),
      p(`${b.name} · ${blackjackValue(j.hands[b.id])}`),
      hand(j.hands[b.id]),
    );
    if (host() || uid === j.challenger)
      box.append(
        button(
          "Weiter",
          () => send(mode === "local" ? state.host : uid, "joker-close"),
          { primary: true },
        ),
      );
  }
}
function summary() {
  const g = state.game,
    box = section(`Runde ${state.round} · ${title(g.id)}`);
  if (animate(box, g.animation, `round:${state.round}:${g.id}`)) {
    box.append(p("Die Entscheidung läuft …"));
    app.append(box);
    return;
  }
  if (g.detail) box.append(el("h3", "", g.detail));
  for (const r of g.results) {
    box.append(
      row(
        el("span", "ol-result-name", player(r.id).name),
        p(r.detail),
        el(
          "strong",
          r.delta < 0 ? "ol-negative" : "ol-positive",
          `${r.delta >= 0 ? "+" : ""}${r.delta} P`,
        ),
      ),
    );
  }
  ranking(box);
  if (state.joker) {
    jokerUI(box);
    app.append(box);
    return;
  }
  const own =
    mode === "local"
      ? state.players
      : state.players.filter((p) => p.id === uid);
  for (const p of own.filter((p) => p.active)) {
    if (!p.balance) {
      box.append(
        el("h3", "", `${p.name}: keine Punkte mehr`),
        row(
          button("Mit 3 Punkten weiterspielen", () => send(p.id, "revive"), {
            primary: true,
          }),
          button("Ausscheiden", () => send(p.id, "retire")),
        ),
      );
      continue;
    }
    const actions = el("details", "ol-details ol-player-actions");
    actions.append(el("summary", "", `${p.name} · Punkte & Joker`));
    actions.open = mode === "online";
    distributor(actions, p);
    if (state.settings.jokers) {
      const controls = el("div", "ol-joker");
      if (p.plinko)
        controls.append(
          button(`${p.name} · Plinko-Joker`, () => send(p.id, "plinko")),
        );
      const opponents = state.players.filter(
        (x) => x.active && x.id !== p.id && x.balance > 0,
      );
      if (p.duel && opponents.length) {
        const target = select(
            opponents.map((x) => [x.id, x.name]),
            opponents[0].id,
          ),
          amount = input(
            "number",
            1,
            1,
            Math.min(10, p.balance, opponents[0].balance),
          );
        target.onchange = () => {
          amount.max = Math.min(10, p.balance, player(target.value).balance);
          amount.value = Math.min(Number(amount.value), Number(amount.max));
        };
        controls.append(
          label(`${p.name} · Duellgegner`, target),
          label("Einsatzvorschlag", amount),
          button("Blackjack-Duell", () =>
            send(p.id, "duel", {
              to: target.value,
              amount: Number(amount.value),
            }),
          ),
        );
      }
      if (controls.children.length) actions.append(controls);
    }
    if (actions.children.length > 1) box.append(actions);
  }
  if (host())
    box.append(
      button(
        state.round >= state.settings.rounds
          ? "Endauswertung"
          : "Nächste Runde",
        () => send(state.host, "next"),
        {
          primary: true,
          disabled: state.players.some((p) => p.active && !p.balance),
        },
      ),
    );
  else box.append(p("Der Host startet die nächste Runde."));
  app.append(box);
}
function finished() {
  const winners = state.final.filter(
    (p) => p.active && p.balance === state.final[0]?.balance,
  );
  const box = section(
    "🏆 Endauswertung",
    winners.length
      ? `${winners.map((p) => p.name).join(" & ")} gewinnt die Olympiade!`
      : "Olympiade beendet",
  );
  ranking(box, state.final);
  box.append(p("Die Rangliste bleibt auch nach Punktespenden erhalten."));
  for (const p of state.players.filter(
    (p) => mode === "local" || p.id === uid,
  )) {
    const actions = el("details", "ol-details ol-player-actions");
    actions.append(
      el("summary", "", `${p.name} · ${p.balance} P · Punkte verschenken`),
    );
    distributor(actions, p);
    if (actions.children.length > 1) box.append(actions);
  }
  const history = el("details", "ol-details");
  history.append(el("summary", "", "Rundenverlauf"));
  for (const round of state.history)
    history.append(
      p(
        `${round.round}. ${title(round.id)} · ${round.results.map((r) => `${player(r.id).name} ${r.delta >= 0 ? "+" : ""}${r.delta}`).join(" · ")}`,
      ),
    );
  box.append(history);
  if (host())
    box.append(
      button(
        "Revanche",
        () => {
          animationStarts.clear();
          lastActor = "";
          send(state.host, "rematch");
        },
        { primary: true },
      ),
    );
  box.append(
    button("Zur Startseite", () => {
      if (mode === "local") {
        removeSaved(KEY);
        state = null;
        go("home");
      } else disconnect();
    }),
  );
  app.append(box);
}
function render() {
  app.replaceChildren();
  if (view === "home") home();
  else if (view === "settings" || view === "setup") setup();
  else if (view === "gallery") gallery();
  else if (view === "online") online();
  else if (state) {
    if (mode === "online")
      app.append(
        p(
          `Raum ${code} · ${onlineReady ? "online" : "Verbindung unterbrochen"}`,
        ),
      );
    if (state.phase === "lobby") lobby();
    else if (state.phase === "play") play();
    else if (state.phase === "summary") summary();
    else if (state.phase === "finished") finished();
    if (state.phase !== "lobby")
      app.append(button("Spielansicht verlassen", exit));
  }
}
window.addEventListener("offline", () => {
  if (mode === "online") {
    onlineReady = false;
    render();
  }
});
window.addEventListener("online", () => {
  if (mode === "online" && code) {
    say("Verbindung wird wiederhergestellt …");
    store
      .resume(code, uid)
      .then((next) => {
        state = next;
        onlineReady = true;
        say();
        render();
      })
      .catch((e) => say(e.message));
  }
});
if (new URLSearchParams(location.search).has("olympiad")) view = "online";
render();
