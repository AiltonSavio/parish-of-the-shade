import { TILES, TOWER_RADIUS, type Tile } from "./grid.ts";

export const HOURS_PER_DAY = 24;
export const TOWER_HEIGHT = 3.5;
/** A building shelters this many tiles downwind per unit of height. */
const SHELTER_PER_HEIGHT = 1.6;
const MIST_BY_RING = [1, 0.75, 0.5, 0.25, 0.1];
const MIST_FROM_DUCT = 0.9;

export interface Block {
  x: number;
  y: number;
  height: number;
  halfWidth: number;
}

const TOWER: Block = { x: 0, y: 0, height: TOWER_HEIGHT, halfWidth: TOWER_RADIUS };

export interface Sun {
  /** The direction the light comes from. */
  azimuth: number;
  elevation: number;
  shadowPerHeight: number;
}

/** The sun circles the pan and never sets: low and long-shadowed at hour 0, high at hour 12. */
export function sunAt(hour: number): Sun {
  const turn = ((hour % HOURS_PER_DAY) / HOURS_PER_DAY) * Math.PI * 2;
  const elevation = ((20 + 22.5 * (1 - Math.cos(turn))) * Math.PI) / 180;
  return { azimuth: turn, elevation, shadowPerHeight: 1 / Math.tan(elevation) };
}

/** How much of a tile is covered, 0 to 1, from something arriving out of `direction`. */
export function coverAt(
  tile: Pick<Tile, "x" | "y">,
  direction: number,
  reachPerHeight: number,
  blocks: readonly Block[],
): number {
  const dx = Math.cos(direction);
  const dy = Math.sin(direction);
  let cover = 0;
  for (const block of [TOWER, ...blocks]) {
    const bx = block.x - tile.x;
    const by = block.y - tile.y;
    const along = bx * dx + by * dy;
    if (along < 0.3 || along - block.halfWidth > block.height * reachPerHeight) continue;
    const aside = Math.abs(bx * dy - by * dx);
    cover = Math.max(cover, Math.min(1, Math.max(0, (block.halfWidth + 0.3 - aside) / 0.5)));
  }
  return cover;
}

export const shadeAt = (
  tile: Pick<Tile, "x" | "y">,
  hour: number,
  blocks: readonly Block[],
  stretch = 1,
): number => {
  const sun = sunAt(hour);
  return coverAt(tile, sun.azimuth, sun.shadowPerHeight * stretch, blocks);
};

export const shelterAt = (
  tile: Pick<Tile, "x" | "y">,
  windFrom: number,
  blocks: readonly Block[],
  stretch = 1,
): number => coverAt(tile, windFrom, SHELTER_PER_HEIGHT * stretch, blocks);

/** Each tile's share of the Tower's mist. Ducts carry it outward when they join up with ring 1. */
export function mistMap(ducts: ReadonlySet<number>): number[] {
  const mist = TILES.map((t) => MIST_BY_RING[t.ring - 1] ?? 0);
  const queue = [...ducts].filter((id) => TILES[id]!.ring === 1);
  const joined = new Set(queue);
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    for (const next of [id, ...TILES[id]!.neighbours]) {
      mist[next] = Math.max(mist[next]!, MIST_FROM_DUCT);
      if (ducts.has(next) && !joined.has(next)) {
        joined.add(next);
        queue.push(next);
      }
    }
  }
  return mist;
}

export interface Weather {
  day: number;
  hour: number;
  windFrom: number;
  windStrength: number;
}

export interface Cooling {
  /** Degrees removed at full mist. */
  mist: number;
  /** Degrees removed from the whole pan. */
  everywhere: number;
}

export function targetTemperature(
  weather: Weather,
  cover: { shade: number; shelter: number; mist: number },
  cooling: Cooling,
): number {
  const sun = 4 + 13 * Math.sin(sunAt(weather.hour).elevation);
  return (
    33 +
    weather.day * 0.8 +
    sun * (1 - cover.shade) +
    weather.windStrength * (1 - cover.shelter) -
    cooling.mist * cover.mist -
    cooling.everywhere
  );
}
