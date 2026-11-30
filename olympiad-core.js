import { color as rouletteColor } from "./roulette-core.js";
export const VERSION = 1;
export const GAMES = [
  [
    "blackjack",
    "Blackjack",
    "🂡",
    "Reihum gegen die Bank. Ziehen oder halten, ohne 21 zu übersteigen.",
  ],
  ["horse", "Pferderennen", "🏇", "Alle tippen auf eines von vier Pferden."],
  [
    "scratch",
    "Rubbellose",
    "🎟",
    "Ein Gratislos, weitere für 2 Punkte. Drei gleiche Symbole bringen 10 Punkte.",
  ],
  [
    "dice",
    "Würfelserie",
    "🎲",
    "Drei Würfel: alle verschieden, ein Paar oder drei gleiche.",
  ],
  ["coin", "Münzwurf", "🪙", "Kopf oder Zahl? Alle tippen vor dem Wurf."],
  [
    "higher",
    "Höher / Tiefer",
    "↕",
    "Alle tippen auf dieselbe nächste Karte. Gleich zählt dreifach.",
  ],
  [
    "highcard",
    "Höchste Karte",
    "♠",
    "Sieh deine Karte verdeckt an. Die höchste Karte gewinnt.",
  ],
  [
    "wheel",
    "Glücksrad",
    "🎡",
    "Alle Namen auf einem Rad. Der ausgewählte Name gewinnt.",
  ],
  [
    "mines",
    "Minenfeld",
    "💎",
    "Alle wählen ein Feld. Eine Mine versteckt sich darunter.",
  ],
  [
    "roulette",
    "Farbenroulette",
    "🔴",
    "Rot, Schwarz oder Grün auf dem Roulette-Rad.",
  ],
  ["slots", "Automat", "🍒", "Tippe auf ein Symbol, dann drehen drei Walzen."],
  ["rps", "Schere Stein Papier", "✂", "Spiele gegen die Bank."],
  [
    "seven",
    "Glückssieben",
    "7",
    "Sind zwei Würfel zusammen unter, genau oder über sieben?",
  ],
  [
    "parity",
    "Gerade / Ungerade",
    "◐",
    "Tippe auf die Augenzahl eines Würfels.",
  ],
  [
    "treasure",
    "Schatzkisten",
    "🧰",
    "Wähle eine von drei Kisten. Eine enthält den Schatz.",
  ],
  ["color", "Kartenfarbe", "♥", "Rot oder Schwarz? Eine Karte entscheidet."],
  [
    "suit",
    "Kartensymbol",
    "♣",
    "Welches der vier Kartensymbole wird gezogen?",
  ],
  ["range", "Zahlensuche", "🔢", "Liegt die Zufallszahl in 1–3, 4–6 oder 7–9?"],
  [
    "bingo",
    "Mini-Bingo",
    "▦",
    "Wähle eine Zahl. Drei verschiedene Zahlen werden gezogen.",
  ],
  ["target", "Zielscheibe", "🎯", "Tippe auf Innenring, Mitte oder Außenring."],
  [
    "doors",
    "Geheimtüren",
    "🚪",
    "Eine Tür wählen und nach dem Hinweis wechseln oder bleiben.",
  ],
  [
    "match",
    "Symbol-Match",
    "✨",
    "Merke dir das Symbol und wähle es anschließend aus.",
  ],
].map(([id, title, icon, description]) => ({ id, title, icon, description }));
const LEGACY_GROUP = [
  "horse",
  "dice",
  "coin",
  "highcard",
  "wheel",
  "roulette",
  "seven",
  "parity",
  "color",
  "suit",
  "range",
  "bingo",
];
export const GROUP = [
  ...LEGACY_GROUP,
  "slots",
  "rps",
  "treasure",
  "target",
  "higher",
  "mines",
];
export const isGroup = (game) => game?.group ?? LEGACY_GROUP.includes(game?.id);
const PARALLEL = ["blackjack", "scratch", "doors", "match"];
const PERSONAL_ACTIONS = new Set([
  "bet",
  "hit",
  "stand",
  "continue",
  "scratch",
  "buy",
  "pass",
  "door",
  "door-final",
  "memorized",
  "memory",
]);
const SYMBOLS = ["★", "●", "♥", "♦", "♣"];
const SUITS = ["♥", "♦", "♠", "♣"];
const choices = {
  horse: ["1", "2", "3", "4"],
  dice: ["verschieden", "Paar", "Drilling"],
  coin: ["Kopf", "Zahl"],
  higher: ["höher", "tiefer", "gleich"],
  roulette: ["Rot", "Schwarz", "Grün"],
  slots: SYMBOLS,
  rps: ["Schere", "Stein", "Papier"],
  seven: ["unter", "sieben", "über"],
  parity: ["gerade", "ungerade"],
  treasure: ["1", "2", "3"],
  color: ["Rot", "Schwarz"],
  suit: SUITS,
  range: ["1–3", "4–6", "7–9"],
  bingo: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
  target: ["Innenring", "Mitte", "Außenring"],
  doors: ["1", "2", "3"],
  match: SYMBOLS,
};
const fail = (condition, message) => {
  if (!condition) throw new Error(message);
};
const integer = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const rand = (rng, n) => Math.floor(rng() * n);
const pick = (rng, list) => list[rand(rng, list.length)];
export function seeded(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
const shuffle = (rng, values) => {
  const list = [...values];
  for (let i = list.length - 1; i > 0; i--) {
    const j = rand(rng, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};
const deck = (rng) =>
  shuffle(
    rng,
    Array.from({ length: 52 }, (_, i) => i),
  );
const rank = (c) => (c % 13) + 2;
export const cardLabel = (c) =>
  `${{ 11: "B", 12: "D", 13: "K", 14: "A" }[rank(c)] || rank(c)}${SUITS[Math.floor(c / 13)]}`;
export function blackjackValue(hand) {
  let total = 0,
    aces = 0;
  for (const c of hand) {
    const r = rank(c);
    total += r === 14 ? 11 : Math.min(10, r);
    if (r === 14) aces++;
  }
  while (total > 21 && aces-- > 0) total -= 10;
  return total;
}
export function settings(input = {}) {
  const enabled = input.enabled ?? GAMES.map((g) => g.id);
  fail(
    Array.isArray(enabled) &&
      enabled.length &&
      enabled.every((id) => GAMES.some((g) => g.id === id)),
    "Wähle mindestens ein Spiel.",
  );
  const rounds = Number(input.rounds ?? 5),
    capital = Number(input.capital ?? 5);
  fail(
    integer(rounds, 1, 50) && integer(capital, 2, 10),
    "Ungültige Einstellungen.",
  );
  return {
    rounds,
    capital,
    enabled: [...new Set(enabled)],
    teams: Boolean(input.teams),
    jokers: input.jokers !== false,
  };
}
const player = (id, name) => {
  fail(
    typeof id === "string" && id.length > 0 && id.length <= 64,
    "Ungültige Spieler-ID.",
  );
  name = String(name ?? "").trim();
  fail(
    name.length > 0 && name.length <= 24,
    "Name muss 1–24 Zeichen lang sein.",
  );
  return {
    id,
    name,
    balance: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    given: 0,
    received: 0,
    duelLocked: 0,
    active: true,
    plinko: true,
    duel: true,
    team: 0,
  };
};
export function createLobby(host, name, input) {
  return {
    version: VERSION,
    online: true,
    revision: 0,
    host,
    phase: "lobby",
    settings: settings(input),
    players: [player(host, name)],
    round: 0,
    match: 0,
    order: [],
    game: null,
    history: [],
    final: [],
  };
}
export function createLocal(names, input, rng = Math.random) {
  fail(
    Array.isArray(names) && names.length >= 2 && names.length <= 10,
    "2–10 Spieler erforderlich.",
  );
  const s = createLobby("local-0", names[0], input);
  s.online = false;
  s.players = names.map((name, i) => player(`local-${i}`, name));
  return start(s, rng);
}
const active = (s) => s.players.filter((p) => p.active);
const get = (s, id) => s.players.find((p) => p.id === id);
const current = (s) => s.game?.ids[s.game.index];
export const optionList = (s, id) =>
  s.game?.id === "mines"
    ? Array.from({ length: Math.max(12, s.game.ids.length + 2) }, (_, i) =>
        String(i + 1),
      ).filter((x) => !s.game.opened.includes(x))
    : s.game?.id === "wheel" ||
        s.game?.id === "blackjack" ||
        s.game?.id === "highcard"
      ? []
      : choices[s.game?.id] || [];
function start(s, rng) {
  fail(
    s.players.length >= 2 && s.players.length <= 10,
    "2–10 Spieler erforderlich.",
  );
  s.players = s.players.map((p, i) => ({
    ...player(p.id, p.name),
    balance: s.settings.capital,
    team: i % 2,
  }));
  s.round = 0;
  s.match = (s.match || 0) + 1;
  s.order = [];
  s.history = [];
  s.final = [];
  s.joker = null;
  return nextRound(s, rng);
}
function finish(s) {
  s.phase = "finished";
  s.final = [...s.players]
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.balance - a.balance ||
        b.wins - a.wins,
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      balance: p.balance,
      wins: p.wins,
      losses: p.losses,
      ties: p.ties,
      given: p.given,
      received: p.received,
      active: p.active,
      team: p.team,
    }));
  s.game = null;
}
function nextRound(s, rng) {
  if (s.round >= s.settings.rounds || active(s).length < 2) {
    finish(s);
    return s;
  }
  if (!s.order.length) s.order = shuffle(rng, s.settings.enabled);
  const id = s.order.shift();
  s.round++;
  const ids = active(s).map((p) => p.id);
  const shift = (s.round - 1) % ids.length;
  const cards = deck(rng);
  s.game = {
    id,
    group: GROUP.includes(id),
    ids: [...ids.slice(shift), ...ids.slice(0, shift)],
    index: 0,
    stage: id === "scratch" ? "scratch" : "bet",
    bets: {},
    results: [],
    cards,
    reference: cards.pop(),
    opened: [],
    mine: String(1 + rand(rng, Math.max(12, ids.length + 2))),
    secret: {},
    detail: "",
    animation: null,
  };
  const g = s.game;
  if (id === "highcard") for (const pid of g.ids) g.secret[pid] = g.cards.pop();
  if (id === "scratch") newTicket(g, rng);
  if ((s.online ?? !s.host.startsWith("local-")) && PARALLEL.includes(id)) {
    g.personal = Object.fromEntries(
      g.ids.map((pid) => {
        const turn = structuredClone(g);
        turn.ids = [pid];
        turn.index = 0;
        turn.cards = deck(rng);
        turn.reference = turn.cards.pop();
        if (id === "scratch") newTicket(turn, rng);
        return [pid, { revision: 0, done: false, game: turn }];
      }),
    );
  }
  s.phase = "play";
  return s;
}
function newTicket(g, rng) {
  g.ticket = {
    values: Array.from({ length: 3 }, () => pick(rng, SYMBOLS)),
    open: [],
    paid: false,
  };
}
function result(s, id, stake, outcome, mult, detail) {
  const p = get(s, id);
  const delta =
    outcome === "win" ? stake * mult : outcome === "loss" ? -stake : 0;
  p.balance += delta;
  p.duelLocked = Math.min(p.duelLocked || 0, p.balance);
  if (outcome === "win") p.wins++;
  else if (outcome === "loss") p.losses++;
  else p.ties++;
  s.game.results.push({ id, stake, outcome, delta, detail });
}
function summary(s) {
  s.phase = "summary";
  s.game.stage = "done";
  s.history.push({
    round: s.round,
    id: s.game.id,
    results: structuredClone(s.game.results),
  });
}
function advance(s, rng) {
  const g = s.game;
  g.index++;
  g.animation = null;
  g.stage = g.id === "scratch" ? "scratch" : "bet";
  if (g.index >= g.ids.length) {
    summary(s);
    return;
  }
  if (g.id === "scratch") newTicket(g, rng);
}
// Keep the authoritative result in the room until its visual sequence is shown.
// A separate continue action is required; this also survives reloads and reconnects.
function reveal(g, animation) {
  g.animation = animation;
  g.stage = "reveal";
}
function draw(g) {
  fail(g.cards.length > 0, "Keine Karten mehr.");
  return g.cards.pop();
}
function scoreChoice(g, rng) {
  const id = g.id;
  let winner,
    detail,
    anim = null,
    mult = 2;
  switch (id) {
    case "horse":
      winner = String(rand(rng, 4) + 1);
      detail = `Pferd ${winner} gewinnt!`;
      anim = { type: "horse", winner };
      break;
    case "dice": {
      const d = Array.from({ length: 3 }, () => 1 + rand(rng, 6));
      winner = ["Drilling", "Paar", "verschieden"][new Set(d).size - 1];
      detail = d.join(" · ") + " → " + winner;
      anim = { type: "dice", values: d };
      if (winner === "Drilling") mult = 3;
      break;
    }
    case "coin":
      winner = pick(rng, choices.coin);
      detail = winner;
      anim = { type: "coin", winner };
      break;
    case "roulette": {
      const n = rand(rng, 37);
      winner = { green: "Grün", red: "Rot", black: "Schwarz" }[
        rouletteColor(n)
      ];
      detail = `${n} · ${winner}`;
      anim = { type: "roulette", winner, number: n, standard: true };
      if (!n) mult = 5;
      break;
    }
    case "seven": {
      const a = 1 + rand(rng, 6),
        b = 1 + rand(rng, 6);
      winner = a + b === 7 ? "sieben" : a + b < 7 ? "unter" : "über";
      detail = `${a} + ${b} = ${a + b}`;
      anim = { type: "dice", values: [a, b] };
      if (winner === "sieben") mult = 3;
      break;
    }
    case "parity": {
      const n = 1 + rand(rng, 6);
      winner = n % 2 ? "ungerade" : "gerade";
      detail = String(n);
      anim = { type: "dice", values: [n] };
      break;
    }
    case "color":
    case "suit": {
      const c = draw(g);
      winner =
        id === "suit" ? SUITS[Math.floor(c / 13)] : c < 26 ? "Rot" : "Schwarz";
      detail = cardLabel(c);
      anim = { type: "draw-card", card: c, game: id };
      break;
    }
    case "range": {
      const n = 1 + rand(rng, 9);
      winner = choices.range[Math.floor((n - 1) / 3)];
      detail = `Zahl ${n}`;
      anim = { type: "number", number: n };
      break;
    }
    case "bingo": {
      const values = shuffle(rng, choices.bingo).slice(0, 3);
      winner = values;
      detail = values.join(" · ");
      anim = { type: "bingo", values };
      break;
    }
    case "slots": {
      const values = Array.from({ length: 3 }, () => pick(rng, SYMBOLS));
      winner = values.filter((v) => values.filter((x) => x === v).length >= 2);
      detail = values.join(" ");
      anim = { type: "slots", values };
      mult = new Set(values).size === 1 ? 4 : 2;
      break;
    }
    case "treasure":
      winner = pick(rng, choices.treasure);
      detail = `Schatz in Kiste ${winner}`;
      anim = { type: "treasure", winner };
      break;
    case "target":
      winner = pick(rng, choices.target);
      detail = `Treffer: ${winner}`;
      anim = { type: "target", winner };
      break;
    case "match":
      winner = g.memory;
      detail = `Gesucht: ${winner}`;
      anim = { type: "match", winner };
      break;
  }
  return { winner, detail, anim, mult };
}
function groupResult(s, rng) {
  const g = s.game;
  let details;
  let scores;
  if (g.id === "highcard") {
    const highest = Math.max(...g.ids.map((id) => rank(g.secret[id])));
    scores = g.ids.map((id) => ({
      id,
      win: rank(g.secret[id]) === highest,
      detail: cardLabel(g.secret[id]),
      mult: 2,
    }));
    g.animation = { type: "cards" };
    g.detail = "Die höchste Karte gewinnt";
  } else if (g.id === "wheel") {
    const winner = pick(rng, g.ids);
    g.animation = { type: "wheel", winner };
    g.detail = get(s, winner).name + " gewinnt";
    scores = g.ids.map((id) => ({
      id,
      win: id === winner,
      detail: g.detail,
      mult: 2,
    }));
  } else if (g.id === "higher") {
    const old = g.reference,
      next = draw(g);
    const actual =
      rank(next) === rank(old)
        ? "gleich"
        : rank(next) > rank(old)
          ? "höher"
          : "tiefer";
    g.animation = { type: "higher", old, next, actual };
    g.detail = `${cardLabel(old)} → ${cardLabel(next)} (${actual})`;
    scores = g.ids.map((id) => ({
      id,
      win: g.bets[id].choice === actual,
      detail: `Tipp: ${g.bets[id].choice} · ${g.detail}`,
      mult: actual === "gleich" ? 3 : 2,
    }));
  } else if (g.id === "mines") {
    g.opened = [...new Set(g.ids.map((id) => g.bets[id].choice))];
    g.hitMine = g.opened.includes(g.mine) ? g.mine : "";
    g.animation = {
      type: "mines",
      field: g.hitMine,
      hit: !!g.hitMine,
      opened: [...g.opened],
    };
    g.detail = g.hitMine
      ? `Mine auf Feld ${g.hitMine}`
      : "Alle gewählten Felder sind sicher";
    scores = g.ids.map((id) => ({
      id,
      win: g.bets[id].choice !== g.mine,
      detail: `Feld ${g.bets[id].choice} · ${g.bets[id].choice === g.mine ? "Mine" : "sicher"}`,
      mult: 2,
    }));
  } else if (g.id === "rps") {
    const bank = pick(rng, choices.rps);
    g.animation = {
      type: "rps",
      bank,
      entries: g.ids.map((id) => ({ id, choice: g.bets[id].choice })),
    };
    g.detail = `Bank: ${bank}`;
    scores = g.ids.map((id) => {
      const choice = g.bets[id].choice;
      const diff =
        (choices.rps.indexOf(choice) - choices.rps.indexOf(bank) + 3) % 3;
      return {
        id,
        outcome: diff === 0 ? "tie" : diff === 1 ? "win" : "loss",
        detail: `${choice} gegen ${bank}`,
        mult: 2,
      };
    });
  } else {
    details = scoreChoice(g, rng);
    g.animation = details.anim;
    if (g.id === "slots") {
      const match = g.ids.find((id) =>
        [details.winner].flat().includes(g.bets[id].choice),
      );
      if (match) g.animation.choice = g.bets[match].choice;
    }
    g.detail = details.detail;
    scores = g.ids.map((id) => ({
      id,
      win: [details.winner].flat().includes(g.bets[id].choice),
      detail: `Tipp: ${g.bets[id].choice} · ${details.detail}`,
      mult: details.mult,
    }));
  }
  for (const r of scores)
    result(
      s,
      r.id,
      g.bets[r.id].stake,
      r.outcome || (r.win ? "win" : "loss"),
      r.mult,
      r.detail,
    );
  summary(s);
}
function compareBlackjack(a, b) {
  const x = blackjackValue(a),
    y = blackjackValue(b);
  if (x > 21 && y > 21) return "tie";
  if (x > 21) return "loss";
  if (y > 21) return "win";
  const natural = (hand) => hand.length === 2 && blackjackValue(hand) === 21;
  if (natural(a) !== natural(b)) return natural(a) ? "win" : "loss";
  return x === y ? "tie" : x > y ? "win" : "loss";
}
function bankEnd(s, rng) {
  const g = s.game,
    h = g.hand;
  while (blackjackValue(g.bank) < 17 && blackjackValue(h) <= 21)
    g.bank.push(draw(g));
  const outcome = compareBlackjack(h, g.bank);
  result(
    s,
    current(s),
    g.bets[current(s)].stake,
    outcome,
    2,
    `${h.map(cardLabel).join(" ")} (${blackjackValue(h)}) · Bank ${g.bank.map(cardLabel).join(" ")} (${blackjackValue(g.bank)})`,
  );
  g.lastHand = { hand: h, bank: g.bank };
  reveal(g, { type: "blackjack", hand: h, bank: g.bank });
}
function turnBet(s, id, c, rng) {
  const g = s.game,
    p = get(s, id);
  fail(
    integer(c.stake, 1, Math.min(10, p.balance)),
    "Einsatz muss zwischen 1 und 10 liegen und gedeckt sein.",
  );
  let options = optionList(s, id);
  if (g.id === "doors" || g.id === "match") options = [];
  if (options.length)
    fail(options.includes(c.choice), "Wähle einen gültigen Tipp.");
  g.bets[id] = { stake: c.stake, choice: c.choice || "" };
  if (isGroup(g)) {
    if (g.ids.every((pid) => g.bets[pid])) groupResult(s, rng);
    else g.index = g.ids.findIndex((pid) => !g.bets[pid]);
    return;
  }
  if (g.id === "blackjack") {
    if (g.cards.length < 18) g.cards = deck(rng);
    g.hand = [draw(g), draw(g)];
    g.bank = [draw(g), draw(g)];
    g.stage = "blackjack";
    if (blackjackValue(g.hand) === 21 || blackjackValue(g.bank) === 21)
      bankEnd(s, rng);
    return;
  }
  if (g.id === "doors") {
    g.stage = "door-choice";
    g.prize = pick(rng, choices.doors);
    return;
  }
  if (g.id === "match") {
    g.stage = "memorize";
    g.memory = pick(rng, SYMBOLS);
    return;
  }
  let outcome,
    mult = 2,
    detail,
    animation;
  if (g.id === "higher") {
    const old = g.reference,
      next = draw(g);
    const actual =
      rank(next) === rank(old)
        ? "gleich"
        : rank(next) > rank(old)
          ? "höher"
          : "tiefer";
    outcome = c.choice === actual ? "win" : "loss";
    mult = actual === "gleich" ? 3 : 2;
    detail = `${cardLabel(old)} → ${cardLabel(next)} (${actual})`;
    g.reference = next;
    animation = { type: "higher", old, next, actual, choice: c.choice };
  } else if (g.id === "mines") {
    g.opened.push(c.choice);
    outcome = c.choice === g.mine ? "loss" : "win";
    detail =
      outcome === "loss"
        ? `Feld ${c.choice}: Mine`
        : `Feld ${c.choice}: sicher`;
    animation = {
      type: "mines",
      field: c.choice,
      hit: outcome === "loss",
      opened: [...g.opened],
    };
    if (outcome === "loss") {
      g.hitMine = c.choice;
      g.mine = "";
    }
  } else if (g.id === "rps") {
    const bank = pick(rng, choices.rps);
    const diff =
      (choices.rps.indexOf(c.choice) - choices.rps.indexOf(bank) + 3) % 3;
    outcome = diff === 0 ? "tie" : diff === 1 ? "win" : "loss";
    detail = `${c.choice} gegen ${bank}`;
    animation = { type: "rps", choice: c.choice, bank };
  } else {
    const r = scoreChoice(g, rng);
    outcome = [r.winner].flat().includes(c.choice) ? "win" : "loss";
    mult = r.mult;
    detail = r.detail;
    animation = { ...r.anim, choice: c.choice };
  }
  result(s, id, c.stake, outcome, mult, detail);
  reveal(g, animation);
}
function settleDuel(s) {
  const j = s.joker,
    a = get(s, j.challenger),
    b = get(s, j.opponent),
    outcome = compareBlackjack(j.hands[a.id], j.hands[b.id]);
  if (outcome !== "tie") {
    const winner = outcome === "win" ? a : b,
      loser = winner === a ? b : a;
    winner.balance += j.stake;
    winner.duelLocked = (winner.duelLocked || 0) + j.stake;
    loser.balance -= j.stake;
    loser.duelLocked = Math.min(loser.duelLocked || 0, loser.balance);
    winner.wins++;
    loser.losses++;
  } else {
    a.ties++;
    b.ties++;
  }
  j.outcome = outcome;
  j.stage = "done";
}
export function transition(state, id, cmd, rng = Math.random) {
  fail(state?.version === VERSION, "Nicht unterstützte Spielversion.");
  const personal = state.game?.personal?.[id];
  if (state.phase === "play" && personal && PERSONAL_ACTIONS.has(cmd.type)) {
    fail(
      !personal.done &&
        cmd.round === state.round &&
        cmd.match === state.match &&
        (cmd.playerRevision === personal.revision ||
          (cmd.playerRevision == null && cmd.revision === state.revision)),
      "Dein Spielstand hat sich geändert. Bitte erneut versuchen.",
    );
    const local = {
      ...structuredClone(state),
      game: structuredClone(personal.game),
      history: [],
    };
    const next = transition(
      local,
      id,
      { ...cmd, revision: local.revision },
      rng,
    );
    const s = structuredClone(state);
    s.players = next.players;
    s.game.personal[id] = {
      revision: personal.revision + 1,
      done: next.phase === "summary",
      game: next.game,
    };
    s.game.results = Object.values(s.game.personal).flatMap(
      (x) => x.game.results,
    );
    s.game.bets = Object.assign(
      {},
      ...Object.values(s.game.personal).map((x) => x.game.bets),
    );
    s.revision++;
    if (Object.values(s.game.personal).every((x) => x.done)) summary(s);
    return s;
  }
  fail(
    cmd.revision === state.revision ||
      (cmd.type === "bet" &&
        cmd.round === state.round &&
        cmd.match === state.match &&
        state.phase === "play" &&
        isGroup(state.game) &&
        !state.game.bets[id]),
    "Spielstand hat sich geändert. Bitte erneut versuchen.",
  );
  const s = structuredClone(state);
  const p = get(s, id);
  const host = id === s.host;
  const g = s.game;
  if (cmd.type === "join") {
    fail(
      s.phase === "lobby" && !p && s.players.length < 10,
      "Raum ist voll oder bereits gestartet.",
    );
    s.players.push(player(id, cmd.name));
  } else {
    fail(p, "Du bist nicht in diesem Raum.");
    switch (cmd.type) {
      case "leave":
        fail(
          s.phase === "lobby",
          "Während einer Runde kann der Raum nur lokal verlassen werden.",
        );
        s.players = s.players.filter((x) => x.id !== id);
        if (host) s.host = s.players[0]?.id || "";
        if (!s.players.length) s.phase = "closed";
        break;
      case "start":
        fail(host && s.phase === "lobby", "Nur der Host kann starten.");
        if (cmd.settings) s.settings = settings(cmd.settings);
        start(s, rng);
        break;
      case "settings":
        fail(host && s.phase === "lobby", "Einstellungen sind gesperrt.");
        s.settings = settings(cmd.settings);
        break;
      case "next":
        fail(
          host && s.phase === "summary" && !s.joker,
          "Nur der Host startet die nächste Runde.",
        );
        fail(
          active(s).every((x) => x.balance > 0),
          "Alle aktiven Spieler ohne Punkte müssen zuerst entscheiden.",
        );
        nextRound(s, rng);
        break;
      case "rematch":
        fail(host && s.phase === "finished", "Nur der Host kann neu starten.");
        start(s, rng);
        break;
      case "revive":
      case "retire":
        fail(
          s.phase === "summary" && !s.joker && p.active && p.balance === 0,
          "Diese Entscheidung ist nicht verfügbar.",
        );
        if (cmd.type === "revive") p.balance = 3;
        else p.active = false;
        break;
      case "gift": {
        fail(
          ["summary", "finished"].includes(s.phase) && p.active && !s.joker,
          "Verteilen ist erst in der Auswertung möglich.",
        );
        const to = get(s, cmd.to);
        fail(
          to &&
            to.id !== id &&
            to.active &&
            integer(
              cmd.amount,
              1,
              Math.min(
                p.balance - (s.phase === "summary" ? 1 : 0),
                p.balance - (p.duelLocked || 0),
              ),
            ),
          "Ungültige Punktespende.",
        );
        p.balance -= cmd.amount;
        to.balance += cmd.amount;
        p.given += cmd.amount;
        to.received += cmd.amount;
        break;
      }
      case "plinko": {
        fail(
          s.phase === "summary" &&
            s.settings.jokers &&
            !s.joker &&
            p.active &&
            p.plinko &&
            p.balance > 0,
          "Plinko ist nicht verfügbar.",
        );
        const path = Array.from({ length: 8 }, () => rand(rng, 2));
        const bin = path.reduce((a, b) => a + b, 0),
          factors = [3, 2, 0.5, 1, 0.5, 1, 0.5, 2, 3];
        const before = p.balance;
        p.balance = Math.floor(before * factors[bin]);
        p.duelLocked = Math.min(p.duelLocked || 0, p.balance);
        p.plinko = false;
        s.joker = {
          type: "plinko",
          challenger: id,
          stage: "done",
          path,
          bin,
          factor: factors[bin],
          before,
          after: p.balance,
        };
        break;
      }
      case "duel": {
        const other = get(s, cmd.to);
        fail(
          s.phase === "summary" &&
            s.settings.jokers &&
            !s.joker &&
            p.active &&
            p.duel &&
            p.balance > 0 &&
            other?.active &&
            other.id !== id &&
            other.balance > 0,
          "Duell ist nicht verfügbar.",
        );
        fail(
          integer(cmd.amount, 1, Math.min(10, p.balance, other.balance)),
          "Ungültiger Duelleinsatz.",
        );
        s.joker = {
          type: "duel",
          challenger: id,
          opponent: other.id,
          stage: "offer",
          offer: cmd.amount,
        };
        break;
      }
      case "duel-answer": {
        const j = s.joker;
        fail(
          j?.stage === "offer" && id === j.opponent,
          "Du bist nicht herausgefordert.",
        );
        if (cmd.decline) {
          s.joker = null;
          break;
        }
        const a = get(s, j.challenger);
        fail(
          integer(cmd.amount, 1, Math.min(10, p.balance, a.balance)),
          "Ungültiger Duelleinsatz.",
        );
        const mid = (j.offer + cmd.amount) / 2;
        j.stake = j.offer >= cmd.amount ? Math.ceil(mid) : Math.floor(mid);
        p.active = true;
        a.duel = false;
        j.cards = deck(rng);
        j.hands = {
          [a.id]: [j.cards.pop(), j.cards.pop()],
          [p.id]: [j.cards.pop(), j.cards.pop()],
        };
        j.turn = a.id;
        j.stage = "play";
        break;
      }
      case "duel-hit":
      case "duel-stand": {
        const j = s.joker;
        fail(j?.stage === "play" && j.turn === id, "Du bist nicht am Zug.");
        const h = j.hands[id];
        if (cmd.type === "duel-hit" && blackjackValue(h) < 21)
          h.push(j.cards.pop());
        if (cmd.type === "duel-stand" || blackjackValue(h) >= 21) {
          if (id === j.challenger) j.turn = j.opponent;
          else settleDuel(s);
        }
        break;
      }
      case "joker-close":
        fail(
          s.joker?.stage === "done" && (host || s.joker.challenger === id),
          "Joker läuft noch.",
        );
        s.joker = null;
        break;
      case "bet":
        fail(
          s.phase === "play" &&
            g.stage === "bet" &&
            p.active &&
            !g.bets[id] &&
            (isGroup(g) ? g.ids.includes(id) : current(s) === id),
          "Du bist nicht am Zug.",
        );
        turnBet(s, id, cmd, rng);
        break;
      case "continue":
        fail(
          s.phase === "play" && g.stage === "reveal" && current(s) === id,
          "Die Auswertung ist nicht verfügbar.",
        );
        advance(s, rng);
        break;
      case "hit":
      case "stand":
        fail(
          s.phase === "play" && g.stage === "blackjack" && current(s) === id,
          "Du bist nicht am Zug.",
        );
        if (cmd.type === "hit") g.hand.push(draw(g));
        if (cmd.type === "stand" || blackjackValue(g.hand) >= 21)
          bankEnd(s, rng);
        break;
      case "scratch":
        fail(
          s.phase === "play" &&
            g.stage === "scratch" &&
            current(s) === id &&
            integer(cmd.field, 0, 2) &&
            !g.ticket.open.includes(cmd.field),
          "Dieses Feld ist nicht verfügbar.",
        );
        g.ticket.open.push(cmd.field);
        if (g.ticket.open.length === 3) {
          const win = new Set(g.ticket.values).size === 1;
          if (win) {
            p.balance += 10;
            p.wins++;
          } else p.losses++;
          g.results.push({
            id,
            stake: g.ticket.paid ? 2 : 0,
            outcome: win ? "win" : "loss",
            delta: win ? 10 : 0,
            detail: g.ticket.values.join(" "),
          });
        }
        break;
      case "buy":
        fail(
          s.phase === "play" &&
            g.stage === "scratch" &&
            current(s) === id &&
            g.ticket.open.length === 3 &&
            p.balance >= 2,
          "Zuerst das Los aufdecken.",
        );
        p.balance -= 2;
        p.duelLocked = Math.min(p.duelLocked || 0, p.balance);
        newTicket(g, rng);
        g.ticket.paid = true;
        g.results.push({
          id,
          stake: 2,
          outcome: "purchase",
          delta: -2,
          detail: "Weiteres Los",
        });
        break;
      case "pass":
        fail(
          s.phase === "play" &&
            g.stage === "scratch" &&
            current(s) === id &&
            g.ticket.open.length === 3,
          "Zuerst das Los aufdecken.",
        );
        advance(s, rng);
        break;
      case "door":
        fail(
          s.phase === "play" &&
            g.stage === "door-choice" &&
            current(s) === id &&
            choices.doors.includes(cmd.choice),
          "Wähle eine Tür.",
        );
        g.selected = cmd.choice;
        g.empty = pick(
          rng,
          choices.doors.filter((x) => x !== g.prize && x !== g.selected),
        );
        g.stage = "door-final";
        break;
      case "door-final":
        fail(
          s.phase === "play" &&
            g.stage === "door-final" &&
            current(s) === id &&
            ["stay", "switch"].includes(cmd.choice),
          "Wähle bleiben oder wechseln.",
        );
        {
          const selected =
            cmd.choice === "stay"
              ? g.selected
              : choices.doors.find((x) => x !== g.selected && x !== g.empty);
          result(
            s,
            id,
            g.bets[id].stake,
            selected === g.prize ? "win" : "loss",
            2,
            `Schatz hinter Tür ${g.prize}`,
          );
          reveal(g, {
            type: "doors",
            winner: g.prize,
            selected,
            empty: g.empty,
          });
        }
        break;
      case "memorized":
        fail(
          s.phase === "play" && g.stage === "memorize" && current(s) === id,
          "Du bist nicht am Zug.",
        );
        g.stage = "memory-choice";
        break;
      case "memory":
        fail(
          s.phase === "play" &&
            g.stage === "memory-choice" &&
            current(s) === id &&
            SYMBOLS.includes(cmd.choice),
          "Ungültiges Symbol.",
        );
        result(
          s,
          id,
          g.bets[id].stake,
          cmd.choice === g.memory ? "win" : "loss",
          2,
          `Gesucht: ${g.memory}`,
        );
        reveal(g, { type: "match", winner: g.memory, choice: cmd.choice });
        break;
      default:
        throw new Error("Unbekannte Aktion.");
    }
  }
  s.revision++;
  return s;
}
