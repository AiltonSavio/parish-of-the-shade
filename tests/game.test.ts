import assert from "node:assert/strict";
import { test } from "node:test";
import * as G from "../src/sim/game.ts";
import { TILES } from "../src/sim/grid.ts";
import { plannerBot, run } from "./bots.ts";

const started = () => {
  const g = G.newGame(7);
  G.pickCard(g, 0);
  return g;
};

test("the same seed and choices give the same game", () => {
  assert.deepEqual(run(11, plannerBot), run(11, plannerBot));
});

test("time waits for the draft", () => {
  const g = G.newGame(1);
  G.step(g);
  assert.equal(g.hour, 0);
  assert.ok(G.pickCard(g, 0));
  G.step(g);
  assert.equal(g.hour, 1);
});

test("the first draft always offers the Garden", () => {
  for (let seed = 0; seed < 50; seed++)
    assert.ok(G.newGame(seed).draft!.some((c) => c.kind === "building" && c.building === "garden"));
});

test("building costs Bricks and needs open, empty ground", () => {
  const g = started();
  const before = g.bricks;
  assert.ok(G.build(g, 0, "screen"));
  assert.equal(g.bricks, before - 6);
  assert.equal(G.build(g, 0, "screen"), false, "taken");
  assert.equal(G.build(g, TILES.find((t) => t.dune !== null)!.id, "screen"), false, "under a dune");
  assert.equal(G.build(g, 1, "chapel"), false, "not unlocked");
});

test("Full Bore cools everywhere at once, then seizes the pump", () => {
  const g = started();
  const normal = G.targets(g);
  G.setFullBore(g, true);
  G.targets(g).forEach((t, i) => assert.ok(t < normal[i]!));
  while (g.seizedFor === 0) G.step(g);
  assert.equal(g.fullBore, false);
  assert.ok(G.targets(g)[0]! > normal[0]!, "no mist while seized");
});

test("a dune opens after enough work, and outer ones wait for the one in front", () => {
  const g = started();
  assert.equal(G.dig(g, 6), false);
  assert.ok(G.dig(g, 0));
  for (let i = 0; i < 13; i++) G.step(g);
  assert.ok(g.dunes[0]!.open);
  assert.ok(G.canDig(g, 6));
});

test("nobody is counted twice, and nothing goes negative or missing", () => {
  for (let seed = 0; seed < 20; seed++) {
    const g = G.newGame(seed);
    for (let i = 0; i < 600 && g.outcome === "playing"; i++) {
      plannerBot(g);
      G.step(g);
      assert.ok(G.idle(g) >= 0, "idle");
      for (const n of [g.water, g.bricks, g.food, g.people, g.sick, g.hope, g.promise, g.scorch])
        assert.ok(Number.isFinite(n) && n >= 0);
    }
  }
});
