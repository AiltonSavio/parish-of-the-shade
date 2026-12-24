import * as THREE from "three";
import { HOURS_PER_DAY, shadeAt } from "../sim/climate.ts";
import { blocksOf, diggers, shadowStretch, type Game } from "../sim/game.ts";
import { TILES, tileAt } from "../sim/grid.ts";
import type { Materials, Models, Part } from "./models.ts";

const MAX = 90;
const WALK = 0.75;
const ROBES = ["#7f4b8f", "#2f7f86", "#a8433a", "#c08a3e", "#5a628f", "#6d7f4a"].map(
  (c) => new THREE.Color(c),
);

type Job = "rest" | "carry" | "work" | "dig" | "sick";
interface Walker {
  id: number;
  x: number;
  z: number;
  facing: number;
  path: { x: number; z: number }[];
  goal: string;
  job: Job;
  home: boolean;
  wait: number;
  moving: boolean;
}

export class Folk {
  readonly group = new THREE.Group();
  private readonly walkers = new Map<number, Walker>();
  private readonly parts: { part: Part; meshes: THREE.InstancedMesh[] }[];
  private fresh = true;
  private readonly body = new THREE.Object3D();
  private readonly limb = new THREE.Object3D();
  private readonly matrix = new THREE.Matrix4();

  constructor(models: Models, materials: Materials) {
    const make = (part: Part) => {
      const meshes = [part.geometry, part.hull].map((geometry, i) => {
        const mesh = new THREE.InstancedMesh(geometry, i ? materials.ink : materials.paint, MAX);
        mesh.frustumCulled = false;
        mesh.castShadow = i === 0;
        mesh.count = 0;
        this.group.add(mesh);
        return mesh;
      });
      return { part, meshes };
    };
    this.parts = [
      ...models.parishioner.map(make),
      ...models.digger_pick.map((p) => make({ ...p, name: "pick" })),
      ...models.water_yoke.map((p) => make({ ...p, name: "yoke" })),
    ];
    const body = this.parts.find((p) => p.part.name === "body")!.meshes[0]!;
    body.setColorAt(0, ROBES[0]!);
  }

  /** Forgets everyone. The next people drawn start beside the Tower instead of walking in. */
  reset(): void {
    this.walkers.clear();
    this.fresh = true;
  }

  update(g: Game, now: number, seconds: number, speed: number): void {
    this.assign(g);
    const counts = new Map(this.parts.map((p) => [p, 0]));
    for (const w of this.walkers.values()) {
      if (speed > 0) this.walk(w, g, seconds * Math.min(speed, 2.2));
      else w.moving = false;
      this.pose(w, now, speed > 0, counts);
    }
    for (const [p, n] of counts)
      for (const mesh of p.meshes) {
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
  }

  /** Hands the rules' head counts to actual people, keeping everyone in the same job when possible. */
  private assign(g: Game): void {
    const alive = new Set(g.roster.map((p) => p.id));
    for (const id of this.walkers.keys()) if (!alive.has(id)) this.walkers.delete(id);
    const posts: { goal: string; job: Job; x: number; z: number }[] = [];
    if (g.digging !== null) {
      const face = TILES.filter((t) => t.dune === g.digging && t.ring === Math.min(...ringsOf(g.digging!)));
      for (let i = 0; i < diggers(g); i++) {
        const t = face[i % face.length]!;
        const reach = (t.ring - 0.12) / (t.ring + 0.5);
        posts.push({ goal: `dig${g.digging}:${i}`, job: "dig", x: t.x * reach, z: t.y * reach });
      }
    }
    for (const [id, b] of Object.entries(g.buildings)) {
      const t = TILES[Number(id)]!;
      for (let i = 0; i < b.staff; i++)
        posts.push({ goal: `at${id}:${i}`, job: "work", x: t.x - 0.3 + i * 0.3, z: t.y + 0.52 });
    }
    const wanted = new Map(posts.map((p) => [p.goal, p]));
    const free: Walker[] = [];
    for (const person of g.roster) {
      let w = this.walkers.get(person.id);
      if (!w) {
        const angle = person.id * 2.4;
        const r = this.fresh ? 1.4 + (person.id % 3) * 0.7 : 5.6;
        w = {
          id: person.id,
          x: Math.cos(angle) * r,
          z: Math.sin(angle) * r,
          facing: 0,
          path: [],
          goal: "",
          job: "rest",
          home: false,
          wait: 0,
          moving: false,
        };
        this.walkers.set(person.id, w);
      }
      if (person.sick) {
        if (w.job !== "sick") Object.assign(w, { job: "sick", goal: "sick", path: [] });
        continue;
      }
      const post = w.job !== "sick" ? wanted.get(w.goal) : undefined;
      if (post) wanted.delete(w.goal);
      else {
        if (w.job !== "rest" && w.job !== "carry") Object.assign(w, { job: "rest", goal: "", path: [] });
        free.push(w);
      }
    }
    this.fresh = false;
    for (const post of wanted.values()) {
      const w = free.shift();
      if (!w) break;
      w.job = post.job;
      w.goal = post.goal;
      w.path = [...route(g, w, post.x, post.z), { x: post.x, z: post.z }];
    }
  }

  private walk(w: Walker, g: Game, seconds: number): void {
    const next = w.path[0];
    w.moving = !!next && w.job !== "sick";
    if (next && w.moving) {
      const [dx, dz] = [next.x - w.x, next.z - w.z];
      const distance = Math.hypot(dx, dz);
      const stride = WALK * seconds;
      const turn = Math.atan2(dx, dz) - w.facing;
      w.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, seconds * 9);
      if (distance <= stride) {
        Object.assign(w, next);
        w.path.shift();
      } else {
        w.x += (dx / distance) * stride;
        w.z += (dz / distance) * stride;
      }
      return;
    }
    if (w.job === "work") w.facing = Math.PI;
    if (w.job === "dig") w.facing = Math.atan2(w.x, w.z);
    if (w.job !== "rest" && w.job !== "carry") return;
    if ((w.wait -= seconds) > 0) return;
    this.wander(w, g);
  }

  /** People with nothing to do fetch water from the Tower, or look for somewhere shaded to stand. */
  private wander(w: Walker, g: Game): void {
    const open = TILES.filter((t) => !g.buildings[t.id] && (t.dune === null || g.dunes[t.dune]!.open));
    if (open.length === 0) return;
    const spin = (n: number) => Math.abs(Math.sin(w.id * 12.9 + g.hour * 3.7 + n * 78.2) * 43758.5) % 1;
    w.wait = 1.5 + spin(1) * 4;
    let choices = open;
    if (w.job === "carry") {
      w.home = !w.home;
      choices = open.filter((t) => (w.home ? t.ring === 1 : t.ring > 1 && t.ring <= 3));
      if (spin(2) < 0.25) w.job = "rest";
    } else if (w.id % 3 === 0 && spin(3) < 0.7) w.job = "carry";
    else {
      const blocks = blocksOf(g);
      const near = [...open]
        .sort((a, b) => Math.hypot(a.x - w.x, a.y - w.z) - Math.hypot(b.x - w.x, b.y - w.z))
        .slice(0, 18);
      const shaded = near.filter((t) => shadeAt(t, g.hour % HOURS_PER_DAY, blocks, shadowStretch(g)) > 0.6);
      choices = shaded.length ? shaded : near;
    }
    const t = choices[Math.floor(spin(4) * choices.length)] ?? open[0]!;
    const goal = { x: t.x + (spin(5) - 0.5) * 0.5, z: t.y + (spin(6) - 0.5) * 0.5 };
    w.path = [...route(g, w, goal.x, goal.z), goal];
  }

  private pose(
    w: Walker,
    now: number,
    live: boolean,
    counts: Map<(typeof this.parts)[number], number>,
  ): void {
    const t = now / 1000 + w.id * 1.7;
    const step = w.moving ? Math.sin(t * 9) : 0;
    const busy = live && !w.moving && (w.job === "work" || w.job === "dig");
    const swing = busy ? Math.max(0, Math.sin(t * (w.job === "dig" ? 5 : 4))) : 0;
    const b = this.body;
    b.position.set(w.x, 0.015 + (w.moving ? Math.abs(step) * 0.035 : 0), w.z);
    b.rotation.set(
      busy ? 0.08 + swing * 0.12 : 0,
      w.facing,
      w.moving ? step * 0.07 : Math.sin(t * 1.6) * 0.025,
    );
    b.scale.set(1, 1 + (w.moving ? 0 : Math.sin(t * 2.2) * 0.018), 1);
    if (w.job === "sick") {
      b.rotation.set(-Math.PI / 2, w.facing, 0, "YXZ");
      b.position.y = 0.09;
    } else b.rotation.order = "YXZ";
    b.updateMatrix();
    const carrying = w.job === "carry" && !w.home;
    for (const p of this.parts) {
      const name = p.part.name;
      if (name === "pick" && w.job !== "dig") continue;
      if (name === "yoke" && !carrying) continue;
      const l = this.limb;
      l.position.copy(p.part.joint);
      l.rotation.set(0, 0, 0);
      if (name === "leg_l") l.rotation.x = step * 0.7;
      if (name === "leg_r") l.rotation.x = -step * 0.7;
      if (name === "arm_l") l.rotation.x = carrying ? -2.4 : -step * 0.6;
      if (name === "arm_r" || name === "pick")
        l.rotation.x = carrying ? -2.4 : busy ? -2.3 + swing * 1.7 : step * 0.6;
      if (name === "head") l.rotation.set(busy ? 0.15 : 0, w.moving ? 0 : Math.sin(t * 0.7) * 0.35, 0);
      if (name === "pick") {
        const hand = this.parts.find((q) => q.part.name === "arm_r")!.part.joint;
        l.position.copy(hand).add(new THREE.Vector3(0, -0.12, 0).applyEuler(l.rotation));
      }
      if (name === "yoke") l.position.set(0, 0.27, -0.03);
      l.updateMatrix();
      this.matrix.multiplyMatrices(b.matrix, l.matrix);
      const n = counts.get(p)!;
      if (n >= MAX) continue;
      for (const mesh of p.meshes) mesh.setMatrixAt(n, this.matrix);
      if (name === "body") p.meshes[0]!.setColorAt(n, ROBES[w.id % ROBES.length]!);
      counts.set(p, n + 1);
    }
  }
}

const ringsOf = (dune: number) => TILES.filter((t) => t.dune === dune).map((t) => t.ring);

/** The shortest way over tiles with no building on them, as tile centres. */
function route(g: Game, from: { x: number; z: number }, x: number, z: number): { x: number; z: number }[] {
  const start = tileAt(from.x, from.z);
  const end = tileAt(x, z);
  if (!start || !end || start === end) return [];
  const came = new Map<number, number>([[start.id, -1]]);
  const queue = [start.id];
  for (let i = 0; i < queue.length && !came.has(end.id); i++)
    for (const n of TILES[queue[i]!]!.neighbours)
      if (!came.has(n) && (n === end.id || !g.buildings[n])) {
        came.set(n, queue[i]!);
        queue.push(n);
      }
  const path: { x: number; z: number }[] = [];
  for (let id = came.get(end.id) ?? -1; id !== -1 && id !== start.id; id = came.get(id)!)
    path.unshift({ x: TILES[id]!.x, z: TILES[id]!.y });
  return path;
}
