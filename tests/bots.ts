import { BUILDINGS, type BuildingKind, type Card } from "../src/sim/content.ts";
import { sunAt, shadeAt, shelterAt, mistMap } from "../src/sim/climate.ts";
import { DUNE_COUNT, TILES } from "../src/sim/grid.ts";
import * as G from "../src/sim/game.ts";

export type Bot = (g: G.Game) => void;

export const idleBot: Bot = (g) => {
  if (g.draft) G.pickCard(g, 0);
};

const wants = (g: G.Game): BuildingKind | null => {
  const count = (k: BuildingKind) => Object.values(g.buildings).filter((b) => b.kind === k).length;
  if (count("dormitory") < 1) return "dormitory";
  if (g.unlocked.includes("garden") && count("garden") < 1) return "garden";
  if (G.beds(g) < g.people + g.sick) return "dormitory";
  if (count("brickworks") < 1) return "brickworks";
  if (g.unlocked.includes("garden") && count("garden") * 2 * 0.5 < (g.people + g.sick) * 0.05)
    return "garden";
  if (g.unlocked.includes("chapel") && count("chapel") < 2) return "chapel";
  if (g.unlocked.includes("cistern") && count("cistern") < 2) return "cistern";
  if (g.unlocked.includes("infirmary") && g.sick > 0 && count("infirmary") < 1) return "infirmary";
  if (g.unlocked.includes("lookout") && count("lookout") < 2) return "lookout";
  if (count("screen") < 8) return "screen";
  return null;
};
const priority = (c: Card): number => {
  const order = [
    "garden",
    "chapel",
    "cistern",
    "saltFilters",
    "thrift",
    "infirmary",
    "tallMasonry",
    "lookout",
    "openGates",
    "waterTrain",
    "shortShifts",
    "buriedStore",
    "duct",
  ];
  return order.indexOf(c.kind === "building" ? c.building : c.kind === "edict" ? c.edict : c.gift);
};

function play(g: G.Game, choose: (g: G.Game, kind: BuildingKind) => number | undefined): void {
  if (g.draft)
    G.pickCard(g, g.draft.map((c, i) => [priority(c), i] as const).sort((a, b) => a[0] - b[0])[0]![1]);
  const kind = wants(g);
  if (kind && g.bricks >= BUILDINGS[kind].cost) {
    const tile = choose(g, kind);
    if (tile !== undefined) G.build(g, tile, kind);
  }
  if (g.digging === null && g.people >= 8)
    for (let d = 0; d < DUNE_COUNT; d++)
      if (G.canDig(g, d)) {
        G.dig(g, d);
        break;
      }
  const home = G.homeHeat(g);
  G.setPressure(g, home > 42 ? 3 : home > 36 ? 2 : 1);
  G.setFullBore(g, home > 45 && g.clog < 75 && g.water > 60);
  if (g.water > 260) G.offerWater(g);
}

/** Builds sensibly but puts every building on a random free tile. */
export const scatterBot =
  (random: () => number): Bot =>
  (g) =>
    play(g, (g) => {
      const free = TILES.filter((t) => G.canStand(g, t.id));
      return free[Math.floor(random() * free.length)]?.id;
    });

/** Builds the same things in the same order, but reads shade, shelter and mist before placing them. */
export const plannerBot: Bot = (g) =>
  play(g, (g, kind) => {
    const homes = Object.keys(g.buildings)
      .map(Number)
      .filter((id) => g.buildings[id]!.kind !== "screen");
    const blocks = G.blocksOf(g);
    const mist = mistMap(new Set());
    const cover = (id: number, with_: typeof blocks) => {
      const t = TILES[id]!;
      let shade = 0;
      for (let h = 0; h < 24; h += 3) shade += shadeAt(t, h, with_) * Math.sin(sunAt(h).elevation) * 1.4;
      const wind = g.gales.reduce((s, w) => s + shelterAt(t, w.from, with_) * w.strength, 0) / g.gales.length;
      return shade + wind + mist[id]! * 12;
    };
    let best: number | undefined;
    let score = -Infinity;
    for (const t of TILES) {
      if (!G.canStand(g, t.id) || (kind === "screen" && t.ring === 1)) continue;
      const after = G.blocksOf(g, { tile: t.id, kind });
      const s =
        kind === "screen"
          ? homes.reduce((sum, id) => sum + cover(id, after) - cover(id, blocks), 0)
          : cover(t.id, blocks);
      if (s > score) [score, best] = [s, t.id];
    }
    return best;
  });

export function run(seed: number, bot: Bot, limit = 24 * 40): G.Game {
  const g = G.newGame(seed);
  for (let i = 0; i < limit && g.outcome === "playing"; i++) {
    bot(g);
    G.step(g);
  }
  return g;
}
