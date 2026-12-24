import assert from "node:assert/strict";
import { test } from "node:test";
import { coverAt, mistMap, shadeAt, shelterAt, sunAt, targetTemperature } from "../src/sim/climate.ts";
import { TILES, tileAt } from "../src/sim/grid.ts";

const block = (x: number, y: number, height: number) => ({ x, y, height, halfWidth: 0.45 });

test("every tile is found again from its own centre", () => {
  for (const t of TILES) assert.equal(tileAt(t.x, t.y)?.id, t.id);
});

test("neighbours are mutual and every tile has some", () => {
  for (const t of TILES) {
    assert.ok(t.neighbours.length >= 2, `tile ${t.id}`);
    for (const n of t.neighbours) assert.ok(TILES[n]!.neighbours.includes(t.id));
  }
});

test("a building covers the far side only, and only as far as its height allows", () => {
  const blocks = [block(4, 0, 2)];
  assert.equal(coverAt({ x: 3, y: 0 }, 0, 1, blocks), 1);
  assert.equal(coverAt({ x: 5, y: 0 }, 0, 1, blocks), 0, "the side facing the source");
  assert.equal(coverAt({ x: 1.4, y: 0 }, 0, 1, blocks), 0, "beyond its reach");
  assert.equal(coverAt({ x: 1.4, y: 0 }, 0, 1, [block(4, 0, 3)]), 1, "a taller one reaches");
  assert.equal(coverAt({ x: 3, y: 1.5 }, 0, 1, blocks), 0, "off to the side");
});

test("shadows turn with the sun and are longest when it is low", () => {
  assert.ok(sunAt(0).shadowPerHeight > sunAt(6).shadowPerHeight);
  assert.ok(sunAt(6).shadowPerHeight > sunAt(12).shadowPerHeight);
  const tile = TILES.find((t) => t.ring === 3)!;
  const hours = Array.from({ length: 24 }, (_, h) => shadeAt(tile, h, [block(tile.x + 1, tile.y, 2.5)]));
  assert.ok(hours.some((s) => s === 1) && hours.some((s) => s === 0));
});

test("shelter depends on where the gale comes from", () => {
  const tile = TILES.find((t) => t.ring === 3)!;
  const blocks = [block(tile.x + 1, tile.y, 2)];
  assert.equal(shelterAt(tile, 0, blocks), 1);
  assert.equal(shelterAt(tile, Math.PI / 2, blocks), 0);
});

test("ducts carry mist only when they join up with ring 1", () => {
  const inner = TILES[0]!;
  const second = TILES[inner.neighbours.find((n) => TILES[n]!.ring === 2)!]!;
  const third = TILES[second.neighbours.find((n) => TILES[n]!.ring === 3)!]!;
  const plain = mistMap(new Set());
  assert.ok(mistMap(new Set([inner.id, second.id]))[third.id]! > plain[third.id]!);
  assert.equal(mistMap(new Set([second.id]))[third.id], plain[third.id]);
});

test("shade, shelter and mist each lower the temperature", () => {
  const weather = { day: 2, hour: 12, windFrom: 0, windStrength: 8 };
  const none = { shade: 0, shelter: 0, mist: 0 };
  const cooling = { mist: 12, everywhere: 0 };
  const bare = targetTemperature(weather, none, cooling);
  for (const key of ["shade", "shelter", "mist"] as const)
    assert.ok(targetTemperature(weather, { ...none, [key]: 1 }, cooling) < bare, key);
});
