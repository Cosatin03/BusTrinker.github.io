import { color as rouletteColor } from "./roulette-core.js";
import { mount3D } from "./olympiad-3d.js?v=arena5";
import { cardLabel, blackjackValue } from "./olympiad-core.js?v=arena5";
const $ = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const symbols = ["★", "●", "♥", "♦", "♣"];
const glyphs = { "★": "⭐", "●": "🔔", "♥": "🍒", "♦": "💎", "♣": "🍀" };
const colors = ["#f4bb53", "#54d5cd", "#ff786d", "#9d9bfa"];
export const sceneDuration = {
  horse: 7200,
  coin: 2300,
  dice: 2900,
  wheel: 4600,
  roulette: 5200,
  cards: 2400,
  plinko: 4000,
  slots: 4300,
  higher: 2200,
  "draw-card": 2100,
  blackjack: 2800,
  mines: 1600,
  rps: 2450,
  treasure: 2600,
  target: 2250,
  number: 2600,
  bingo: 3900,
  doors: 2600,
  match: 2200,
};
const names = {
  horse: "RACE TRACK",
  coin: "COIN TOSS",
  dice: "DICE TABLE",
  wheel: "PRIZE WHEEL",
  roulette: "ROULETTE",
  cards: "HIGH CARD",
  plinko: "PLINKO",
  slots: "SLOT MACHINE",
  higher: "HIGHER / LOWER",
  "draw-card": "CARD DRAW",
  blackjack: "BLACKJACK",
  mines: "MINEFIELD",
  rps: "FACE OFF",
  treasure: "TREASURE ROOM",
  target: "DART ARENA",
  number: "NUMBER DRAW",
  bingo: "BINGO BALLS",
  doors: "SECRET DOORS",
  match: "SYMBOL MATCH",
  scratch: "SCRATCH CARD",
};
const accent = {
  horse: "#91e987",
  coin: "#ffce65",
  dice: "#7cdbcd",
  wheel: "#ffb96a",
  roulette: "#f27e78",
  slots: "#ffd684",
  higher: "#80e3cf",
  "draw-card": "#ecb5dc",
  blackjack: "#80e3cf",
  cards: "#b7a8ff",
  mines: "#6fe4ca",
  rps: "#81bcff",
  treasure: "#ffcd75",
  target: "#ff987b",
  number: "#91ccff",
  bingo: "#db9aff",
  doors: "#f1c27b",
  match: "#dbabff",
  scratch: "#cbe77a",
  plinko: "#ffd67c",
};
const css = (e, values) => {
  for (const [k, v] of Object.entries(values))
    e.style.setProperty(k, String(v));
  return e;
};
const list = (cls, items) => {
  const e = $("div", cls);
  e.append(...items);
  return e;
};
const text = (cls, value) => $("span", cls, value);
function svg(tag, attrs = {}, children = []) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}
function visualCard(
  value,
  { hidden = false, animate = false, index = 0 } = {},
) {
  const card = $(
    "div",
    `os-card ${hidden ? "is-hidden" : ""} ${animate ? "is-dealing" : ""}`,
  );
  css(card, { "--i": index });
  const face = $("div", "os-card-face");
  if (!hidden && Number.isInteger(value)) {
    const desc = cardLabel(value),
      suit = desc.slice(-1),
      rank = desc.slice(0, -1);
    if (/[♥♦]/.test(suit)) card.classList.add("red");
    face.append(
      text("os-rank", rank + suit),
      text("os-suit", suit),
      text("os-rank os-rank-bottom", rank + suit),
    );
    card.setAttribute("aria-label", desc);
  } else {
    face.append(text("os-suit", "B"), text("os-back-mark", "OLYMPIADE"));
    card.setAttribute("aria-label", "Verdeckte Karte");
  }
  card.append(face);
  return card;
}
function cardSet(values, { animate = false, hideLast = false } = {}) {
  return list(
    "os-card-set",
    values.map((v, i) =>
      visualCard(v, {
        hidden: v === null || (hideLast && i > 0),
        animate,
        index: i,
      }),
    ),
  );
}
function caption(title, sub) {
  const box = $("div", "os-caption");
  box.append(
    text("os-caption-title", title),
    text("os-caption-sub", sub || ""),
  );
  return box;
}
function shell(type, playing = false, elapsed = 0, preview = false) {
  const root = $(
    "div",
    `os-scene os-${type} ${playing ? "running" : ""} ${preview ? "preview" : ""}`,
  );
  css(root, {
    "--accent": accent[type] || "#dafa7a",
    "--elapsed": `-${elapsed}ms`,
  });
  const top = $("div", "os-stage-top");
  top.append(
    text("os-stage-name", names[type] || "ARENA"),
    text(
      "os-status",
      playing ? "●  IN BEWEGUNG" : preview ? "●  BEREIT" : "●  ERGEBNIS",
    ),
  );
  const body = $("div", "os-stage-body");
  root.append(top, body);
  if (playing) {
    const progress = $("div", "os-progress");
    css(progress, { "--duration": `${sceneDuration[type] || 2400}ms` });
    root.append(progress);
  }
  return { root, body };
}
function slotMachine(values, playing, elapsed, preview, choice) {
  const machine = $(
    "div",
    `os-machine ${!playing && !preview && choice && values.filter((v) => v === choice).length >= 2 ? "winning-line" : ""}`,
  );
  const top = $("div", "os-machine-top");
  top.append(
    text("os-bulbs", "◆  ◆  ◆"),
    text("os-machine-title", "★  SYMBOL SLOT  ★"),
  );
  const reels = $("div", "os-reels");
  values.forEach((value, i) => {
    const reel = $("div", "os-reel"),
      track = $("div", "os-reel-track");
    const stop = 19 + i * 7;
    const finalIndex = stop + 1;
    const strip = Array.from(
      { length: finalIndex + 3 },
      (_, n) => symbols[(n * 3 + i * 2 + Math.floor(n / 5)) % symbols.length],
    );
    strip[finalIndex] = value;
    strip[finalIndex - 1] = symbols[(symbols.indexOf(value) + 4) % 5];
    strip[finalIndex + 1] = symbols[(symbols.indexOf(value) + 1) % 5];
    for (const sym of strip) {
      const cell = $("div", "os-reel-cell", glyphs[sym] || sym);
      cell.dataset.symbol = sym;
      track.append(cell);
    }
    css(track, {
      "--stop": stop,
      "--spin": `${2600 + i * 680}ms`,
      "--elapsed": `-${elapsed}ms`,
    });
    if (playing) track.classList.add("spinning");
    reel.dataset.result = value;
    reel.append(track);
    reels.append(reel);
  });
  const window = $("div", "os-slot-window");
  window.append(
    reels,
    $("div", "os-payline"),
    text("os-payline-arrow", "▶"),
    text("os-payline-arrow right", "◀"),
  );
  const bottom = $("div", "os-machine-bottom");
  bottom.append(
    text("os-machine-chip", "3 WALZEN"),
    text(
      "os-machine-status",
      playing ? "DREHT …" : preview ? "BEREIT" : "STOPP",
    ),
    text("os-machine-chip", "5 SYMBOLE"),
  );
  const handle = $(preview ? "button" : "div", "os-lever");
  if (preview) {
    handle.type = "button";
    handle.disabled = true;
    handle.setAttribute("aria-label", "Walzen starten");
    handle.title = "Walzen starten";
  }
  handle.append($("div", "os-lever-stick"), $("div", "os-lever-knob"));
  machine.append(top, window, bottom, handle);
  return machine;
}
const pipPositions = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};
const angles = {
  1: [0, 0],
  2: [0, -90],
  3: [-90, 0],
  4: [90, 0],
  5: [0, 90],
  6: [0, 180],
};
function dice(values, playing, elapsed) {
  const row = $("div", "os-dice-table");
  values.forEach((value, i) => {
    const wrap = $("div", "os-dice-perspective"),
      cube = $("div", "os-die-cube ol-die");
    for (let n = 1; n <= 6; n++) {
      const face = $("div", `os-die-face os-face-${n}`);
      for (let k = 1; k <= 9; k++)
        face.append(
          $("i", pipPositions[n].includes(k) ? "pip visible" : "pip"),
        );
      cube.append(face);
    }
    const [rx, ry] = angles[value];
    css(cube, {
      "--rx": `${rx}deg`,
      "--ry": `${ry}deg`,
      "--delay": `${i * 470 - elapsed}ms`,
      "--roll-time": `${1500 + i * 120}ms`,
    });
    cube.dataset.value = value;
    wrap.append(cube, $("div", "os-dice-shadow"));
    row.append(wrap);
  });
  return row;
}
function coin(winner, playing) {
  const stage = $("div", "os-coin-stage");
  const coin = $(
    "div",
    `os-coin ol-coin-disc ${winner === "Zahl" ? "tails" : ""}`,
  );
  const face1 = $("div", "os-coin-face heads"),
    face2 = $("div", "os-coin-face tails");
  face1.append(
    text("os-coin-ring", "OLYMPIADE"),
    text("os-coin-emblem", "♛"),
    text("os-coin-name", "KOPF"),
  );
  face2.append(
    text("os-coin-ring", "OLYMPIADE"),
    text("os-coin-emblem", "1"),
    text("os-coin-name", "ZAHL"),
  );
  coin.append(face1, face2);
  stage.append($("div", "os-coin-shadow"), coin);
  return stage;
}
function horseArt(color) {
  const art = svg("svg", {
    viewBox: "0 0 100 64",
    "aria-hidden": "true",
    class: "os-horse-art",
  });
  const path = (d, fill, cls) =>
    svg("path", { d, fill, ...(cls ? { class: cls } : {}) });
  art.append(
    path("M14 29C4 24 4 11 1 14c1 15 5 23 16 23z", "#34251e"),
    path(
      "M20 30C32 18 49 22 65 28L78 16 86 19 91 29 85 36 75 34 68 44 54 45 35 42 20 37Z",
      "#b77a45",
    ),
    path("M76 18L78 8 83 17 88 11 88 21Z", "#704c34"),
    path("M67 28L73 17 79 16 75 27Z", "#533a2b"),
    path("M28 38L24 49 11 57 15 60 31 53 40 41Z", "#85532f", "leg leg-back"),
    path("M37 40L45 50 36 61 42 62 53 50 48 41Z", "#a96b3b", "leg leg-front"),
    path("M61 41L67 49 82 58 86 54 75 45 72 35Z", "#8a5832", "leg leg-back"),
    path("M69 38L77 46 73 61 78 61 86 45 78 37Z", "#c3884c", "leg leg-front"),
    path("M40 24L58 24 61 39 43 39Z", color),
    path("M43 15l8-7 10 5-6 14-15-4z", color),
    svg("circle", { cx: 53, cy: 6, r: 5, fill: "#f4d0a2" }),
    path("M47 5Q52-2 60 4L60 7 47 7Z", color),
    svg("circle", { cx: 84, cy: 24, r: 1.6, fill: "#161b20" }),
  );
  return art;
}
function horseRace(winner, playing, preview) {
  const track = $("div", "os-race-track");
  track.append($("div", "os-race-sky"), text("os-race-finish", "FINISH"));
  for (let i = 1; i <= 4; i++) {
    const lane = $("div", "os-race-lane");
    const number = text("os-lane-id", String(i));
    css(number, { "--horse-color": colors[i - 1] });
    const runner = $(
      "div",
      `os-horse-runner ol-horse-runner ${String(i) === winner ? "winner" : ""}`,
    );
    runner.append(horseArt(colors[i - 1]));
    const position = preview ? 10 : String(i) === winner ? 100 : 72 + i * 5;
    css(runner, {
      "--end": `${position}%`,
      "--lead": `${36 + ((i * 17) % 26)}%`,
      "--mid": `${56 + ((i * 19) % 25)}%`,
      "--horse-color": colors[i - 1],
    });
    lane.append(number, runner);
    track.append(lane);
  }
  return track;
}
function wheel(ids, labels, winner, preview) {
  const wrap = $("div", "os-wheel-wrap");
  const disc = $("div", "os-wheel-disc");
  const palette = [
    "#dba454",
    "#3f8b83",
    "#b66269",
    "#8078b7",
    "#6590b5",
    "#a77146",
  ];
  const n = ids.length || 2,
    idx = Math.max(0, ids.indexOf(winner));
  disc.style.background = `conic-gradient(${ids.map((id, i) => `${palette[i % palette.length]} ${(i * 360) / n}deg ${((i + 1) * 360) / n}deg`).join(",")})`;
  css(disc, {
    "--angle": `${preview ? 0 : 1800 - ((idx + 0.5) * 360) / n}deg`,
  });
  ids.forEach((id, i) => {
    const label = text("os-wheel-label", labels[i]);
    css(label, { "--angle": `${((i + 0.5) * 360) / n}deg` });
    disc.append(label);
  });
  disc.append($("div", "os-wheel-hub"), $("div", "os-wheel-rim"));
  wrap.append(disc, $("div", "os-wheel-pointer"));
  return wrap;
}
const rouletteNumbers = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
function roulette(number, preview, standard = true) {
  const box = $("div", "os-roulette-wheel"),
    disc = $("div", "os-roulette-track");
  const step = 360 / 37,
    idx = Math.max(0, rouletteNumbers.indexOf(number));
  disc.style.background = `conic-gradient(${rouletteNumbers.map((n, i) => `${n === 0 ? "#318a72" : (standard ? rouletteColor(n) === "red" : n % 2) ? "#aa394d" : "#18242e"} ${i * step}deg ${(i + 1) * step}deg`).join(",")})`;
  css(disc, { "--angle": `${preview ? 0 : 1440 - (idx + 0.5) * step}deg` });
  rouletteNumbers.forEach((n, i) => {
    const val = text("os-pocket", String(n));
    css(val, { "--angle": `${(i + 0.5) * step}deg` });
    disc.append(val);
  });
  disc.append($("div", "os-roulette-inner"), text("os-roulette-hub", "✦"));
  const orbit = $("div", "os-ball-orbit");
  orbit.append($("i", "os-roulette-ball"));
  box.append(disc, orbit, $("div", "os-roulette-pointer"));
  return box;
}
function higher(a, b, show = true) {
  const stage = $("div", "os-higher-board");
  stage.append(
    list("os-card-stack", [text("os-mini-label", "AKTUELL"), visualCard(a)]),
    text("os-arrow", "→"),
    list("os-card-stack", [
      text("os-mini-label", "NÄCHSTE"),
      visualCard(b, { hidden: !show, animate: show }),
    ]),
  );
  return stage;
}
function cardDraw(card, preview) {
  return list("os-draw", [
    list("os-deck", [
      visualCard(null, { hidden: true }),
      visualCard(null, { hidden: true }),
    ]),
    text("os-arrow", "→"),
    visualCard(card, { hidden: preview, animate: !preview }),
  ]);
}
export function blackjackTable(
  hand,
  bank,
  { reveal = false, animate = true, playerName = "DU", bankName = "BANK" } = {},
) {
  const scene = shell("blackjack", false, 0, false);
  scene.root.classList.add("os-blackjack-table");
  const table = $("div", "os-bj-felt");
  table.append(
    list("os-bj-side", [
      caption(bankName, reveal ? String(blackjackValue(bank)) : "?"),
      cardSet(bank, { animate, hideLast: !reveal }),
    ]),
    text("os-bj-mark", "BLACKJACK  /  21"),
    list("os-bj-side", [
      caption(playerName, String(blackjackValue(hand))),
      cardSet(hand, { animate }),
    ]),
  );
  scene.body.append(table);
  return scene.root;
}
function mines(game, anim) {
  const grid = $("div", "os-mine-grid");
  const count = Math.max(12, game.ids?.length + 2 || 12);
  for (let i = 1; i <= count; i++) {
    const id = String(i),
      opened = game.opened?.includes(id) || anim?.opened?.includes(id),
      hit = game.hitMine === id || (anim?.field === id && anim.hit);
    const tile = $(
      !anim && !opened ? "button" : "div",
      `os-mine ${opened ? "open" : ""} ${hit ? "hit" : ""} ${anim?.opened?.includes(id) ? "just-opened" : ""}`,
    );
    if (!anim && !opened) {
      tile.type = "button";
      tile.dataset.option = id;
      tile.disabled = true;
      tile.setAttribute("aria-label", `Feld ${i}`);
    }
    tile.append(
      text("os-mine-content", opened ? (hit ? "✹" : "◆") : String(i)),
    );
    grid.append(tile);
  }
  return grid;
}
function rps(anim, preview, players = []) {
  const icons = { Schere: "✌", Stein: "✊", Papier: "✋" };
  const board = $("div", "os-rps-board");
  board.append(text("os-rps-countdown", preview ? "BEREIT" : "AUFDECKEN"));
  for (const [side, result] of [
    ...(anim?.entries
      ? anim.entries.map((x) => [
          players.find((p) => p.id === x.id)?.name || "Spieler",
          x.choice,
        ])
      : [["DU", anim?.choice]]),
    ["BANK", anim?.bank],
  ]) {
    const child = $("div", "os-rps-side");
    child.append(
      text("os-mini-label", side),
      text("os-rps-fist", "✊"),
      text("os-rps-result", preview ? "?" : icons[result] || "?"),
      text("os-rps-name", preview ? "BEREIT" : result || ""),
    );
    board.append(child);
  }
  return board;
}
function chests(anim, preview) {
  const board = $("div", "os-chests");
  for (let i = 1; i <= 3; i++) {
    const id = String(i),
      winner = anim?.winner === id;
    const chest = $(
      preview ? "button" : "div",
      `os-chest ${!preview ? "opening" : ""} ${winner ? "has-prize" : ""}`,
    );
    if (preview) {
      chest.type = "button";
      chest.dataset.option = id;
      chest.disabled = true;
      chest.setAttribute("aria-label", `Kiste ${i}`);
    }
    css(chest, { "--i": i - 1 });
    chest.append(
      text("os-chest-number", `0${i}`),
      $("div", "os-chest-glow"),
      text("os-chest-treasure", winner ? "✦" : "×"),
      $("div", "os-chest-bottom"),
      $("div", "os-chest-lid"),
      text("os-chest-lock", "◆"),
    );
    board.append(chest);
  }
  return board;
}
function target(anim, preview) {
  const stage = $("div", "os-target-stage"),
    target = $("div", "os-target-board");
  for (let i = 0; i < 5; i++) target.append($("i", `os-ring ring-${i}`));
  const mark = text("os-target-mark", "+");
  target.append(mark);
  stage.append(target);
  if (!preview) {
    const coord =
      anim.winner === "Innenring"
        ? [50, 50]
        : anim.winner === "Mitte"
          ? [65, 35]
          : [84, 70];
    const dart = $("div", "os-dart");
    dart.append(
      $("i", "os-dart-tip"),
      $("i", "os-dart-stick"),
      $("i", "os-dart-flight"),
    );
    css(dart, { "--x": `${coord[0]}%`, "--y": `${coord[1]}%` });
    stage.append(dart);
  }
  return stage;
}
function numberRoll(number, preview) {
  const body = $("div", "os-number-machine");
  const window = $("div", "os-number-window");
  const tape = $("div", "os-number-tape");
  const stop = 22;
  const arr = Array.from({ length: stop + 3 }, (_, i) => (i % 9) + 1);
  arr[stop] = number || 5;
  arr.forEach((n) => tape.append(text("os-number-cell", String(n))));
  css(tape, { "--stop": stop });
  window.append(tape);
  body.append(
    text("os-number-title", "LUCKY NUMBER"),
    window,
    list(
      "os-number-rail",
      ["1–3", "4–6", "7–9"].map((label, i) =>
        text(
          `os-number-zone ${!preview && Math.floor((number - 1) / 3) === i ? "winner" : ""}`,
          label,
        ),
      ),
    ),
  );
  return body;
}
function bingo(values, preview) {
  const body = $("div", "os-bingo-body"),
    drum = $("div", "os-bingo-drum");
  for (let i = 0; i < 9; i++) {
    const ball = text("os-bingo-ball", String(i + 1));
    css(ball, {
      "--i": i,
      "--x": `${15 + (i % 3) * 31}%`,
      "--y": `${16 + Math.floor(i / 3) * 27}%`,
      "--ball-color": colors[i % 4],
    });
    drum.append(ball);
  }
  const drawn = $("div", "os-bingo-drawn");
  for (let i = 0; i < 3; i++) {
    const ball = text("os-drawn-ball", preview ? "?" : values[i]);
    css(ball, { "--i": i, "--ball-color": colors[i] });
    drawn.append(ball);
  }
  const board = $("div", "os-bingo-grid");
  for (let i = 1; i <= 9; i++) {
    const cell = $(
      preview ? "button" : "span",
      `os-bingo-cell ${!preview && values.includes(String(i)) ? "marked" : ""}`,
      String(i),
    );
    if (preview) {
      cell.type = "button";
      cell.dataset.option = String(i);
      cell.disabled = true;
      cell.setAttribute("aria-label", `Zahl ${i}`);
    }
    board.append(cell);
  }
  body.append(drum, drawn, board);
  return body;
}
function doors(
  { winner, selected, empty } = {},
  preview = false,
  onChoice = null,
) {
  const board = $("div", "os-door-row");
  for (let i = 1; i <= 3; i++) {
    const id = String(i),
      isOpen = preview
        ? id === empty
        : id === winner || id === selected || id === empty;
    const door = $(
      onChoice ? "button" : "div",
      `os-door-frame ${isOpen ? "open-door" : ""} ${!preview && id === winner ? "has-prize" : ""} ${id === selected ? "chosen-door" : ""}`,
    );
    if (onChoice) {
      door.type = "button";
      door.setAttribute("aria-label", `Tür ${i}`);
      door.onclick = () => onChoice(id);
    }
    css(door, { "--i": i - 1 });
    door.append(text("os-door-back", !preview && id === winner ? "✦" : "×"));
    const panel = $("div", "os-door-panel");
    panel.append(text("os-door-number", `0${i}`), $("i", "os-door-knob"));
    door.append(panel);
    board.append(door);
  }
  return board;
}
export function doorBoard(game, onChoice = null) {
  const { root, body } = shell("doors", false, 0, true);
  body.append(
    doors({ selected: game.selected, empty: game.empty }, true, onChoice),
  );
  return root;
}
function match(anim, preview) {
  const card = (sym, label) => {
    const e = $("div", "os-symbol-card");
    e.append(
      text("os-symbol", sym ? glyphs[sym] || sym : "?"),
      text("os-mini-label", label),
    );
    return e;
  };
  return list("os-match-board", [
    card(anim?.choice, "DEIN TIPP"),
    text("os-arrow", "↔"),
    card(anim?.winner, "GESUCHT"),
  ]);
}
export function memoryCard(symbol, hidden = false) {
  const { root, body } = shell("match", false, 0, true);
  const card = $("div", "os-memory-card");
  card.append(
    text("os-symbol", hidden ? "?" : glyphs[symbol] || symbol),
    text("os-mini-label", hidden ? "VERDECKT" : "MERKEN"),
  );
  body.append(card);
  return root;
}
function highcards(game, players, preview) {
  const row = $("div", "os-highcards");
  for (const [i, id] of game.ids.entries()) {
    const player = players.find((p) => p.id === id),
      won = game.results?.find((r) => r.id === id)?.outcome === "win";
    const tile = $("div", `os-highcard ${won && !preview ? "winning" : ""}`);
    css(tile, { "--i": i });
    tile.append(
      visualCard(game.secret?.[id], {
        hidden: preview,
        animate: !preview,
        index: i,
      }),
      text("os-highcard-name", player?.name || ""),
    );
    row.append(tile);
  }
  return row;
}
function plinko(anim, playing, elapsed) {
  const root = $("div", "os-plinko-board");
  const field = $("div", "os-plinko-field");
  for (let r = 0; r < 8; r++) {
    const pins = $("div", "os-pin-row");
    for (let k = 0; k <= r; k++) pins.append($("i", "os-pin"));
    field.append(pins);
  }
  const ball = $("i", "os-plinko-ball ol-ball");
  const keyframes = [{ left: "50%", top: "0%" }];
  let x = 0;
  anim.path.forEach((right, i) => {
    x += right ? 1 : -1;
    keyframes.push({ left: `${50 + x * 5.1}%`, top: `${(i + 1) * 11.2}%` });
  });
  field.append(ball);
  const bins = list(
    "os-plinko-bins",
    [3, 2, 0.5, 1, 0.5, 1, 0.5, 2, 3].map((v, i) =>
      text(
        `os-plinko-bin ${!playing && i === anim.bin ? "winner" : ""}`,
        `×${v}`,
      ),
    ),
  );
  root.append(field, bins);
  if (playing && ball.animate)
    requestAnimationFrame(() => {
      if (ball.isConnected) {
        const animation = ball.animate(keyframes, {
          duration: sceneDuration.plinko - 450,
          fill: "forwards",
          easing: "linear",
        });
        animation.olAbsolute = true;
        animation.pause();
        animation.currentTime = Math.min(elapsed, sceneDuration.plinko - 450);
      }
    });
  else {
    ball.style.left = keyframes.at(-1).left;
    ball.style.top = keyframes.at(-1).top;
  }
  return root;
}
function getScene(
  type,
  { anim, game, players, playing = false, elapsed = 0, preview = false },
) {
  switch (type) {
    case "slots":
      return slotMachine(
        anim?.values || ["★", "♦", "♣"],
        playing,
        elapsed,
        preview,
        anim?.choice,
      );
    case "horse":
      return horseRace(anim?.winner, playing, preview);
    case "dice":
      return dice(
        anim?.values ||
          Array.from(
            { length: game.id === "parity" ? 1 : game.id === "seven" ? 2 : 3 },
            (_, i) => i + 3,
          ),
        playing,
        elapsed,
      );
    case "coin":
      return coin(anim?.winner || "Kopf", playing);
    case "wheel":
      return wheel(
        game.ids,
        game.ids.map((id) => players.find((p) => p.id === id)?.name || "?"),
        anim?.winner,
        preview,
      );
    case "roulette":
      return roulette(
        anim?.number ?? (Number.parseInt(game.detail, 10) || 0),
        preview,
        anim ? !!anim.standard : true,
      );
    case "cards":
      return highcards(game, players, preview);
    case "higher":
      return higher(anim?.old ?? game.reference, anim?.next, !preview);
    case "blackjack":
      return blackjackTable(anim?.hand || [], anim?.bank || [], {
        reveal: !preview,
        animate: !preview,
      });
    case "draw-card":
      return cardDraw(anim?.card, preview);
    case "mines":
      return mines(game, anim);
    case "rps":
      return rps(anim, preview, players);
    case "treasure":
      return chests(anim, preview);
    case "target":
      return target(anim, preview);
    case "number":
      return numberRoll(anim?.number, preview);
    case "bingo":
      return bingo(anim?.values || [], preview);
    case "doors":
      return doors(anim, preview);
    case "match":
      return match(anim, preview);
    case "plinko":
      return plinko(anim, playing, elapsed);
    default:
      return text("os-muted", "BEREIT");
  }
}
const previewType = {
  highcard: "cards",
  color: "draw-card",
  suit: "draw-card",
  range: "number",
  seven: "dice",
  parity: "dice",
};
export function scenePreview(game, players) {
  const type = previewType[game.id] || game.id;
  if (type === "scratch") return null;
  const { root, body } = shell(type, false, 0, true);
  if (type === "blackjack") {
    body.append(
      list("os-card-preview", [
        visualCard(null, { hidden: true }),
        text("os-bj-mark", "21"),
        visualCard(null, { hidden: true }),
      ]),
    );
  } else body.append(getScene(type, { game, players, preview: true }));
  return root;
}
export function resultScene(anim, game, players, playing, elapsed, clock) {
  const { root, body } = shell(anim.type, playing, elapsed, false);
  if (!playing) root.classList.add("resolved");
  body.append(
    getScene(anim.type, {
      anim,
      game,
      players,
      playing,
      elapsed,
      preview: false,
    }),
  );
  root.dataset.ready = "true";
  mount3D(root, anim, playing, elapsed, sceneDuration[anim.type] || 1, clock);
  return root;
}
export function scratchTicket(ticket, onReveal) {
  const { root, body } = shell("scratch", false, 0, true);
  const sheet = $("div", "os-scratch-ticket");
  sheet.append(
    caption(ticket.paid ? "BONUSLOS" : "GRATISLOS", "DREI GLEICHE GEWINNEN"),
  );
  const fields = $("div", "os-scratch-fields");
  const complete = ticket.open.length === 3;
  let peeling = false;
  const peel = (tile, i) => {
    if (peeling) return;
    peeling = true;
    tile.classList.add("peeling");
    fields.classList.add("revealing");
    for (const field of fields.querySelectorAll("button"))
      field.disabled = true;
    const delay = document.body.dataset.olMotion === "full" ? 380 : 0;
    setTimeout(() => {
      if (tile.isConnected) onReveal(i);
    }, delay);
  };
  ticket.values.forEach((value, i) => {
    const open = ticket.open.includes(i),
      tile = $("button", `os-scratch-field ${open ? "scratched" : ""}`);
    tile.type = "button";
    tile.disabled = open;
    tile.setAttribute(
      "aria-label",
      open ? `Feld ${i + 1}: ${value}` : `Feld ${i + 1} aufreiben`,
    );
    tile.append(text("os-scratch-symbol", glyphs[value] || value));
    if (!open) {
      const foil = $("canvas", "os-scratch-foil");
      foil.width = 180;
      foil.height = 130;
      tile.append(foil);
      const ctx = foil.getContext("2d");
      if (ctx) {
        const gradient = ctx.createLinearGradient(0, 0, 180, 130);
        gradient.addColorStop(0, "#9ca8a7");
        gradient.addColorStop(0.5, "#e1e9e2");
        gradient.addColorStop(1, "#778785");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 180, 130);
        ctx.strokeStyle = "#ffffff44";
        for (let x = -130; x < 200; x += 14) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 130, 130);
          ctx.stroke();
        }
        ctx.fillStyle = "#34474a";
        ctx.font = "bold 14px system-ui";
        ctx.textAlign = "center";
        ctx.fillText("AUFREIBEN", 90, 69);
        let down = false,
          done = false,
          moved = 0,
          last = null;
        const point = (e) => {
          const r = foil.getBoundingClientRect();
          return [
            ((e.clientX - r.left) * 180) / r.width,
            ((e.clientY - r.top) * 130) / r.height,
          ];
        };
        function erase(e) {
          const [x, y] = point(e);
          ctx.globalCompositeOperation = "destination-out";
          ctx.lineWidth = 30;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(...(last || [x, y]));
          ctx.lineTo(x, y);
          ctx.stroke();
          if (last) moved += Math.hypot(x - last[0], y - last[1]);
          last = [x, y];
          if (moved > 200 && !done) {
            done = true;
            peel(tile, i);
          }
        }
        tile.onpointerdown = (e) => {
          if (done) return;
          down = true;
          last = point(e);
          tile.setPointerCapture?.(e.pointerId);
          erase(e);
        };
        tile.onpointermove = (e) => {
          if (down && !done) erase(e);
        };
        tile.onpointerup = tile.onpointercancel = () => {
          down = false;
          last = null;
        };
        tile.onclick = (e) => {
          if (!done && (e.detail === 0 || moved < 8)) {
            done = true;
            peel(tile, i);
          }
        };
      } else tile.onclick = () => peel(tile, i);
    } else tile.append(text("os-scratch-open", "✓"));
    fields.append(tile);
  });
  sheet.append(fields, caption("10 PUNKTE", "3 × IDENTISCH"));
  if (complete)
    sheet.classList.add(
      new Set(ticket.values).size === 1 ? "ticket-win" : "ticket-done",
    );
  body.append(sheet);
  return root;
}
