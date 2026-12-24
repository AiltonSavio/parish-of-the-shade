export interface Tile {
  id: number;
  ring: number;
  x: number;
  y: number;
  from: number;
  to: number;
  /** The Dune that covers this tile at the start, if any. */
  dune: number | null;
  neighbours: number[];
}

export const TOWER_RADIUS = 1;
const RING_SIZES = [8, 16, 22, 28, 34];
const OPEN_RINGS = 3;
const DUNES_PER_RING = 6;
export const DUNE_COUNT = (RING_SIZES.length - OPEN_RINGS) * DUNES_PER_RING;

/** Ring 1 touches the Tower. Ring r covers distances r to r + 1 from the centre. */
export const TILES: readonly Tile[] = buildTiles();

function buildTiles(): Tile[] {
  const tiles: Tile[] = [];
  RING_SIZES.forEach((size, i) => {
    const ring = i + 1;
    for (let n = 0; n < size; n++) {
      const from = (n / size) * Math.PI * 2;
      const to = ((n + 1) / size) * Math.PI * 2;
      const middle = (from + to) / 2;
      const dune =
        ring > OPEN_RINGS
          ? (ring - OPEN_RINGS - 1) * DUNES_PER_RING + Math.floor((n / size) * DUNES_PER_RING)
          : null;
      const distance = ring + 0.5;
      tiles.push({
        id: tiles.length,
        ring,
        x: Math.cos(middle) * distance,
        y: Math.sin(middle) * distance,
        from,
        to,
        dune,
        neighbours: [],
      });
    }
  });
  for (const a of tiles)
    for (const b of tiles) if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 1.3) a.neighbours.push(b.id);
  return tiles;
}

/** An outer Dune can only be reached through the Dune in front of it. */
export const duneInFront = (dune: number): number | null =>
  dune < DUNES_PER_RING ? null : dune - DUNES_PER_RING;

export function tileAt(x: number, y: number): Tile | undefined {
  const ring = Math.floor(Math.hypot(x, y));
  const angle = (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2);
  return TILES.find((t) => t.ring === ring && angle >= t.from && angle < t.to);
}
