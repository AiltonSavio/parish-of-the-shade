import { sunAt } from "../sim/climate.ts";
import { TILES, tileAt, TOWER_RADIUS, type Tile } from "../sim/grid.ts";
import { blocksOf, heightOf, targets, weatherOf, type Game } from "../sim/game.ts";
import { type BuildingKind } from "../sim/content.ts";

/** The ground is seen from an angle: distances away from the viewer are squashed, and things stand upright. */
const TILT = 0.62;
const RISE = 0.62;
const INK = "#2a1f2d";
const ROOF: Record<BuildingKind, string> = {
  dormitory: "#c9574c",
  screen: "#f3ead8",
  brickworks: "#d9924a",
  garden: "#6f9a5b",
  duct: "#4f9aa3",
  chapel: "#7a5a9c",
};

export interface Selection {
  hover: number | null;
  picked: number | null;
  placing: BuildingKind | null;
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly ground = document.createElement("canvas");
  private groundKey = "";
  private scale = 1;
  private cx = 0;
  private cy = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
  }

  resize(): void {
    const w = (this.canvas.width = innerWidth);
    const h = (this.canvas.height = innerHeight);
    this.ground.width = w;
    this.ground.height = h;
    this.scale = Math.min(w / 13, (h - 170) / (12 * TILT + 1.5));
    this.cx = w / 2;
    this.cy = (h - 40) / 2 + this.scale * 0.5;
    this.groundKey = "";
  }

  tileUnder(px: number, py: number): Tile | undefined {
    return tileAt((px - this.cx) / this.scale, (py - this.cy) / (this.scale * TILT));
  }

  private at(x: number, y: number, z = 0): [number, number] {
    return [this.cx + x * this.scale, this.cy + y * this.scale * TILT - z * this.scale * RISE];
  }

  draw(g: Game, select: Selection, now: number): void {
    const key = `${g.hour}|${select.placing}|${select.placing ? select.hover : ""}|${Object.keys(g.buildings)}|${g.pressure}${g.fullBore}`;
    if (key !== this.groundKey) {
      this.paintGround(g, select);
      this.groundKey = key;
    }
    const c = this.ctx;
    c.drawImage(this.ground, 0, 0);
    for (const id of [select.picked, select.hover]) {
      if (id === null) continue;
      this.tilePath(c, TILES[id]!);
      c.lineWidth = 3;
      c.strokeStyle = id === select.hover ? "#fff" : "#ffcf4a";
      c.stroke();
    }
    const things: { y: number; paint: () => void }[] = [{ y: 0.6, paint: () => this.tower(g, now) }];
    for (const [id, b] of Object.entries(g.buildings)) {
      const t = TILES[Number(id)]!;
      things.push({
        y: t.y,
        paint: () => this.house(t.x, t.y, heightOf(g, b.kind), ROOF[b.kind], b.open ? 1 : 0.5),
      });
      for (let i = 0; i < b.staff; i++)
        things.push({
          y: t.y + 0.34,
          paint: () => this.person(t.x - 0.25 + i * 0.25, t.y + 0.42, now + i * 300),
        });
    }
    if (select.placing && select.hover !== null) {
      const t = TILES[select.hover]!;
      const kind = select.placing;
      if (!g.buildings[t.id])
        things.push({ y: t.y, paint: () => this.house(t.x, t.y, heightOf(g, kind), ROOF[kind], 0.55) });
    }
    things.sort((a, b) => a.y - b.y).forEach((t) => t.paint());
    this.gale(g, now);
  }

  private tilePath(c: CanvasRenderingContext2D, t: Tile): void {
    c.beginPath();
    c.ellipse(this.cx, this.cy, t.ring * this.scale, t.ring * this.scale * TILT, 0, t.from, t.to);
    c.ellipse(
      this.cx,
      this.cy,
      (t.ring + 1) * this.scale,
      (t.ring + 1) * this.scale * TILT,
      0,
      t.to,
      t.from,
      true,
    );
    c.closePath();
  }

  private paintGround(g: Game, select: Selection): void {
    const c = this.ground.getContext("2d")!;
    c.fillStyle = "#efe3cc";
    c.fillRect(0, 0, this.ground.width, this.ground.height);
    const preview =
      select.placing && select.hover !== null && !g.buildings[select.hover]
        ? targets(g, { tile: select.hover, kind: select.placing })
        : null;
    for (const t of TILES) {
      this.tilePath(c, t);
      const crusted = t.dune !== null && !g.dunes[t.dune]!.open;
      c.fillStyle = crusted ? "#fbf6ea" : heatColour(preview?.[t.id] ?? g.temperature[t.id]!);
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = crusted ? "#d8cbb2" : "#2a1f2d33";
      c.stroke();
    }
    const sun = sunAt(weatherOf(g).hour);
    c.save();
    c.beginPath();
    c.ellipse(this.cx, this.cy, 6 * this.scale, 6 * this.scale * TILT, 0, 0, Math.PI * 2);
    c.clip();
    // One path for every shadow, so overlaps don't get darker than the rules say.
    c.beginPath();
    const extra =
      select.placing && select.hover !== null && !g.buildings[select.hover]
        ? { tile: select.hover, kind: select.placing }
        : undefined;
    const casters = [...blocksOf(g, extra), { x: 0, y: 0, height: 3.5, halfWidth: TOWER_RADIUS }];
    for (const b of casters) {
      const length = b.height * sun.shadowPerHeight + b.halfWidth;
      const [ux, uy] = [-Math.cos(sun.azimuth), -Math.sin(sun.azimuth)];
      const [sx, sy] = [-uy * b.halfWidth, ux * b.halfWidth];
      c.moveTo(...this.at(b.x + sx, b.y + sy));
      c.lineTo(...this.at(b.x + sx + ux * length, b.y + sy + uy * length));
      c.lineTo(...this.at(b.x - sx + ux * length, b.y - sy + uy * length));
      c.lineTo(...this.at(b.x - sx, b.y - sy));
      c.closePath();
    }
    c.fillStyle = "#2a1f5a55";
    c.fill();
    c.restore();
  }

  private house(x: number, y: number, height: number, colour: string, alpha: number): void {
    const c = this.ctx;
    const w = 0.34 * this.scale;
    const [px, py] = this.at(x, y + 0.18);
    const h = Math.max(0.15, height) * this.scale * RISE;
    c.globalAlpha = alpha;
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.fillStyle = "#f7efe2";
    c.beginPath();
    c.roundRect(px - w, py - h, w * 2, h, 4);
    c.fill();
    c.stroke();
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(px, py - h, w * 1.12, w * 0.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.globalAlpha = 1;
  }

  private person(x: number, y: number, now: number): void {
    const c = this.ctx;
    const [px, py] = this.at(x, y, 0.04 + 0.05 * Math.abs(Math.sin(now / 260)));
    const r = this.scale * 0.09;
    c.lineWidth = 2;
    c.strokeStyle = INK;
    c.fillStyle = "#3f3a63";
    c.beginPath();
    c.ellipse(px, py - r, r, r * 1.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = "#fff6e0";
    c.beginPath();
    c.arc(px, py - r * 2.8, r * 1.1, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  private tower(g: Game, now: number): void {
    const c = this.ctx;
    const [px, py] = this.at(0, 0.5);
    const w = this.scale * 0.72;
    const h = this.scale * 2.2;
    c.lineWidth = 4;
    c.strokeStyle = INK;
    c.fillStyle = g.seizedFor > 0 ? "#b9ab98" : "#8fc7c6";
    c.beginPath();
    c.moveTo(px - w, py);
    c.quadraticCurveTo(px - w * 0.35, py - h * 0.55, px - w * 0.7, py - h);
    c.lineTo(px + w * 0.7, py - h);
    c.quadraticCurveTo(px + w * 0.35, py - h * 0.55, px + w, py);
    c.closePath();
    c.fill();
    c.stroke();
    if (g.seizedFor > 0 || g.water <= 0) return;
    c.fillStyle = "#ffffffaa";
    const puffs = g.pressure * 2 + (g.fullBore ? 5 : 0);
    for (let i = 0; i < puffs; i++) {
      const life = (now / 2600 + i / puffs) % 1;
      c.globalAlpha = 1 - life;
      c.beginPath();
      c.arc(
        px + Math.sin(i * 9) * w * (0.4 + life),
        py - h - life * this.scale * 1.2,
        this.scale * (0.12 + life * 0.25),
        0,
        7,
      );
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /** Dust streaks blow the way the gale does. */
  private gale(g: Game, now: number): void {
    const c = this.ctx;
    const { from, strength } = g.gales[0]!;
    const [dx, dy] = [-Math.cos(from), -Math.sin(from)];
    c.strokeStyle = "#a8763a88";
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i < 26; i++) {
      const side = ((i * 0.618) % 1) * 12 - 6;
      const along = (((now / 1000) * strength * 0.35 + i * 1.7) % 14) - 7;
      const x = dx * along - dy * side;
      const y = dy * along + dx * side;
      if (Math.hypot(x, y) > 6) continue;
      c.moveTo(...this.at(x, y, 0.3));
      c.lineTo(...this.at(x + dx * 0.5, y + dy * 0.5, 0.3));
    }
    c.stroke();
  }
}

/** Teal is safe, sand is warm, and red harms people. */
function heatColour(t: number): string {
  const stops: [number, number, number, number][] = [
    [26, 104, 178, 178],
    [36, 178, 211, 184],
    [42, 242, 214, 150],
    [48, 230, 140, 84],
    [58, 190, 62, 52],
  ];
  if (t <= stops[0]![0]) return "rgb(104,178,178)";
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1]!, stops[i]!];
    if (t > b[0]) continue;
    const k = (t - a[0]) / (b[0] - a[0]);
    return `rgb(${[1, 2, 3].map((n) => Math.round(a[n]! + (b[n]! - a[n]!) * k)).join(",")})`;
  }
  return "rgb(190,62,52)";
}
