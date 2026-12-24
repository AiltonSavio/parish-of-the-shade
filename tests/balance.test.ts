import assert from "node:assert/strict";
import { test } from "node:test";
import { PLAYERS, winRate } from "./balance.ts";

test("placing buildings with care decides the game", () => {
  assert.equal(winRate(PLAYERS.idle!, 20).wins, 0, "doing nothing never wins");
  assert.ok(winRate(PLAYERS.scatter!, 60).wins <= 0.15, "random placement rarely wins");
  const planner = winRate(PLAYERS.planner!, 60);
  assert.ok(planner.wins >= 0.55 && planner.wins <= 0.9, `planning wins ${planner.wins}`);
  assert.ok(planner.days >= 7 && planner.days <= 14, `${planner.days} days`);
});
