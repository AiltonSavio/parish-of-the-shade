import {
  HOURS_PER_DAY,
  mistMap,
  shadeAt,
  shelterAt,
  targetTemperature,
  type Block,
  type Weather,
} from "./climate.ts";
import {
  BEDS_PER_DORMITORY,
  BUILDINGS,
  DECK,
  STARTING_BUILDINGS,
  type BuildingKind,
  type Card,
  type EdictKind,
} from "./content.ts";
import { DUNE_COUNT, duneInFront, TILES } from "./grid.ts";
import { nextRandom } from "./random.ts";

export const HARM_ABOVE = 42;
export const DIG_WORKERS = 3;
const DIG_HOURS = 12;
export const OFFERING_COST = 30;
export const OFFERING_PROMISE = 2;
const FORECAST_DAYS = 3;

export type Pressure = 0 | 1 | 2 | 3;
export interface Gale {
  from: number;
  strength: number;
}
export interface Building {
  kind: BuildingKind;
  open: boolean;
  staff: number;
}
export type Outcome = "playing" | "won" | "lost";
type DuneFind = "cistern" | "drifters" | "bricks";

export interface Game {
  seed: number;
  random: number;
  hour: number;
  outcome: Outcome;
  reason: string;
  water: number;
  bricks: number;
  food: number;
  people: number;
  sick: number;
  hope: number;
  promise: number;
  scorch: number;
  pressure: Pressure;
  fullBore: boolean;
  clog: number;
  seizedFor: number;
  buildings: Record<number, Building>;
  temperature: number[];
  dunes: { open: boolean; dug: number; find: DuneFind }[];
  digging: number | null;
  gales: Gale[];
  unlocked: BuildingKind[];
  edicts: EdictKind[];
  deck: Card[];
  draft: Card[] | null;
  harm: number;
  care: number;
  neglect: number;
  log: { hour: number; text: string }[];
}

const roll = (g: Game): number => {
  const [value, state] = nextRandom(g.random);
  g.random = state;
  return value;
};

export const dayOf = (g: Game): number => Math.floor(g.hour / HOURS_PER_DAY);

export function newGame(seed: number): Game {
  const g: Game = {
    seed,
    random: seed | 0,
    hour: 0,
    outcome: "playing",
    reason: "",
    water: 420,
    bricks: 60,
    food: 60,
    people: 12,
    sick: 0,
    hope: 60,
    promise: 0,
    scorch: 0,
    pressure: 2,
    fullBore: false,
    clog: 0,
    seizedFor: 0,
    buildings: {},
    temperature: [],
    dunes: [],
    digging: null,
    gales: [],
    unlocked: [...STARTING_BUILDINGS],
    edicts: [],
    deck: [...DECK],
    draft: null,
    harm: 0,
    care: 0,
    neglect: 0,
    log: [],
  };
  const finds: DuneFind[] = ["cistern", "drifters", "bricks"];
  for (let i = 0; i < DUNE_COUNT; i++)
    g.dunes.push({ open: false, dug: 0, find: finds[Math.floor(roll(g) * finds.length)]! });
  for (let i = 0; i < FORECAST_DAYS; i++) g.gales.push(rollGale(g, i));
  g.temperature = targets(g);
  dealDraft(g);
  return g;
}

function rollGale(g: Game, day: number): Gale {
  const last = g.gales.at(-1)?.from ?? roll(g) * Math.PI * 2;
  const turn = (roll(g) - 0.5) * Math.PI * 1.2;
  return {
    from: (last + turn + Math.PI * 4) % (Math.PI * 2),
    strength: 6 + roll(g) * 4 + Math.min(6, day * 0.5),
  };
}

function dealDraft(g: Game): void {
  if (g.deck.length === 0) return;
  const pool = [...g.deck];
  const hand: Card[] = [];
  const garden = pool.findIndex((c) => c.kind === "building" && c.building === "garden");
  if (garden >= 0) hand.push(...pool.splice(garden, 1));
  while (hand.length < 3 && pool.length > 0) hand.push(...pool.splice(Math.floor(roll(g) * pool.length), 1));
  g.draft = hand;
}

const note = (g: Game, text: string): void => {
  g.log.unshift({ hour: g.hour, text });
  g.log.length = Math.min(g.log.length, 30);
};

export const has = (g: Game, edict: EdictKind): boolean => g.edicts.includes(edict);
export const heightOf = (g: Game, kind: BuildingKind): number =>
  BUILDINGS[kind].height + (has(g, "tallMasonry") ? 0.75 : 0);

export function blocksOf(g: Game, extra?: { tile: number; kind: BuildingKind }): Block[] {
  const placed = Object.entries(g.buildings).map(([id, b]) => ({ tile: Number(id), kind: b.kind }));
  if (extra) placed.push(extra);
  return placed.map(({ tile, kind }) => ({
    x: TILES[tile]!.x,
    y: TILES[tile]!.y,
    height: heightOf(g, kind),
    halfWidth: 0.45,
  }));
}

export const weatherOf = (g: Game): Weather => ({
  day: dayOf(g),
  hour: g.hour % HOURS_PER_DAY,
  windFrom: g.gales[0]!.from,
  windStrength: g.gales[0]!.strength,
});

/** Where every tile's temperature is heading right now. `extra` previews a building before it is placed. */
export function targets(g: Game, extra?: { tile: number; kind: BuildingKind }): number[] {
  const blocks = blocksOf(g, extra);
  const weather = weatherOf(g);
  const ducts = new Set(
    Object.entries(g.buildings)
      .filter(([, b]) => b.kind === "duct")
      .map(([id]) => Number(id)),
  );
  if (extra?.kind === "duct") ducts.add(extra.tile);
  const mist = mistMap(ducts);
  const running = g.seizedFor === 0 && g.water > 0;
  const cooling = { mist: running ? g.pressure * 6 : 0, everywhere: running && g.fullBore ? 9 : 0 };
  return TILES.map((t) =>
    targetTemperature(
      weather,
      {
        shade: shadeAt(t, weather.hour, blocks),
        shelter: shelterAt(t, weather.windFrom, blocks),
        mist: mist[t.id]!,
      },
      cooling,
    ),
  );
}

export const canStand = (g: Game, tile: number): boolean => {
  const t = TILES[tile];
  return !!t && !g.buildings[tile] && (t.dune === null || g.dunes[t.dune]!.open);
};
export const canBuild = (g: Game, tile: number, kind: BuildingKind): boolean =>
  g.outcome === "playing" &&
  g.unlocked.includes(kind) &&
  g.bricks >= BUILDINGS[kind].cost &&
  canStand(g, tile);

export function build(g: Game, tile: number, kind: BuildingKind): boolean {
  if (!canBuild(g, tile, kind)) return false;
  g.bricks -= BUILDINGS[kind].cost;
  g.buildings[tile] = { kind, open: true, staff: 0 };
  assignStaff(g);
  return true;
}

export function demolish(g: Game, tile: number): boolean {
  const b = g.buildings[tile];
  if (!b || g.outcome !== "playing") return false;
  g.bricks += Math.floor(BUILDINGS[b.kind].cost / 2);
  delete g.buildings[tile];
  assignStaff(g);
  return true;
}

export function toggleOpen(g: Game, tile: number): void {
  const b = g.buildings[tile];
  if (!b) return;
  b.open = !b.open;
  assignStaff(g);
}

export const canDig = (g: Game, dune: number): boolean => {
  const front = duneInFront(dune);
  return g.outcome === "playing" && !g.dunes[dune]!.open && (front === null || g.dunes[front]!.open);
};
export function dig(g: Game, dune: number): boolean {
  if (!canDig(g, dune)) return false;
  g.digging = g.digging === dune ? null : dune;
  assignStaff(g);
  return true;
}

export function setPressure(g: Game, pressure: Pressure): void {
  g.pressure = pressure;
}
export function setFullBore(g: Game, on: boolean): void {
  g.fullBore = on && g.seizedFor === 0;
}

export function offerWater(g: Game): boolean {
  if (g.outcome !== "playing" || g.water <= OFFERING_COST) return false;
  g.water -= OFFERING_COST;
  g.promise += OFFERING_PROMISE;
  finish(g);
  return true;
}

export function pickCard(g: Game, index: number): boolean {
  const card = g.draft?.[index];
  if (!card) return false;
  g.deck = g.deck.filter((c) => c !== card);
  g.draft = null;
  if (card.kind === "building") g.unlocked.push(card.building);
  else if (card.kind === "edict") g.edicts.push(card.edict);
  else if (card.gift === "openGates") g.people += 4;
  else g.bricks += 40;
  assignStaff(g);
  return true;
}

/** The digging party is filled first, then workplaces from the Tower outward. */
export function assignStaff(g: Game): void {
  let free = g.people - (g.digging !== null ? Math.min(DIG_WORKERS, g.people) : 0);
  for (const b of Object.values(g.buildings)) {
    b.staff = b.open ? Math.min(free, BUILDINGS[b.kind].workers) : 0;
    free -= b.staff;
  }
}
export const diggers = (g: Game): number => (g.digging === null ? 0 : Math.min(DIG_WORKERS, g.people));
export const idle = (g: Game): number =>
  g.people - diggers(g) - Object.values(g.buildings).reduce((sum, b) => sum + b.staff, 0);

export const waterPerHour = (g: Game): number => {
  const tower = g.seizedFor > 0 ? 0 : g.pressure * 0.9 + (g.fullBore ? 7 : 0);
  return (tower + (g.people + g.sick) * 0.03) * (has(g, "thrift") ? 0.8 : 1);
};

/** One hour. It does nothing while a draft is waiting, so the choice can't be skipped. */
export function step(g: Game): void {
  if (g.outcome !== "playing" || g.draft) return;
  g.hour++;
  if (g.hour % HOURS_PER_DAY === 0) {
    g.gales.shift();
    g.gales.push(rollGale(g, dayOf(g) + FORECAST_DAYS - 1));
    dealDraft(g);
  }
  const goal = targets(g);
  g.temperature = g.temperature.map((t, i) => t + (goal[i]! - t) * 0.35);
  runTower(g);
  runWork(g);
  runPeople(g);
  finish(g);
}

function runTower(g: Game): void {
  g.water = Math.max(0, g.water - waterPerHour(g));
  if (g.seizedFor > 0) {
    if (--g.seizedFor === 0) note(g, "The pump turns again.");
    return;
  }
  g.clog = Math.min(100, Math.max(0, g.clog + (g.fullBore ? (has(g, "saltFilters") ? 6 : 12) : -1.5)));
  if (g.clog >= 100) {
    g.fullBore = false;
    g.seizedFor = 14;
    g.clog = 40;
    note(g, "Salt seized the pump. No mist for 14 hours.");
  }
}

function runWork(g: Game): void {
  const output = has(g, "shortShifts") ? 0.85 : 1;
  for (const [id, b] of Object.entries(g.buildings)) {
    const cool = g.temperature[Number(id)]! <= HARM_ABOVE;
    if (b.kind === "brickworks") g.bricks += b.staff * 0.17 * output * (cool ? 1 : 0.5);
    if (b.kind === "garden" && cool) g.food += b.staff * 0.5 * output;
    if (b.kind === "chapel") g.hope += b.staff * 0.12;
  }
  if (g.digging === null) return;
  const dune = g.dunes[g.digging]!;
  dune.dug += diggers(g) / DIG_WORKERS / DIG_HOURS;
  if (dune.dug < 1) return;
  dune.open = true;
  g.digging = null;
  g.promise += 3;
  if (dune.find === "cistern") g.water += 90;
  if (dune.find === "drifters") g.people += 3;
  if (dune.find === "bricks") g.bricks += 25;
  const found = { cistern: "a cistern: +90 Water", drifters: "3 drifters", bricks: "25 Bricks" }[dune.find];
  note(g, `The dune opened on ${found}.`);
}

export const beds = (g: Game): number =>
  Object.values(g.buildings).filter((b) => b.kind === "dormitory").length * BEDS_PER_DORMITORY;

/** The heat people live in: their Dormitories, or the open ground of ring 2 for anyone without a bed. */
export function homeHeat(g: Game): number {
  const homes = Object.entries(g.buildings).filter(([, b]) => b.kind === "dormitory");
  const everyone = g.people + g.sick;
  if (everyone === 0) return 0;
  const housed = Math.min(1, beds(g) / everyone);
  const mean = (ids: number[]) => ids.reduce((s, id) => s + g.temperature[id]!, 0) / Math.max(1, ids.length);
  const open = mean(TILES.filter((t) => t.ring === 2 && !g.buildings[t.id]).map((t) => t.id));
  return mean(homes.map(([id]) => Number(id))) * housed + open * (1 - housed);
}

function runPeople(g: Game): void {
  const everyone = g.people + g.sick;
  g.food = Math.max(0, g.food - everyone * 0.045);
  const home = homeHeat(g);
  const over = (t: number) => Math.max(0, t - HARM_ABOVE);
  let harm = g.people * over(home) * 0.002;
  const atWork = has(g, "shortShifts") ? 0.6 : 1;
  for (const [id, b] of Object.entries(g.buildings))
    harm += b.staff * over(g.temperature[Number(id)]!) * 0.004 * atWork;
  if (g.digging !== null) {
    const face = TILES.filter((t) => t.dune === g.digging);
    harm +=
      (diggers(g) * face.reduce((s, t) => s + over(g.temperature[t.id]!), 0) * 0.002 * atWork) / face.length;
  }
  if (g.food === 0 || g.water === 0) harm += g.people * 0.012;
  g.harm += harm;
  while (g.harm >= 1 && g.people > 0) {
    g.harm--;
    g.people--;
    g.sick++;
    note(g, "Someone collapsed in the heat.");
  }
  const safe = home <= HARM_ABOVE && g.water > 0 && g.food > 0;
  if (safe) g.care += g.sick * 0.05;
  else g.neglect += g.sick * 0.02;
  while (g.care >= 1 && g.sick > 0) {
    g.care--;
    g.sick--;
    g.people++;
  }
  while (g.neglect >= 1 && g.sick > 0) {
    g.neglect--;
    g.sick--;
    g.scorch += 3;
    g.hope -= 6;
    note(g, "The parish buried one of its own.");
  }
  const troubles = [beds(g) < everyone, home > HARM_ABOVE, g.food === 0, g.water === 0].filter(
    Boolean,
  ).length;
  g.hope = Math.min(100, Math.max(0, g.hope + (troubles ? -0.35 * troubles : 0.2)));
  g.promise += g.hope > 50 ? (g.hope - 50) * 0.006 : 0;
  g.scorch += 0.16 + dayOf(g) * 0.02 + (g.hope < 20 ? 0.3 : 0);
  assignStaff(g);
}

function finish(g: Game): void {
  if (g.outcome !== "playing") return;
  if (g.promise >= 100) {
    g.promise = 100;
    g.outcome = "won";
    g.reason = "The Promise is kept. Clouds gather over the pan.";
  } else if (g.people + g.sick <= 0) {
    g.outcome = "lost";
    g.reason = "Nobody is left to tend the Tower.";
  } else if (g.scorch >= 100) {
    g.scorch = 100;
    g.outcome = "lost";
    g.reason = "The Scorch has taken the pan.";
  }
}
