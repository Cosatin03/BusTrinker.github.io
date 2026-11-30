import test from "node:test";
import assert from "node:assert/strict";
import {
  GAMES,
  GROUP,
  createLocal,
  createLobby,
  transition,
  seeded,
  blackjackValue,
  optionList,
} from "../olympiad-core.js";
import { OlympiadStore } from "../olympiad-store.js";
import { MemoryFirestore } from "./memory-firestore.js";
const go = (s, id, type, extra = {}, rng = seeded(42)) =>
  transition(
    s,
    id,
    { type, revision: s.revision, round: s.round, match: s.match, ...extra },
    rng,
  );
function run(s) {
  let count = 0;
  while (s.phase === "play") {
    assert.ok(count++ < 200, "round must terminate");
    const g = s.game,
      id = g.ids[g.index];
    switch (g.stage) {
      case "scratch":
        s =
          g.ticket.open.length === 3
            ? go(s, id, "pass")
            : go(s, id, "scratch", {
                field: [0, 1, 2].find((i) => !g.ticket.open.includes(i)),
              });
        break;
      case "bet":
        s = go(s, id, "bet", { stake: 1, choice: optionList(s, id)[0] || "" });
        break;
      case "reveal":
        s = go(s, id, "continue");
        break;
      case "blackjack":
        s = go(s, id, "stand");
        break;
      case "door-choice":
        s = go(s, id, "door", { choice: "1" });
        break;
      case "door-final":
        s = go(s, id, "door-final", { choice: "switch" });
        break;
      case "memorize":
        s = go(s, id, "memorized");
        break;
      case "memory-choice":
        s = go(s, id, "memory", { choice: g.memory });
        break;
      default:
        assert.fail(g.stage);
    }
  }
  return s;
}
for (const game of GAMES)
  test(`${game.title}: alle 10 Spieler erreichen die Auswertung`, () => {
    let s = createLocal(
      Array.from({ length: 10 }, (_, i) => "P" + i),
      { rounds: 1, capital: 2, enabled: [game.id] },
      seeded(11),
    );
    s = run(s);
    assert.equal(s.phase, "summary");
    assert.equal(s.game.results.length, 10);
    assert.ok(s.players.every((p) => p.balance >= 0));
    s = go(s, s.host, "next");
    assert.equal(s.phase, "finished");
    assert.equal(s.final.length, 10);
  });
test("Blackjack: Ass flexibel und 21", () => {
  assert.equal(blackjackValue([12, 8]), 21);
  assert.equal(blackjackValue([12, 25, 7]), 21);
  assert.equal(blackjackValue([12, 8, 9]), 21);
});
test("Gruppenrunde: gleichzeitige Einsätze, keine Doppelbuchung, Gewinn wird gutgeschrieben", () => {
  let s = createLocal(
    ["A", "B"],
    { capital: 3, rounds: 1, enabled: ["coin"] },
    seeded(7),
  );
  const a = s.players[0].id,
    b = s.players[1].id;
  const initial = s.revision;
  s = go(s, a, "bet", { stake: 3, choice: "Kopf" }, () => 0);
  assert.throws(() =>
    transition(s, a, {
      type: "bet",
      round: 1,
      match: 1,
      revision: initial,
      stake: 3,
      choice: "Kopf",
    }),
  );
  s = transition(
    s,
    b,
    {
      type: "bet",
      revision: initial,
      round: 1,
      match: 1,
      stake: 3,
      choice: "Zahl",
    },
    () => 0,
  );
  assert.equal(s.players[0].balance, 9);
  assert.equal(s.players[1].balance, 0);
  assert.throws(() => go(s, s.host, "next"));
  s = go(s, b, "revive");
  assert.equal(s.players[1].balance, 3);
  assert.equal(s.phase, "summary");
  assert.throws(() => go(s, a, "bet", { stake: 1, choice: "Kopf" }));
});
test("Joker: Plinko einmalig, echtes Blackjack-Duell, Einsatztransfer ohne zusätzliche Punkte", () => {
  let s = run(
    createLocal(["A", "B"], { capital: 10, enabled: ["match"] }, seeded(1)),
  );
  const a = s.players[0].id,
    b = s.players[1].id;
  s = go(s, a, "plinko", {}, () => 0);
  assert.equal(s.joker.factor, 3);
  assert.equal(s.players[0].plinko, false);
  s = go(s, a, "joker-close");
  assert.throws(() => go(s, a, "plinko"));
  s = go(s, a, "duel", { to: b, amount: 4 });
  s = go(s, b, "duel-answer", { amount: 5 });
  assert.equal(s.joker.stake, 4);
  const before = s.players.reduce((sum, p) => sum + p.balance, 0);
  s = go(s, a, "duel-stand");
  s = go(s, b, "duel-stand");
  assert.equal(s.joker.stage, "done");
  assert.equal(
    s.players.reduce((sum, p) => sum + p.balance, 0),
    before,
  );
});
test("Rubbellose: gratis, 2 Punkte Kauf, dreifaches Symbol zählt 10", () => {
  let s = createLocal(
    ["A", "B"],
    { capital: 2, enabled: ["scratch"] },
    () => 0,
  );
  const id = s.game.ids[0];
  for (let i = 0; i < 3; i++) s = go(s, id, "scratch", { field: i });
  assert.equal(s.players[0].balance, 12);
  s = go(s, id, "buy", {}, () => 0);
  assert.equal(s.players[0].balance, 10);
  for (let i = 0; i < 3; i++) s = go(s, id, "scratch", { field: i });
  assert.equal(s.players[0].balance, 20);
  assert.throws(() => go(s, id, "scratch", { field: 0 }));
});
test("Lobbys: Transaktionen, konkurrierender Beitritt und Einsatz", async () => {
  const db = new MemoryFirestore(),
    store = new OlympiadStore(db);
  let s = await store.create("ABC123", "a", "A", {
    enabled: ["coin"],
    rounds: 1,
  });
  await Promise.all(
    ["b", "c"].map((id) =>
      store.command("ABC123", id, { type: "join", name: id }),
    ),
  );
  s = await store.resume("ABC123", "a");
  assert.equal(s.players.length, 3);
  s = await store.command("ABC123", "a", {
    type: "start",
    revision: s.revision,
  });
  const cmd = {
    type: "bet",
    revision: s.revision,
    round: 1,
    match: 1,
    stake: 1,
    choice: "Kopf",
  };
  await Promise.all(
    ["a", "b", "c"].map((id) => store.command("ABC123", id, cmd)),
  );
  s = await store.resume("ABC123", "b");
  assert.equal(s.phase, "summary");
  assert.equal(s.game.results.length, 3);
  await assert.rejects(() => store.command("ABC123", "b", cmd));
});

test("Ausscheiden und eingefrorene Endrangliste", () => {
  let s = createLocal(
    ["A", "B"],
    { capital: 2, rounds: 5, enabled: ["coin"] },
    seeded(11),
  );
  const [a, b] = s.players.map((p) => p.id);
  s = go(s, a, "bet", { stake: 2, choice: "Kopf" }, () => 0);
  s = go(s, b, "bet", { stake: 2, choice: "Zahl" }, () => 0);
  s = go(s, b, "retire");
  s = go(s, a, "next");
  assert.equal(s.phase, "finished");
  assert.equal(s.final[0].id, a);
  assert.equal(s.final[1].active, false);
  assert.equal(s.final[0].wins, 1);
});

test("Punktespende kann weder Neustarts farmen noch Duellgewinn erneut verteilen", () => {
  let s = run(
    createLocal(["A", "B"], { capital: 5, enabled: ["match"] }, seeded(9)),
  );
  const [a, b] = s.players.map((p) => p.id);
  const before = s.players[0].balance;
  assert.throws(() => go(s, a, "gift", { to: b, amount: before }));
  s = go(s, a, "gift", { to: b, amount: before - 1 });
  assert.equal(s.players[0].balance, 1);
  assert.throws(() => go(s, a, "revive"));
  s = go(s, a, "duel", { to: b, amount: 1 });
  s = go(s, b, "duel-answer", { amount: 1 });
  s.joker.hands[a] = [12, 8];
  s.joker.hands[b] = [0, 1];
  s = go(s, a, "duel-stand");
  s = go(s, b, "duel-stand");
  s = go(s, a, "joker-close");
  assert.equal(s.players[0].duelLocked, 1);
  assert.throws(() => go(s, a, "gift", { to: b, amount: 2 }));
});

test("Gemeinsame Slotrunde: wartet auf alle, bucht einmal und verwendet eine Gewinnlinie", () => {
  let s = createLocal(
    ["A", "B"],
    { capital: 5, enabled: ["slots"], rounds: 1 },
    seeded(17),
  );
  const [a, b] = s.game.ids;
  s = go(s, a, "bet", { stake: 2, choice: "★" }, () => 0);
  assert.equal(s.phase, "play");
  assert.equal(s.players[0].balance, 5);
  assert.throws(() => go(s, a, "bet", { stake: 2, choice: "★" }));
  s = go(s, b, "bet", { stake: 1, choice: "♦" }, () => 0);
  assert.equal(s.phase, "summary");
  assert.deepEqual(s.game.animation.values, ["★", "★", "★"]);
  assert.equal(s.players[0].balance, 13);
  assert.equal(s.players[1].balance, 4);
  assert.equal(s.game.results.length, 2);
});
for (const name of ["blackjack", "scratch", "doors", "match"])
  test(`Online ${name}: unabhängige Spieleraktionen und Auswertung`, () => {
    let s = createLobby("a", "A", { enabled: [name], rounds: 1, capital: 5 });
    s = go(s, "b", "join", { name: "B" });
    s = go(s, "a", "start");
    assert.ok(s.game.personal.a && s.game.personal.b);
    const before = s.revision;
    const cmd = (id, type, extra = {}) => ({
      type,
      revision: before,
      round: s.round,
      match: s.match,
      playerRevision: s.game.personal[id].revision,
      ...extra,
    });
    if (name === "scratch") {
      s = transition(s, "b", cmd("b", "scratch", { field: 0 }), seeded(1));
      s = transition(s, "a", cmd("a", "scratch", { field: 0 }), seeded(2));
      assert.deepEqual(s.game.personal.a.game.ticket.open, [0]);
      assert.deepEqual(s.game.personal.b.game.ticket.open, [0]);
    } else {
      const a = cmd("a", "bet", { stake: 1, choice: "" }),
        b = cmd("b", "bet", { stake: 1, choice: "" });
      s = transition(s, "b", b, seeded(2));
      s = transition(s, "a", a, seeded(3));
      assert.throws(() => transition(s, "a", a));
      assert.ok(s.game.personal.a.game.bets.a);
      assert.ok(s.game.personal.b.game.bets.b);
    }
    for (const id of ["b", "a"]) {
      let limit = 0;
      while (!s.game.personal[id].done) {
        assert.ok(++limit < 20);
        const g = s.game.personal[id].game;
        let type,
          extra = {};
        if (g.stage === "scratch") {
          type = g.ticket.open.length === 3 ? "pass" : "scratch";
          extra = { field: [0, 1, 2].find((i) => !g.ticket.open.includes(i)) };
        } else if (g.stage === "blackjack") type = "stand";
        else if (g.stage === "reveal") type = "continue";
        else if (g.stage === "door-choice") {
          type = "door";
          extra = { choice: "1" };
        } else if (g.stage === "door-final") {
          type = "door-final";
          extra = { choice: "stay" };
        } else if (g.stage === "memorize") type = "memorized";
        else if (g.stage === "memory-choice") {
          type = "memory";
          extra = { choice: g.memory };
        } else assert.fail(g.stage);
        s = transition(s, id, cmd(id, type, extra), seeded(14));
      }
    }
    assert.equal(s.phase, "summary");
    assert.equal(s.game.results.length, 2);
  });

test("Roulette-Farbe 18 ist Rot und gemeinsame RPS-Runde berücksichtigt Unentschieden", () => {
  let s = createLocal(["A", "B"], { enabled: ["roulette"] }, seeded(9));
  const [a, b] = s.game.ids;
  s = go(s, a, "bet", { stake: 1, choice: "Rot" });
  s = go(s, b, "bet", { stake: 1, choice: "Schwarz" }, () => 18.5 / 37);
  assert.equal(s.game.animation.number, 18);
  assert.equal(s.game.animation.winner, "Rot");
  assert.equal(s.game.results[0].outcome, "win");
  s = createLocal(["A", "B"], { enabled: ["rps"] }, seeded(9));
  s = go(s, a, "bet", { stake: 1, choice: "Schere" });
  s = go(s, b, "bet", { stake: 1, choice: "Stein" }, () => 0);
  assert.equal(s.game.results[0].outcome, "tie");
  assert.equal(s.game.results[1].outcome, "win");
});
