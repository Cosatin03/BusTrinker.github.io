import { dispose3D } from "./olympiad-3d.js?v=arena5";
import {
  GAMES,
  isGroup,
  createLocal,
  transition,
  optionList,
  cardLabel,
  blackjackValue,
  VERSION,
} from "./olympiad-core.js?v=arena5";
import { OlympiadStore } from "./olympiad-store.js?v=arena5";
import {
  getIdentity,
  readSaved,
  save,
  removeSaved,
  normalizeCode,
} from "./session.js";
import { element } from "./cards.js";
import {
  sceneDuration,
  scenePreview,
  resultScene,
  blackjackTable,
  scratchTicket,
  doorBoard,
  memoryCard,
} from "./olympiad-scenes.js?v=arena5";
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
  revealed = false;
let motionMode = readSaved("olympiad.motion") || "full",
  playbackFrame = 0,
  activePlayback = null,
  pendingSnapshot = null;
const animationStarts = new Map();
const title = (id) => GAMES.find((g) => g.id === id)?.title || id;
const player = (id) => state.players.find((p) => p.id === id);
let localGroupActor = "";
const actor = () =>
  mode === "online"
    ? uid
    : isGroup(state.game) &&
        state.game.ids.includes(localGroupActor) &&
        !state.game.bets[localGroupActor]
      ? localGroupActor
      : state.game?.ids[state.game.index];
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
    ...(state.game?.personal?.[id]
      ? { playerRevision: state.game.personal[id].revision }
      : {}),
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
    const motion = select(
      [
        ["full", "Vollständig (empfohlen)"],
        ["system", "Systemeinstellung"],
        ["reduced", "Reduziert"],
      ],
      motionMode,
    );
    motion.onchange = () => {
      motionMode = motion.value;
      save("olympiad.motion", motionMode);
      applyMotion();
    };
    box.append(label("Spielanimationen", motion));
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
        if (
          activePlayback &&
          (next.round !== state.round ||
            next.match !== state.match ||
            next.phase === "finished")
        ) {
          if (!pendingSnapshot || next.revision > pendingSnapshot.revision)
            pendingSnapshot = next;
          return;
        }
        const wasReady = onlineReady;
        onlineReady = true;
        if (
          next.revision < state.revision ||
          (wasReady && next.revision === state.revision)
        )
          return;
        const before = state.game?.personal?.[uid],
          after = next.game?.personal?.[uid];
        const sameTurn =
          state.phase === "play" &&
          next.phase === "play" &&
          state.round === next.round &&
          state.match === next.match &&
          before &&
          after &&
          before.revision === after.revision;
        state = next;
        if (sameTurn && !busy) {
          const badge = app.querySelector(".ol-parallel-progress");
          if (badge)
            badge.textContent = `${Object.values(next.game.personal).filter((x) => x.done).length} / ${next.game.ids.length} fertig · Alle spielen gleichzeitig`;
          const liveRank = app.querySelector("#ol-live-rank");
          if (liveRank) {
            const fresh = section("Aktueller Stand");
            fresh.id = "ol-live-rank";
            ranking(fresh);
            liveRank.replaceWith(fresh);
          }
          return;
        }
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
function available(id) {
  const g = state.game;
  if (g.personal)
    return state.phase === "play" && !!g.personal[id] && !g.personal[id].done;
  return (
    state.phase === "play" &&
    (isGroup(g) ? g.ids.includes(id) && !g.bets[id] : g.ids[g.index] === id)
  );
}
function betUI(box, id, g = state.game) {
  const me = player(id),
    max = Math.min(10, me.balance);
  const opts = ["doors", "match"].includes(g.id)
    ? []
    : optionList({ ...state, game: g }, id);
  stake = Math.max(1, Math.min(stake, max));
  if (!opts.includes(choice)) choice = "";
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
  const lever = box.querySelector("button.os-lever");
  const selectedButtons = [];
  const selectOption = (opt) => {
    choice = opt;
    selectedButtons.forEach((b) => {
      const selected = b.dataset.option === opt;
      b.classList.toggle("selected", selected);
      b.setAttribute("aria-pressed", String(selected));
    });
    confirmBet.disabled = false;
    if (lever) lever.disabled = false;
  };
  if (opts.length) {
    const sceneControls = [
      ...box.querySelectorAll("button[data-option]"),
    ].filter((b) => opts.includes(b.dataset.option));
    if (sceneControls.length === opts.length) {
      for (const b of sceneControls) {
        b.disabled = busy;
        b.classList.toggle("selected", choice === b.dataset.option);
        b.setAttribute("aria-pressed", String(choice === b.dataset.option));
        b.onclick = () => selectOption(b.dataset.option);
        selectedButtons.push(b);
      }
      box.append(p("Wähle direkt auf der Spielfläche."));
    } else {
      const list = el("div", `ol-choice-grid os-choice-${g.id}`);
      opts.forEach((opt) => {
        const icons = {
          "★": "⭐",
          "●": "🔔",
          "♥": "🍒",
          "♦": "💎",
          "♣": "🍀",
        };
        const label =
          g.id === "horse"
            ? `🏇 Pferd ${opt}`
            : g.id === "slots"
              ? icons[opt]
              : g.id === "rps"
                ? `${{ Schere: "✌", Stein: "✊", Papier: "✋" }[opt]} ${opt}`
                : opt;
        const b = button(label, () => selectOption(opt), {
          cls: choice === opt ? "selected" : "",
        });
        b.dataset.option = opt;
        b.setAttribute("aria-pressed", String(choice === opt));
        if (["slots", "rps"].includes(g.id)) b.setAttribute("aria-label", opt);
        if (g.id === "horse")
          b.style.setProperty(
            "--horse-color",
            ["#f4bb53", "#54d5cd", "#ff786d", "#9d9bfa"][Number(opt) - 1],
          );
        selectedButtons.push(b);
        list.append(b);
      });
      box.append(list);
    }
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
    g.id === "slots" && !isGroup(g)
      ? "Einsatz setzen · Walzen starten"
      : "Einsatz setzen",
    () => {
      const chosen = choice;
      choice = "";
      send(id, "bet", { stake, choice: chosen });
    },
    {
      primary: true,
      disabled: opts.length > 0 && !choice,
      cls: g.id === "slots" ? "os-slot-cta" : "",
    },
  );
  if (lever) {
    if (isGroup(g) && Object.keys(g.bets).length < g.ids.length - 1)
      lever.setAttribute("aria-label", "Einsatz bestätigen");
    lever.disabled = confirmBet.disabled;
    lever.onclick = () => confirmBet.click();
  }
  box.append(p("Dein Einsatz · 1–10 Punkte"), stakeRow, confirmBet);
}
function play() {
  const parent = state.game,
    id = actor(),
    me = player(id),
    g = parent.personal?.[id]?.game || parent,
    game = GAMES.find((x) => x.id === parent.id);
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
  if (parent.personal)
    box.append(
      p(
        `${Object.values(parent.personal).filter((x) => x.done).length} / ${parent.ids.length} fertig · Alle spielen gleichzeitig`,
        "ol-muted ol-parallel-progress",
      ),
    );
  if (parent.personal?.[id]?.done) {
    box.append(p("Du bist fertig. Warte auf die anderen."));
    app.append(box);
    return;
  }
  if (mode === "local" && isGroup(g) && g.id !== "highcard") {
    const seats = el("div", "ol-seats");
    for (const pid of g.ids) {
      const done = !!g.bets[pid];
      const b = button(
        done ? `${player(pid).name} ✓` : `${player(pid).name} ist bereit`,
        () => {
          localGroupActor = pid;
          render();
        },
        { disabled: done, cls: pid === id ? "selected" : "" },
      );
      seats.append(b);
    }
    box.append(seats);
  }
  if (g.stage === "reveal") {
    const turnId = g.ids[g.index],
      turn = player(turnId);
    box.append(el("div", "ol-turn", `${turn.name} · Entscheidung`));
    const playing = animate(
      box,
      g.animation,
      `turn:${state.round}:${id}:${g.index}:${g.results.length}`,
      g,
    );
    if (!playing) {
      const result = g.results.at(-1);
      const outcome = el("div", `os-outcome ${result.outcome}`);
      outcome.append(
        el(
          "span",
          "os-outcome-label",
          result.outcome === "win"
            ? "GEWONNEN"
            : result.outcome === "loss"
              ? "VERLOREN"
              : "UNENTSCHIEDEN",
        ),
        el(
          "strong",
          "os-outcome-points",
          `${result.delta > 0 ? "+" : ""}${result.delta} P`,
        ),
        el("span", "os-outcome-detail", result.detail),
      );
      box.append(outcome);
      if (mode === "local" || uid === turnId)
        box.append(
          button(
            parent.personal ? "Fertig" : "Weiter zum nächsten Spieler",
            () => send(turnId, "continue"),
            { primary: true },
          ),
        );
      else box.append(p(`${turn.name} schließt die Auswertung ab …`));
    } else box.append(p("Ergebnis wird aufgedeckt …"));
    app.append(box);
    if (!playing) {
      const stats = section("Aktueller Stand");
      stats.id = "ol-live-rank";
      ranking(stats);
      app.append(stats);
    }
    return;
  }
  // The game table is present before anyone places a bet, also on waiting phones.
  if (g.stage === "bet") {
    const preview = scenePreview(g, state.players);
    if (preview) box.append(preview);
  }
  if (isGroup(g))
    box.append(
      p(
        `${Object.keys(g.bets).length} / ${g.ids.length} Einsätze bestätigt · Die Animation startet automatisch, sobald alle gesetzt haben.`,
        "ol-group-progress",
      ),
    );
  if (!me || !available(id)) {
    box.append(
      p(
        `Warte auf ${isGroup(g) ? "die anderen Spieler" : player(g.ids[g.index])?.name || "die Runde"} …`,
      ),
    );
  } else {
    const key = `${state.match}:${state.round}:${id}`;
    if (key !== lastActor) {
      lastActor = key;
      stake = 1;
      choice = "";
      revealed = mode === "online" || (isGroup(g) && g.id !== "highcard");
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
    } else if (g.stage === "bet") betUI(box, id, g);
    else if (g.stage === "blackjack") {
      box.append(
        blackjackTable(g.hand, g.bank, { reveal: false, playerName: me.name }),
        row(
          button("Karte ziehen", () => send(id, "hit")),
          button("Halten", () => send(id, "stand"), { primary: true }),
        ),
      );
    } else if (g.stage === "scratch") {
      box.append(
        scratchTicket(g.ticket, (field) => send(id, "scratch", { field })),
      );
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
            button(
              parent.personal ? "Fertig" : "Weitergeben",
              () => send(id, "pass"),
              { primary: true },
            ),
          ),
        );
    } else if (g.stage === "door-choice") {
      box.append(
        doorBoard({}, (choice) => send(id, "door", { choice })),
        p("Tippe auf eine Tür."),
      );
    } else if (g.stage === "door-final") {
      box.append(
        doorBoard(g),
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
        memoryCard(g.memory),
        button("Gemerkte Karte verdecken", () => send(id, "memorized"), {
          primary: true,
        }),
      );
    } else if (g.stage === "memory-choice") {
      box.append(
        memoryCard(null, true),
        row(
          ...["★", "●", "♥", "♦", "♣"].map((choice) =>
            button(
              { "★": "⭐", "●": "🔔", "♥": "🍒", "♦": "💎", "♣": "🍀" }[
                choice
              ],
              () => send(id, "memory", { choice }),
            ),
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
  stats.id = "ol-live-rank";
  ranking(stats);
  app.append(stats);
}
function fullMotion() {
  return (
    motionMode === "full" ||
    (motionMode === "system" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}
function applyMotion() {
  document.body.dataset.olMotion = fullMotion() ? "full" : "reduced";
}
function animate(box, anim, key, game = state.game) {
  if (!anim) return false;
  const duration = fullMotion() ? sceneDuration[anim.type] || 0 : 0;
  key = `${state.match}:${key}`;
  if (!animationStarts.has(key)) animationStarts.set(key, { elapsed: 0 });
  const entry = animationStarts.get(key),
    playing = entry.elapsed < duration;
  const scene = resultScene(
    anim,
    game,
    state.players,
    playing,
    entry.elapsed,
    () => entry.elapsed,
  );
  box.append(scene);
  if (playing) {
    scene.classList.add("os-cinematic");
    scene.dataset.duration = String(duration);
    const intro = el("div", "os-cinema-intro");
    intro.append(
      el(
        "strong",
        "os-cinema-title",
        anim.type === "plinko" ? "Plinko-Joker" : title(game.id),
      ),
      el(
        "span",
        "os-cinema-sub",
        `RUNDE ${state.round} / ${state.settings.rounds} · ${isGroup(game) ? "GEMEINSAME AUFLÖSUNG" : "SPIELAUFLÖSUNG"}`,
      ),
    );
    scene.querySelector(".os-stage-top").append(intro);
    const bottom = el("div", "os-cinema-controls");
    const meter = el("div", "os-cinema-meter");
    meter.append(el("i"));
    const count = el("span", "os-cinema-count", "0 %");
    bottom.append(
      meter,
      row(
        count,
        button(
          "Überspringen",
          () => {
            entry.elapsed = duration;
            finishPlayback();
          },
          { cls: "os-skip" },
        ),
      ),
    );
    scene.append(bottom);
    activePlayback = {
      root: scene,
      entry,
      duration,
      meter: meter.firstChild,
      count,
      base: entry.elapsed,
      rpsCount: scene.querySelector(".os-rps-countdown"),
    };
  } else if (duration > 0) {
    box.append(
      button(
        "Animation erneut ansehen",
        () => {
          animationStarts.delete(key);
          render();
        },
        { cls: "os-replay" },
      ),
    );
  }
  return playing;
}
function finishPlayback() {
  cancelAnimationFrame(playbackFrame);
  activePlayback = null;
  if (pendingSnapshot) {
    const next = pendingSnapshot;
    pendingSnapshot = null;
    if (!state || next.revision > state.revision) state = next;
  }
  render();
}
function tickPlayback() {
  const a = activePlayback;
  if (!a) return;
  const { root, entry, duration, base } = a;
  let last = null,
    animations = new Set();
  const frame = (now) => {
    if (activePlayback !== a || !root.isConnected) return;
    if (document.hidden || root.dataset.ready !== "true") {
      last = null;
      playbackFrame = requestAnimationFrame(frame);
      return;
    }
    const current =
      typeof root.getAnimations === "function"
        ? root.getAnimations({ subtree: true })
        : [];
    for (const motion of current) {
      if (!animations.has(motion)) {
        try {
          motion.pause();
          animations.add(motion);
        } catch {}
      }
    }
    if (last !== null)
      entry.elapsed = Math.min(
        duration,
        entry.elapsed + Math.min(120, Math.max(0, now - last)),
      );
    last = now;
    for (const motion of animations) {
      try {
        motion.currentTime = motion.olAbsolute
          ? entry.elapsed
          : entry.elapsed - base;
      } catch {}
    }
    root.dataset.elapsed = String(Math.round(entry.elapsed));
    if (a.rpsCount) {
      const word =
        entry.elapsed < 1400
          ? String(Math.max(1, 3 - Math.floor(entry.elapsed / 466.67)))
          : "AUFDECKEN";
      if (a.rpsCount.textContent !== word) a.rpsCount.textContent = word;
    }
    const percent = Math.round((entry.elapsed / duration) * 100);
    a.meter.style.width = `${percent}%`;
    a.count.textContent = `${percent} %`;
    if (entry.elapsed >= duration) {
      finishPlayback();
      return;
    }
    playbackFrame = requestAnimationFrame(frame);
  };
  playbackFrame = requestAnimationFrame(frame);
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
        blackjackTable(j.hands[j.turn], [null, null], {
          reveal: false,
          playerName: player(j.turn).name,
          bankName: "GEGNER · VERDECKT",
        }),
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
      blackjackTable(j.hands[a.id], j.hands[b.id], {
        reveal: true,
        playerName: a.name,
        bankName: b.name,
      }),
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
  const empty = state.players.filter((p) => p.active && p.balance === 0);
  if (empty.length)
    box.append(
      el(
        "div",
        "ol-decision-notice",
        `${empty.map((p) => p.name).join(", ")}: Bitte zuerst mit 3 Punkten fortsetzen oder ausscheiden. Erst danach ist die nächste Runde möglich.`,
      ),
    );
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
  cancelAnimationFrame(playbackFrame);
  activePlayback = null;
  dispose3D();
  applyMotion();
  document.body.dataset.olView =
    view === "game" && state?.phase !== "lobby" ? "game" : view;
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
  document.body.classList.toggle("ol-cinema-active", !!activePlayback);
  if (activePlayback) tickPlayback();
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
