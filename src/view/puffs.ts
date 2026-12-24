import * as THREE from "three";

interface Puff {
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  size: number;
  age: number;
  life: number;
  colour: THREE.Color;
  /** Height against width; low clouds hug the ground. */
  squash: number;
}

/** Solid cartoon puffs for steam, dust and rubble. They swell and shrink instead of fading. */
export class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private readonly live: Puff[] = [];
  private readonly holder = new THREE.Object3D();

  constructor(
    private readonly max: number,
    detail: number,
  ) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, detail),
      new THREE.MeshLambertMaterial({ emissive: "#ffffff", emissiveIntensity: 0.12 }),
      max,
    );
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  add(
    at: THREE.Vector3,
    velocity: THREE.Vector3,
    size: number,
    life: number,
    colour: THREE.Color,
    squash = 1,
  ): void {
    if (this.live.length < this.max) this.live.push({ at, velocity, size, age: 0, life, colour, squash });
  }

  burst(x: number, z: number, colour: THREE.Color, count: number, force = 1): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a), 0.8 + Math.random(), Math.sin(a)).multiplyScalar(force);
      this.add(
        new THREE.Vector3(x + Math.cos(a) * 0.3, 0.15, z + Math.sin(a) * 0.3),
        v,
        0.1 + Math.random() * 0.14,
        0.9,
        colour,
      );
    }
  }

  update(seconds: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i]!;
      p.age += seconds;
      if (p.age >= p.life) this.live.splice(i, 1);
      else p.at.addScaledVector(p.velocity, seconds);
    }
    this.live.forEach((p, i) => {
      const k = p.age / p.life;
      this.holder.position.copy(p.at);
      const size = p.size * Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88)) * (0.7 + k * 0.6);
      this.holder.scale.set(size, size * p.squash, size);
      this.holder.updateMatrix();
      this.mesh.setMatrixAt(i, this.holder.matrix);
      this.mesh.setColorAt(i, p.colour);
    });
    this.mesh.count = this.live.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
