import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Quality } from "./quality.ts";

export interface Part {
  name: string;
  geometry: THREE.BufferGeometry;
  hull: THREE.BufferGeometry;
  joint: THREE.Vector3;
}
export type Model = Part[];

export const MODEL_NAMES = [
  "tower",
  "dormitory",
  "dormitory_b",
  "screen",
  "brickworks",
  "garden",
  "duct",
  "chapel",
  "cistern",
  "infirmary",
  "lookout",
  "parishioner",
  "digger_pick",
  "water_yoke",
  "husk",
  "dune_a",
  "dune_b",
  "dune_c",
  "rock_a",
  "rock_b",
  "jars",
  "lamp",
  "laundry",
  "bench",
  "cart",
] as const;
export type ModelName = (typeof MODEL_NAMES)[number];
export type Models = Record<ModelName, Model>;

export async function loadModels(quality: Quality, progress: (done: number) => void): Promise<Models> {
  const loader = new GLTFLoader();
  let done = 0;
  const entries = await Promise.all(
    MODEL_NAMES.map(async (name) => {
      const { scene } = await loader.loadAsync(`models/${quality === "low" ? "low/" : ""}${name}.glb`);
      progress(++done / MODEL_NAMES.length);
      return [name, readParts(scene)] as const;
    }),
  );
  return Object.fromEntries(entries) as Models;
}

function readParts(scene: THREE.Object3D): Model {
  const parts: Model = [];
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const joint = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
    const geometry = (node.geometry as THREE.BufferGeometry).clone();
    geometry.applyMatrix4(node.matrixWorld.clone().setPosition(0, 0, 0));
    parts.push({ name: node.name, geometry, hull: hullOf(geometry), joint });
  });
  return parts;
}

/** The ink outline needs one shared normal per corner, or hard edges would split open. */
function hullOf(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number) =>
    [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 2000)).join();
  for (let i = 0; i < position.count; i++) {
    const sum = sums.get(key(i)) ?? new THREE.Vector3();
    sums.set(key(i), sum.add(new THREE.Vector3().fromBufferAttribute(normal, i)));
  }
  const smooth = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++)
    sums
      .get(key(i))!
      .clone()
      .normalize()
      .toArray(smooth, i * 3);
  const hull = new THREE.BufferGeometry();
  hull.setAttribute("position", position);
  hull.setAttribute("normal", new THREE.BufferAttribute(smooth, 3));
  hull.setIndex(geometry.getIndex());
  return hull;
}

export interface Materials {
  paint: THREE.Material;
  ghost: THREE.Material;
  ink: THREE.Material;
}

export function makeMaterials(quality: Quality): Materials {
  const steps = new THREE.DataTexture(new Uint8Array([70, 185, 255]), 3, 1, THREE.RedFormat);
  steps.needsUpdate = true;
  const ink = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      width: { value: quality === "low" ? 0.0013 : 0.0011 },
      ink: { value: new THREE.Color("#2a1f2d") },
    },
    vertexShader: `
      uniform float width;
      void main() {
        mat4 place = modelViewMatrix;
        #ifdef USE_INSTANCING
          place = modelViewMatrix * instanceMatrix;
        #endif
        vec4 seen = place * vec4(position, 1.0);
        seen.xyz += normalize(mat3(place) * normal) * width * -seen.z;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return {
    paint:
      quality === "low"
        ? new THREE.MeshLambertMaterial({ vertexColors: true })
        : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps }),
    ghost: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.7 }),
    ink,
  };
}

export function instance(model: Model, materials: Materials, paint = materials.paint): THREE.Group {
  const group = new THREE.Group();
  for (const part of model) {
    const mesh = new THREE.Mesh(part.geometry, paint);
    mesh.name = part.name;
    mesh.position.copy(part.joint);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.add(new THREE.Mesh(part.hull, materials.ink));
    group.add(mesh);
  }
  return group;
}

/** Many copies of one model in two draw calls: the paint and its ink. */
export class Crowd {
  readonly meshes: THREE.InstancedMesh[];
  constructor(model: Model, materials: Materials, count: number, inked: boolean) {
    this.meshes = model.flatMap((part) =>
      (inked ? [part.geometry, part.hull] : [part.geometry]).map((geometry, i) => {
        const mesh = new THREE.InstancedMesh(geometry, i ? materials.ink : materials.paint, count);
        mesh.castShadow = mesh.receiveShadow = i === 0;
        mesh.frustumCulled = false;
        return mesh;
      }),
    );
  }
  set(index: number, matrix: THREE.Matrix4): void {
    for (const mesh of this.meshes) {
      mesh.setMatrixAt(index, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
