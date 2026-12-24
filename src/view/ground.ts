import * as THREE from "three";
import { sunAt } from "../sim/climate.ts";
import { blocksOf, shadowStretch, type Game } from "../sim/game.ts";
import type { BuildingKind } from "../sim/content.ts";
import { TILES } from "../sim/grid.ts";
import { TOWER_HEIGHT } from "../sim/climate.ts";

const ARC_STEPS = 5;
const JOINT = 0.025;
const HEAT: [number, THREE.Color][] = [
  [28, new THREE.Color("#4fb3ae")],
  [36, new THREE.Color("#a5d6bf")],
  [42, new THREE.Color("#f3dda6")],
  [48, new THREE.Color("#eda268")],
  [58, new THREE.Color("#cf5744")],
];
const SALT = new THREE.Color("#f4ead8");

export function heatColour(t: number, out = new THREE.Color()): THREE.Color {
  if (t <= HEAT[0]![0]) return out.copy(HEAT[0]![1]);
  for (let i = 1; i < HEAT.length; i++) {
    const [a, b] = [HEAT[i - 1]!, HEAT[i]!];
    if (t <= b[0]) return out.lerpColors(a[1], b[1], (t - a[0]) / (b[0] - a[0]));
  }
  return out.copy(HEAT.at(-1)![1]);
}

/** Cracked salt, drawn once as cells that tile without a seam. */
function crackTexture(low: boolean): THREE.Texture {
  const size = 384;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  const image = c.createImageData(size, size);
  const random = (i: number) => Math.abs(Math.sin(i * 127.1) * 43758.5453) % 1;
  const seeds = Array.from({ length: 34 }, (_, i) => [random(i + 1) * size, random(i + 91) * size] as const);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let [near, next, owner] = [1e9, 1e9, 0];
      seeds.forEach(([sx, sy], i) => {
        const dx = Math.min(Math.abs(x - sx), size - Math.abs(x - sx));
        const dy = Math.min(Math.abs(y - sy), size - Math.abs(y - sy));
        const d = Math.hypot(dx, dy);
        if (d < near) [next, near, owner] = [near, d, i];
        else if (d < next) next = d;
      });
      const edge = next - near;
      const v = edge < 1.3 ? 214 : edge < 4 ? 255 : 244 + random(owner + 7) * 9;
      image.data.set(
        [v, v * (edge < 1.3 ? 0.92 : 0.995), v * (edge < 1.3 ? 0.88 : 0.985), 255],
        (y * size + x) * 4,
      );
    }
  c.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = low ? 1 : 4;
  if (low) texture.minFilter = THREE.LinearMipmapNearestFilter;
  return texture;
}

export class Ground {
  readonly group = new THREE.Group();
  private readonly colours: THREE.BufferAttribute;
  private readonly shown = TILES.map(() => SALT.clone());
  private readonly marks: Record<"hover" | "picked", THREE.LineLoop>;
  private readonly flatShadows: THREE.Mesh | null;

  constructor(low: boolean) {
    const map = crackTexture(low);
    const pan = new THREE.Mesh(
      new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: "#f6ead6", map }),
    );
    worldUv(pan.geometry, 5);
    pan.receiveShadow = true;
    const joints = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 4, 72).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: "#8a6f6c" }),
    );
    joints.position.y = 0.006;
    joints.receiveShadow = true;

    const position: number[] = [];
    const index: number[] = [];
    for (const t of TILES) {
      const first = position.length / 3;
      for (let i = 0; i <= ARC_STEPS; i++)
        for (const [r, side] of [
          [t.ring + JOINT, 0],
          [t.ring + 1 - JOINT, 1],
        ] as const) {
          const pad = JOINT / r;
          const a = t.from + pad + ((t.to - t.from - pad * 2) * i) / ARC_STEPS;
          position.push(Math.cos(a) * r, 0.014, Math.sin(a) * r);
          if (i > 0 && side === 1) {
            const n = first + i * 2;
            index.push(n - 2, n, n - 1, n - 1, n, n + 1);
          }
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    this.colours = new THREE.Float32BufferAttribute(new Float32Array(position.length), 3);
    geometry.setAttribute("color", this.colours);
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    worldUv(geometry, 2.4);
    const tiles = new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({ vertexColors: true, map, side: THREE.DoubleSide }),
    );
    // Both windings are drawn, but the light must always see the top.
    const normal = geometry.getAttribute("normal");
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
    tiles.receiveShadow = true;

    const line = (colour: string) => {
      const loop = new THREE.LineLoop(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ color: colour, depthTest: false, transparent: true }),
      );
      loop.visible = false;
      loop.renderOrder = 5;
      return loop;
    };
    this.marks = { hover: line("#ffffff"), picked: line("#ffcf4a") };
    this.flatShadows = low ? flatShadowMesh() : null;
    this.group.add(pan, joints, tiles, this.marks.hover, this.marks.picked);
    if (this.flatShadows) this.group.add(this.flatShadows);
  }

  mark(which: "hover" | "picked", tile: number | null): void {
    const loop = this.marks[which];
    loop.visible = tile !== null;
    if (tile === null || loop.userData.tile === tile) return;
    loop.userData.tile = tile;
    const t = TILES[tile]!;
    const arc = (r: number, from: number, to: number) =>
      Array.from({ length: 9 }, (_, i) => {
        const a = from + ((to - from) * i) / 8;
        return new THREE.Vector3(Math.cos(a) * r, 0.05, Math.sin(a) * r);
      });
    loop.geometry.dispose();
    loop.geometry = new THREE.BufferGeometry().setFromPoints([
      ...arc(t.ring + 0.03, t.from, t.to),
      ...arc(t.ring + 0.97, t.to, t.from),
    ]);
  }

  update(g: Game, heat: readonly number[], hour: number, ghost: Ghost | undefined, seconds: number): void {
    const wanted = new THREE.Color();
    const ease = 1 - Math.exp(-seconds * 5);
    const each = (ARC_STEPS + 1) * 2;
    for (const t of TILES) {
      if (t.dune !== null && !g.dunes[t.dune]!.open) wanted.copy(SALT);
      else heatColour(heat[t.id]!, wanted);
      const colour = this.shown[t.id]!.lerp(wanted, ease);
      for (let i = 0; i < each; i++) this.colours.setXYZ(t.id * each + i, colour.r, colour.g, colour.b);
    }
    this.colours.needsUpdate = true;
    if (this.flatShadows) castFlat(this.flatShadows, g, hour, ghost);
  }
}

export interface Ghost {
  tile: number;
  kind: BuildingKind;
}

function worldUv(geometry: THREE.BufferGeometry, metres: number): void {
  const p = geometry.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([p.getX(i) / metres, p.getZ(i) / metres], i * 2);
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

const MAX_FLAT = 100;
function flatShadowMesh(): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_FLAT * 12), 3));
  geometry.setIndex(
    Array.from({ length: MAX_FLAT }, (_, i) => [0, 1, 2, 0, 2, 3].map((n) => i * 4 + n)).flat(),
  );
  // Writing depth at one height means overlapping shadows never darken twice.
  const material = new THREE.MeshBasicMaterial({
    color: "#4a3a8c",
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthFunc: THREE.LessDepth,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
function castFlat(mesh: THREE.Mesh, g: Game, hour: number, ghost?: Ghost): void {
  const sun = sunAt(hour);
  const [ux, uz] = [-Math.cos(sun.azimuth), -Math.sin(sun.azimuth)];
  const p = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  const casters = [{ x: 0, y: 0, height: TOWER_HEIGHT, halfWidth: 1 }, ...blocksOf(g, ghost)].slice(
    0,
    MAX_FLAT,
  );
  casters.forEach((b, i) => {
    const w = b.halfWidth * 0.9;
    const length = b.height * sun.shadowPerHeight * shadowStretch(g);
    const [sx, sz] = [-uz * w, ux * w];
    p.setXYZ(i * 4, b.x + sx, 0.03, b.y + sz);
    p.setXYZ(i * 4 + 1, b.x - sx, 0.03, b.y - sz);
    p.setXYZ(i * 4 + 2, b.x - sx + ux * length, 0.03, b.y - sz + uz * length);
    p.setXYZ(i * 4 + 3, b.x + sx + ux * length, 0.03, b.y + sz + uz * length);
  });
  p.needsUpdate = true;
  mesh.geometry.setDrawRange(0, casters.length * 6);
}
