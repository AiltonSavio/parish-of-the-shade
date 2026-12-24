import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { BuildingKind } from "../sim/content.ts";
import { HOURS_PER_DAY, shelterAt, sunAt } from "../sim/climate.ts";
import { blocksOf, canStand, HUSK_HEALTH, targets, type Game } from "../sim/game.ts";
import { TILES, tileAt } from "../sim/grid.ts";
import { Folk } from "./folk.ts";
import { Ground, type Ghost } from "./ground.ts";
import { Crowd, instance, makeMaterials, type Materials, type ModelName, type Models } from "./models.ts";
import { Puffs } from "./puffs.ts";
import type { Quality } from "./quality.ts";

export interface Selection {
  hover: number | null;
  picked: number | null;
  placing: BuildingKind | null;
}

const LOW_HEIGHT = 360;
const DUST = [new THREE.Color("#dc9a5b"), new THREE.Color("#e8b478"), new THREE.Color("#c97f48")];
const STEAM = [new THREE.Color("#bfeae2"), new THREE.Color("#8fd8d0"), new THREE.Color("#e4f7f0")];
const SALT_DUST = new THREE.Color("#fff6e6");
const EMBER = new THREE.Color("#ef7a3a");
const PROPS: ModelName[] = ["jars", "lamp", "laundry", "bench", "jars", "cart", "lamp"];

const hash = (n: number) => Math.abs(Math.sin(n * 91.7) * 43758.5453) % 1;

interface Dune {
  dune: number;
  tile: number;
  size: number;
  x: number;
  z: number;
  /** How far down it was dug when last drawn. */
  shown: number;
}
const DUNE_TILES = TILES.filter((t) => t.dune !== null);
const DUNE_MODELS = ["dune_a", "dune_b", "dune_c"] as const;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 90);
  readonly controls: OrbitControls;
  private readonly scene = new THREE.Scene();
  private readonly materials: Materials;
  private readonly sun = new THREE.DirectionalLight("#fff0d2", 2.5);
  private readonly ground: Ground;
  private readonly folk: Folk;
  private readonly puffs: Puffs;
  private readonly streaks: THREE.InstancedMesh;
  private readonly town = new Map<number, { kind: BuildingKind; group: THREE.Group; age: number }>();
  private readonly dunes: Dune[] = [];
  private readonly duneCrowds: Crowd[];
  private readonly holder = new THREE.Object3D();
  private readonly husks = new Map<number, THREE.Group>();
  private readonly tower: THREE.Group;
  private ghost: { kind: BuildingKind; group: THREE.Group } | null = null;
  private preview: { key: string; heat: number[] } = { key: "", heat: [] };
  private readonly ray = new THREE.Raycaster();
  private steamDue = 0;
  private dustDue = 0;
  private mistDue = 0;
  private readonly low: boolean;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly models: Models,
    quality: Quality,
  ) {
    this.low = quality === "low";
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.low,
      powerPreference: "high-performance",
    });
    this.renderer.shadowMap.enabled = !this.low;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.materials = makeMaterials(quality);
    this.scene.background = new THREE.Color("#f3e2c6");
    this.scene.fog = new THREE.Fog("#f3e2c6", 30, 62);

    this.sun.castShadow = !this.low;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.bias = -0.0006;
    Object.assign(this.sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
    this.scene.add(this.sun, this.sun.target, new THREE.HemisphereLight("#cfc4ff", "#c9a7b5", 1.35));

    this.ground = new Ground(this.low);
    this.folk = new Folk(models, this.materials);
    this.puffs = new Puffs(this.low ? 70 : 320, this.low ? 1 : 3);
    this.streaks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.012, 0.028),
      new THREE.MeshBasicMaterial({ color: "#c98a52" }),
      this.low ? 24 : 60,
    );
    this.streaks.frustumCulled = false;
    this.tower = instance(models.tower, this.materials);
    this.scene.add(this.ground.group, this.folk.group, this.puffs.mesh, this.streaks, this.tower);
    this.duneCrowds = DUNE_MODELS.map(
      (name) => new Crowd(models[name], this.materials, DUNE_TILES.length, !this.low),
    );
    for (const crowd of this.duneCrowds) this.scene.add(...crowd.meshes);
    this.addScenery();

    this.camera.position.set(0, 13, 15.6);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.09,
      minDistance: 7,
      maxDistance: 30,
      minPolarAngle: 0.25,
      maxPolarAngle: 1.22,
      zoomToCursor: true,
    });
    this.controls.target.set(0, 0.5, 0.5);
    this.resize();
  }

  private addScenery(): void {
    const count = 13;
    for (const [kind, name] of (["rock_a", "rock_b"] as const).entries()) {
      const crowd = new Crowd(this.models[name], this.materials, count, !this.low);
      for (let n = 0; n < count; n++) {
        const i = n * 2 + kind;
        const a = (i / (count * 2)) * Math.PI * 2 + hash(i) * 0.2;
        const r = 9 + hash(i + 40) * 13;
        this.holder.position.set(Math.cos(a) * r, -0.05, Math.sin(a) * r);
        this.holder.rotation.set(0, hash(i + 9) * 6, 0);
        this.holder.scale.setScalar(0.5 + hash(i + 20) * 0.5 + (r > 14 ? 0.8 : 0));
        this.holder.updateMatrix();
        crowd.set(n, this.holder.matrix);
      }
      this.scene.add(...crowd.meshes);
    }
  }

  /** Clears what belongs to one parish, so a new one can start on the same stage. */
  reset(g: Game): void {
    for (const { group } of this.town.values()) this.scene.remove(group);
    for (const group of this.husks.values()) this.scene.remove(group);
    this.folk.reset();
    this.town.clear();
    this.husks.clear();
    this.dunes.length = 0;
    for (const t of DUNE_TILES) {
      const dune = {
        dune: t.dune!,
        tile: t.id,
        size: 0.85 + hash(t.id + 17) * 0.35,
        x: t.x + (hash(t.id) - 0.5) * 0.25,
        z: t.y + (hash(t.id + 5) - 0.5) * 0.25,
        shown: 0,
      };
      this.dunes.push(dune);
      this.placeDune(dune, g.dunes[dune.dune]!.open ? 1 : 0);
    }
  }

  /** `dug` runs from 0 to 1, and an opened dune is gone. */
  private placeDune(d: Dune, dug: number): void {
    d.shown = dug;
    const size = dug >= 1 ? 0 : d.size;
    this.holder.position.set(d.x, 0, d.z);
    this.holder.rotation.set(0, hash(d.tile + 11) * 6, 0);
    this.holder.scale.set(size, size * (1 - dug * 0.75), size);
    this.holder.updateMatrix();
    this.duneCrowds.forEach((crowd, i) => {
      if (d.tile % DUNE_MODELS.length !== i) this.holder.matrix.makeScale(0, 0, 0);
      else this.holder.updateMatrix();
      crowd.set(this.dunes.indexOf(d), this.holder.matrix);
    });
  }

  resize(): void {
    const [w, h] = [innerWidth, innerHeight];
    if (this.low) this.renderer.setPixelRatio(Math.min(1, LOW_HEIGHT / h));
    else this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Keep the whole parish in frame on narrow windows.
    this.camera.fov = w / h > 1.5 ? 30 : Math.min(60, 45 / (w / h));
    this.camera.updateProjectionMatrix();
  }

  tileUnder(px: number, py: number, buildingsToo: boolean): number | null {
    this.ray.setFromCamera(
      new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2),
      this.camera,
    );
    if (buildingsToo) {
      const box = new THREE.Box3();
      const hit = new THREE.Vector3();
      let best: [number, number] | null = null;
      for (const [id, { group }] of this.town) {
        const reached = this.ray.ray.intersectBox(box.setFromObject(group.children[0]!), hit);
        const d = reached ? reached.distanceTo(this.camera.position) : Infinity;
        if (d < (best?.[0] ?? Infinity)) best = [d, id];
      }
      if (best) return best[1];
    }
    const at = this.ray.ray.intersectPlane(
      new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
      new THREE.Vector3(),
    );
    return at ? (tileAt(at.x, at.z)?.id ?? null) : null;
  }

  /** `hour` runs smoothly between the rules' whole hours, so shadows glide. */
  update(g: Game, select: Selection, hour: number, now: number, seconds: number, speed: number): void {
    const sun = sunAt(hour);
    this.sun.position
      .set(
        Math.cos(sun.azimuth) * Math.cos(sun.elevation),
        Math.sin(sun.elevation),
        Math.sin(sun.azimuth) * Math.cos(sun.elevation),
      )
      .multiplyScalar(28);
    this.sun.color.set("#ffc890").lerp(new THREE.Color("#fff6e2"), Math.sin(sun.elevation));

    const ghost: Ghost | undefined =
      select.placing && select.hover !== null && canStand(g, select.hover)
        ? { tile: select.hover, kind: select.placing }
        : undefined;
    this.placeGhost(ghost);
    if (ghost) {
      const key = `${g.hour}|${ghost.tile}|${ghost.kind}`;
      if (key !== this.preview.key) this.preview = { key, heat: targets(g, ghost) };
    }
    this.ground.update(g, ghost ? this.preview.heat : g.temperature, hour, ghost, seconds);
    this.ground.mark("hover", select.hover);
    this.ground.mark("picked", select.picked);
    this.raise(g, seconds, now);
    this.crust(g, seconds);
    this.crawl(g, now, seconds, speed);
    this.folk.update(g, now, seconds, speed);
    this.weather(g, now, seconds);
    this.puffs.update(seconds);
    this.controls.update();
    this.controls.target.clampLength(0, 5);
    this.renderer.render(this.scene, this.camera);
  }

  private modelFor(kind: BuildingKind, tile: number): ModelName {
    return kind === "dormitory" && tile % 2 ? "dormitory_b" : kind;
  }

  private placeGhost(ghost: Ghost | undefined): void {
    if (this.ghost && this.ghost.kind !== ghost?.kind) {
      this.scene.remove(this.ghost.group);
      this.ghost = null;
    }
    if (!ghost) return;
    this.ghost ??= {
      kind: ghost.kind,
      group: instance(this.models[ghost.kind], this.materials, this.materials.ghost),
    };
    const t = TILES[ghost.tile]!;
    this.ghost.group.position.set(t.x, 0.02, t.y);
    this.scene.add(this.ghost.group);
  }

  private raise(g: Game, seconds: number, now: number): void {
    for (const [id, b] of this.town)
      if (g.buildings[id]?.kind !== b.kind) {
        this.scene.remove(b.group);
        this.town.delete(id);
        this.puffs.burst(TILES[id]!.x, TILES[id]!.y, SALT_DUST, 12);
      }
    for (const [key, b] of Object.entries(g.buildings)) {
      const id = Number(key);
      let shown = this.town.get(id);
      if (!shown) {
        const t = TILES[id]!;
        const group = instance(this.models[this.modelFor(b.kind, id)], this.materials);
        group.position.set(t.x, 0.01, t.y);
        group.rotation.y = (hash(id) - 0.5) * 0.35;
        const prop = instance(this.models[PROPS[id % PROPS.length]!], this.materials);
        const side = hash(id + 3) > 0.5 ? 1 : -1;
        prop.position.set(side * 0.52, 0, 0.3);
        prop.scale.setScalar(0.8);
        if (b.kind !== "duct" && b.kind !== "screen") group.add(prop);
        this.scene.add(group);
        shown = { kind: b.kind, group, age: 0 };
        this.town.set(id, shown);
        this.puffs.burst(t.x, t.y, SALT_DUST, 9, 0.8);
      }
      shown.age += seconds;
      const k = Math.min(1, shown.age / 0.55);
      const spring = 1 + Math.sin(k * Math.PI * 2.5) * (1 - k) * 0.35;
      const shake = b.damage > 0 && g.husks.length ? Math.sin(now / 40) * 0.02 : 0;
      shown.group.scale.set(2 - spring, Math.max(0.05, k < 0.25 ? k * 4 : spring), 2 - spring);
      shown.group.rotation.z = shake + (b.damage > 0 ? 0.04 : 0);
    }
  }

  private crust(g: Game, seconds: number): void {
    for (const d of this.dunes) {
      const { open, dug } = g.dunes[d.dune]!;
      const now = open ? 1 : Math.min(0.99, dug);
      if (now !== d.shown) {
        if (open) this.puffs.burst(d.x, d.z, SALT_DUST, 14, 1.3);
        this.placeDune(d, now);
      }
      if (g.digging === d.dune && Math.random() < seconds * 0.7)
        this.puffs.burst(d.x * 0.93, d.z * 0.93, SALT_DUST, 2, 0.6);
    }
  }

  private crawl(g: Game, now: number, seconds: number, speed: number): void {
    const alive = new Set(g.husks.map((h) => h.id));
    for (const [id, group] of this.husks)
      if (!alive.has(id)) {
        this.puffs.burst(group.position.x, group.position.z, EMBER, 6);
        this.puffs.burst(group.position.x, group.position.z, SALT_DUST, 12);
        this.scene.remove(group);
        this.husks.delete(id);
      }
    for (const h of g.husks) {
      let group = this.husks.get(h.id);
      if (!group) {
        group = instance(this.models.husk, this.materials);
        group.position.set(h.x, 0, h.y);
        this.husks.set(h.id, group);
        this.scene.add(group);
        this.puffs.burst(h.x, h.y, SALT_DUST, 14);
      }
      const ease = 1 - Math.exp(-seconds * 1.6 * Math.max(1, speed));
      group.position.x += (h.x - group.position.x) * ease;
      group.position.z += (h.y - group.position.z) * ease;
      group.rotation.y = Math.atan2(-h.x, -h.y);
      group.scale.setScalar(0.75 + 0.4 * Math.max(0, h.health / HUSK_HEALTH));
      group.children.forEach((part, i) => {
        if (part.name.startsWith("leg")) part.rotation.x = speed ? Math.sin(now / 90 + i * 2.1) * 0.45 : 0;
        if (part.name === "head") part.rotation.y = Math.sin(now / 400) * 0.25;
      });
    }
  }

  private weather(g: Game, now: number, seconds: number): void {
    const random = (n: number) => (Math.random() - 0.5) * n;
    const flowing = g.seizedFor === 0 && g.water > 0 && g.pressure > 0;
    this.tower.rotation.z = g.fullBore ? Math.sin(now / 35) * 0.008 : 0;
    this.steamDue -= seconds * (flowing ? 2 + g.pressure * 2 + (g.fullBore ? 14 : 0) : 0);
    const { from, strength } = g.gales[0]!;
    const [dx, dz] = [-Math.cos(from), -Math.sin(from)];
    while (this.steamDue < 0) {
      this.steamDue += this.low ? 2 : 1;
      this.puffs.add(
        new THREE.Vector3(random(0.7), 3.45, random(0.7)),
        new THREE.Vector3(dx * 0.35 + random(0.2), 0.8, dz * 0.35 + random(0.2)),
        0.22 + Math.random() * 0.24,
        2.6,
        STEAM[Math.floor(Math.random() * 3)]!,
      );
    }
    this.mistDue -= seconds * (flowing ? 1.5 + g.pressure * 2 + (g.fullBore ? 10 : 0) : 0);
    while (this.mistDue < 0) {
      this.mistDue += this.low ? 3 : 1;
      const a = Math.random() * Math.PI * 2;
      const [x, z] = [Math.cos(a), Math.sin(a)];
      this.puffs.add(
        new THREE.Vector3(x * 1.05, 0.03, z * 1.05),
        new THREE.Vector3(x * 0.4, 0.01, z * 0.4),
        0.12 + Math.random() * 0.13,
        2.2,
        STEAM[Math.floor(Math.random() * 3)]!,
        0.4,
      );
    }
    this.dustDue -= seconds * strength * 0.3;
    while (this.dustDue < 0) {
      this.dustDue += this.low ? 3 : 1;
      const side = random(15);
      const depth = 7.4 + Math.random() * 1.6;
      const [x, z] = [-dx * depth - dz * side, -dz * depth + dx * side];
      // Each bank is a tall middle with smaller lobes, so it reads as one rolling cloud.
      for (let lobe = 0; lobe < 5; lobe++) {
        const size = lobe ? 0.16 + Math.random() * 0.2 : 0.42 + Math.random() * 0.16;
        this.puffs.add(
          new THREE.Vector3(x + (lobe ? random(1.3) : 0), 0.05, z + (lobe ? random(1.3) : 0)),
          new THREE.Vector3(dx * strength * 0.13, 0.02, dz * strength * 0.13),
          size,
          1.9 + Math.random() * 0.5,
          DUST[lobe % 3]!,
          0.6,
        );
      }
    }

    const blocks = blocksOf(g);
    const holder = this.holder;
    for (let i = 0; i < this.streaks.instanceMatrix.count; i++) {
      const side = hash(i + 1) * 12 - 6;
      const along = (((now / 1000) * strength * 0.42 + hash(i + 50) * 16) % 16) - 8;
      const [x, z] = [dx * along - dz * side, dz * along + dx * side];
      const inside = Math.hypot(x, z) < 6.2;
      // A streak dies where the rules say the gale is stopped.
      const blocked = inside && shelterAt({ x, y: z }, from, blocks) > 0.5;
      holder.position.set(x, 0.25 + hash(i + 80) * 0.8, z);
      holder.rotation.set(0, -Math.atan2(dz, dx), 0);
      holder.scale.setScalar(blocked ? 0 : 0.5 + hash(i + 30) * 0.5);
      holder.updateMatrix();
      this.streaks.setMatrixAt(i, holder.matrix);
    }
    this.streaks.instanceMatrix.needsUpdate = true;
  }
}
export const dayHour = (g: Game, fraction: number): number => (g.hour + fraction) % HOURS_PER_DAY;
