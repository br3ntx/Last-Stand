// Every character and prop is built here from simple shapes, then melted into one mesh.
// One mesh per character type is what lets a phone draw a crowd of 150.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creaseShading, SURFACES, type SurfaceName } from './surface.ts';

export const COLORS = {
  orange: '#ff7a1c',
  white: '#f6f8ff',
  dark: '#262b45',
  lime: '#a6ff3d',
  plum: '#2a1a45',
  skin: '#e8dcf7',
  eye: '#f6ff4d',
  steel: '#b9c2d6',
  red: '#ff4a3d',
  gold: '#ffc21a',
};
/** What each color is usually made of. Anything not listed uses the model's fallback. */
const USUAL: Record<string, SurfaceName> = {
  [COLORS.orange]: 'cloth',
  [COLORS.white]: 'paint',
  [COLORS.dark]: 'rubber',
  [COLORS.lime]: 'paint',
  [COLORS.plum]: 'matte',
  [COLORS.eye]: 'glow',
  [COLORS.steel]: 'metal',
  [COLORS.red]: 'paint',
  [COLORS.gold]: 'metal',
  '#0f3a4c': 'glass',
  '#d8fbff': 'wet',
  '#ff5c7a': 'wet',
  '#3f7480': 'cloth',
  '#6a3f57': 'cloth',
  '#3d4a78': 'cloth',
  '#f0b429': 'cloth',
  '#ffe06b': 'metal',
  '#fffbe8': 'bone',
  '#ffffff': 'bone',
};
/** Parts painted with this take a different color on each monster. */
const TINT = 'tint';
const PI = Math.PI;

type Geo = THREE.BufferGeometry;
const geoCache = new Map<string, Geo>();
function cached(key: string, make: () => Geo): Geo {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
}
/** Below 1, round shapes get fewer sides. Used for characters that are only ever drawn small. */
let roundness = 1;
function coarser<T>(amount: number, make: () => T): T {
  roundness = amount;
  const made = make();
  roundness = 1;
  return made;
}
const sides = (n: number) => Math.max(5, Math.round(n * roundness));
export const ball = (r: number, n = 12, seg = sides(n)) =>
  cached(`b${r},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)));
export const tube = (top: number, bottom: number, h: number, n = 12, seg = sides(n)) =>
  cached(`t${top},${bottom},${h},${seg}`, () => new THREE.CylinderGeometry(top, bottom, h, seg));
export const box = (w: number, h: number, d: number) => cached(`x${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const pill = (r: number, len: number, n = 10, seg = sides(n)) =>
  cached(`p${r},${len},${seg}`, () => new THREE.CapsuleGeometry(r, len, roundness < 1 ? 2 : 3, seg));
export const ring = (r: number, thick: number, n = 18, arc = PI * 2, seg = sides(n)) =>
  cached(`r${r},${thick},${seg},${arc}`, () => new THREE.TorusGeometry(r, thick, sides(6), seg, arc));
export const lathe = (points: [number, number][], seg = 16) =>
  new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides(seg));

const materials = new Map<string, THREE.MeshBasicMaterial>();
function paint(color: string): THREE.MeshBasicMaterial {
  let m = materials.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: color === TINT ? '#ffffff' : color });
    m.name = color;
    materials.set(color, m);
  }
  return m;
}

export type Vec3 = [number, number, number];
/** Says what a part is made of, overriding the usual surface for its color. */
export function of<T extends THREE.Object3D>(surface: SurfaceName, part: T): T {
  part.userData.surface = surface;
  return part;
}
export function add(parent: THREE.Object3D, geo: Geo, color: string, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0], size: Vec3 = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geo, paint(color));
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}
export function group(parent?: THREE.Object3D, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.set(...at);
  g.rotation.set(...turn);
  parent?.add(g);
  return g;
}
/** A limb that hangs down from a joint. `leg` makes it swing while walking (1 or -1). */
function limb(parent: THREE.Object3D, r: number, len: number, color: string, at: Vec3, turn: Vec3 = [0, 0, 0], leg = 0) {
  const g = group(parent, at, turn);
  g.userData.leg = leg;
  add(g, pill(r, len, 8), color, [0, -len / 2, 0]);
  return g;
}

/**
 * Puts the highest triangles first. The camera looks down, so heads get drawn before the bodies under them,
 * and the graphics chip can skip everything that turns out to be hidden.
 */
function topFirst(geometry: Geo): void {
  const index = geometry.index!;
  const y = geometry.attributes.position;
  const old = index.array.slice();
  const triangles = Array.from({ length: old.length / 3 }, (_, i) => i);
  const height = triangles.map((i) => y.getY(old[i * 3]) + y.getY(old[i * 3 + 1]) + y.getY(old[i * 3 + 2]));
  triangles.sort((a, b) => height[b] - height[a]);
  triangles.forEach((t, i) => {
    for (let k = 0; k < 3; k++) index.array[i * 3 + k] = old[t * 3 + k];
  });
}

export interface BakeOptions {
  /** Surface for colors that are not in the usual list. */
  fallback?: SurfaceName;
  /** Surfaces for this model's own colors. */
  surfaces?: Record<string, SurfaceName>;
  /** Darken creases. Slow for very large models, so the scenery skips it. */
  creases?: boolean;
}

/** Melts a group into one mesh, with the color and surface stored per point. */
export function bake(root: THREE.Object3D, { fallback = 'skin', surfaces = {}, creases = true }: BakeOptions = {}): Geo {
  root.updateMatrixWorld(true);
  const parts: Geo[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    let leg = 0;
    let name: SurfaceName | undefined;
    for (let p: THREE.Object3D | null = o; p; p = p.parent) {
      if (p.userData.leg) leg = p.userData.leg;
      name ??= p.userData.surface;
    }
    const source = o.geometry as Geo;
    const g = source.index ? source.toNonIndexed() : source.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(o.matrixWorld);
    const count = g.attributes.position.count;
    const material = o.material as THREE.MeshBasicMaterial;
    const c = material.color;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    name ??= surfaces[material.name] ?? USUAL[material.name] ?? fallback;
    const surface = SURFACES[name];
    const part = new Float32Array(count * 4);
    const surf = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      part.set([leg, material.name === TINT ? 1 : 0, 1, name === 'glow' ? 1 : 0], i * 4);
      surf.set([surface.rough, surface.metal, surface.pattern + surface.amount, surface.scale], i * 4);
    }
    g.setAttribute('aPart', new THREE.BufferAttribute(part, 4));
    g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
    parts.push(g);
  });
  const merged = mergeVertices(mergeGeometries(parts), 1e-4);
  parts.forEach((g) => g.dispose());
  topFirst(merged);
  if (creases) creaseShading(merged).forEach((v, i) => merged.attributes.aPart.setZ(i, v));
  return merged;
}

// ---------------------------------------------------------------- soldiers

export function soldierModel(): Geo {
  const g = group();
  const { orange, dark, white, lime } = COLORS;
  for (const e of [-1, 1]) {
    const leg = limb(g, 0.2, 0.24, orange, [0.23 * e, 0.66, 0], [0, 0, 0], e);
    add(leg, box(0.38, 0.28, 0.56), dark, [0, -0.5, 0.07]);
    add(leg, box(0.42, 0.07, 0.6), '#151a2e', [0, -0.63, 0.07]);
    add(leg, tube(0.225, 0.215, 0.08, 10), dark, [0, -0.34, 0]);
    add(leg, box(0.24, 0.2, 0.1), dark, [0, -0.13, 0.17]);
  }
  add(g, pill(0.47, 0.34, 14), orange, [0, 1.1, 0]);
  add(g, tube(0.485, 0.485, 0.13, 14), white, [0, 0.98, 0]);
  add(g, box(0.36, 0.26, 0.12), white, [0, 1.26, 0.44]);
  add(g, tube(0.48, 0.48, 0.07, 14), dark, [0, 0.86, 0]);
  of('glow', add(g, box(0.09, 0.09, 0.04), lime, [-0.09, 1.28, 0.5]));
  add(g, box(0.14, 0.03, 0.03), dark, [0.08, 1.31, 0.5]);
  add(g, box(0.14, 0.03, 0.03), dark, [0.08, 1.25, 0.5]);
  // Straps that hold the tanks on, and the air hose.
  for (const e of [-1, 1]) add(g, ring(0.36, 0.045, 16), dark, [0.24 * e, 1.2, -0.06], [0, PI / 2, 0], [1.25, 1.05, 1.2]);
  add(g, ring(0.3, 0.05, 14), dark, [0.45, 1.5, -0.25], [0.3, PI / 2 - 0.4, 0]);
  // Collar where the helmet locks on.
  add(g, tube(0.36, 0.42, 0.12, 14), COLORS.steel, [0, 1.53, 0]);
  of('paint', add(g, ball(0.52, 20), orange, [0, 1.93, 0]));
  // Helmet details you see from behind: a seam, ear discs, a hatch with air slits and bolts.
  add(g, ring(0.515, 0.022, 28), '#b8490a', [0, 1.93, -0.06], [0, 0, 0]);
  for (const e of [-1, 1]) {
    add(g, tube(0.17, 0.19, 0.1, 14), dark, [0.5 * e, 1.9, -0.02], [0, 0, -e * (PI / 2)]);
    add(g, tube(0.09, 0.09, 0.05, 10), COLORS.steel, [0.56 * e, 1.9, -0.02], [0, 0, -e * (PI / 2)]);
  }
  for (const y of [0, 1, 2]) add(g, box(0.3 - y * 0.03, 0.035, 0.05), dark, [0, 2.06 + y * 0.085, -0.5 + y * 0.045], [-0.3 - y * 0.18, 0, 0]);
  add(g, ball(0.44, 16), '#0f3a4c', [0, 1.92, 0.17], [0, 0, 0], [0.96, 0.8, 0.92]);
  add(g, ring(0.4, 0.055), white, [0, 1.92, 0.33], [0, 0, 0], [1.02, 0.85, 1]);
  add(g, box(0.2, 0.07, 0.03), '#d8fbff', [-0.14, 2.06, 0.545], [-0.35, -0.3, 0.25]);
  add(g, box(0.12, 0.1, 0.82), white, [0, 2.42, -0.05]);
  for (const e of [-1, 1]) {
    add(g, pill(0.2, 0.52, 10), white, [0.23 * e, 1.24, -0.56]);
    add(g, tube(0.21, 0.21, 0.15, 10), lime, [0.23 * e, 1.36, -0.56]);
    add(g, tube(0.21, 0.21, 0.06, 10), dark, [0.23 * e, 1.02, -0.56]);
    add(g, tube(0.07, 0.09, 0.12, 6), COLORS.steel, [0.23 * e, 1.74, -0.56]);
    add(g, box(0.16, 0.05, 0.05), COLORS.red, [0.23 * e, 1.81, -0.56]);
  }
  add(g, box(0.3, 0.09, 0.1), dark, [0, 1.77, -0.56]);
  limb(g, 0.155, 0.4, orange, [0.5, 1.36, 0], [-1.1, 0, -0.1]);
  limb(g, 0.155, 0.46, orange, [-0.5, 1.36, 0], [-1.2, 0, 0.62]);
  add(g, ball(0.16, 8), dark, [0.52, 1.12, 0.5]);
  add(g, ball(0.16, 8), dark, [0, 1.1, 0.68]);
  gun(g, [0.34, 1.14, 0.7]);
  return bake(g);
}

function gun(parent: THREE.Object3D, at: Vec3, scale = 1) {
  const w = group(parent, at);
  w.scale.setScalar(scale);
  add(w, box(0.24, 0.27, 0.62), COLORS.white, [0, 0, -0.05]);
  add(w, tube(0.1, 0.1, 0.34, 8), COLORS.lime, [0, 0.22, -0.05], [PI / 2, 0, 0]);
  add(w, tube(0.075, 0.075, 0.4, 8), COLORS.dark, [0, 0.02, 0.42], [PI / 2, 0, 0]);
  add(w, tube(0.17, 0.09, 0.17, 10), COLORS.orange, [0, 0.02, 0.66], [PI / 2, 0, 0]);
  add(w, box(0.13, 0.3, 0.16), COLORS.dark, [0, -0.24, -0.12]);
}
export function gunModel(): Geo {
  const g = group();
  gun(g, [0, 0, 0], 2.3);
  return bake(g);
}

/** The same soldier with fewer triangles, for when there are sixty of them. */
export const crowdSoldierModel = (): Geo => coarser(0.6, soldierModel);
export const crowdWalkerModel = (): Geo => coarser(0.75, walkerModel);

// ---------------------------------------------------------------- mushrooms

export type Spot = [along: number, around: number, size: number];
export const SPOTS: Spot[] = [
  [0.35, 0.3, 0.17], [0.32, 1.5, 0.13], [0.4, 2.7, 0.18], [0.33, 4.0, 0.15], [0.38, 5.2, 0.17],
  [0.72, 0.9, 0.13], [0.7, 3.3, 0.14], [0.74, 5.0, 0.1],
];
export function domeShape(r: number, h: number): [number, number][] {
  const points: [number, number][] = [[r, 0], [r * 1.02, h * 0.12]];
  for (let i = 1; i <= 6; i++) {
    const t = (i / 6) * (PI / 2);
    points.push([r * Math.cos(t) + 0.001, h * 0.12 + h * 0.88 * Math.sin(t)]);
  }
  return points;
}
export function spikeShape(r: number, h: number): [number, number][] {
  const points: [number, number][] = [[r, 0], [r * 1.02, 0.08]];
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    points.push([r * (1 - t) ** 0.62 * (1 - 0.25 * t) + 0.001, 0.08 + h * t]);
  }
  return points;
}
export interface CapOptions { at?: Vec3; turn?: Vec3; scale?: number; spots?: Spot[]; spotColor?: string; spotScale?: number; seg?: number; ridges?: number }
export function cap(parent: THREE.Object3D, shape: [number, number][], color: string, under: string, o: CapOptions = {}) {
  const g = group(parent, o.at, o.turn);
  g.scale.setScalar(o.scale ?? 1);
  of('cap', add(g, lathe(shape, o.seg ?? 16), color));
  const rim = shape[0][0];
  of('gill', add(g, tube(rim * 0.98, 0.16, 0.2, o.seg ?? 16), under, [0, -0.06, 0]));
  // Ridges on the underside.
  const ridges = o.ridges ?? 0;
  for (let i = 0; i < ridges; i++) {
    const r = group(g, [0, 0, 0], [0, (i / ridges) * PI * 2, 0]);
    of('gill', add(r, box(rim * 0.03, 0.07, rim * 0.62), under, [0, -0.09, rim * 0.56], [-Math.atan(0.2 / rim), 0, 0]));
  }
  const normal = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);
  for (const [along, around, size] of o.spots ?? SPOTS) {
    const f = along * (shape.length - 1);
    const i = Math.min(shape.length - 2, Math.floor(f));
    const [x0, y0] = shape[i];
    const [x1, y1] = shape[i + 1];
    const x = x0 + (x1 - x0) * (f - i);
    const y = y0 + (y1 - y0) * (f - i);
    normal.set((y1 - y0) * Math.sin(around), x0 - x1, (y1 - y0) * Math.cos(around)).normalize();
    const spot = add(g, ball(1, o.seg && o.seg > 20 ? 14 : 8), o.spotColor ?? '#fff3e2', [x * Math.sin(around), y, x * Math.cos(around)]);
    const s = size * (o.spotScale ?? 1);
    of('spot', spot).scale.set(s, s, s * 0.32);
    spot.quaternion.setFromUnitVectors(forward, normal);
  }
  return g;
}
function eyes(parent: THREE.Object3D, x: number, y: number, z: number, r: number, color = COLORS.eye) {
  for (const e of [-1, 1]) {
    add(parent, ball(1, 8), COLORS.plum, [x * e, y, z - 0.03], [0, 0, 0], [r * 1.35, r * 1.55, r * 0.7]);
    add(parent, ball(1, 8), color, [x * e, y, z + 0.02], [0, 0, 0], [r, r * 1.1, r * 0.65]);
    add(parent, ball(1, 6), COLORS.plum, [x * e * 0.85, y - 0.01, z + r * 0.62], [0, 0, 0], [r * 0.36, r * 0.36, r * 0.36]);
  }
}

export function walkerModel(): Geo {
  const g = group();
  const { skin, plum } = COLORS;
  for (const e of [-1, 1]) {
    const leg = limb(g, 0.15, 0.34, skin, [0.2 * e, 0.62, 0], [0, 0, 0], e);
    add(leg, ball(0.18, 8), skin, [0, -0.42, 0.07], [0, 0, 0], [1, 0.7, 1.4]);
  }
  const b = group(g, [0, 0.56, 0], [0.12, 0, -0.06]);
  add(b, lathe([[0.001, 0], [0.4, 0.02], [0.44, 0.3], [0.36, 0.75], [0.3, 1], [0.32, 1.35]], 12), skin);
  add(b, tube(0.41, 0.48, 0.5, 9), '#3f7480', [0, 0.28, 0]);
  add(b, box(0.13, 0.42, 0.05), '#f0b429', [0.02, 0.36, 0.46], [-0.12, 0, 0.12]);
  add(b, tube(0.47, 0.44, 0.07, 9), '#2b4f59', [0, 0.06, 0]);
  add(b, box(0.2, 0.18, 0.03), '#2b4f59', [-0.24, 0.3, 0.4], [-0.1, -0.5, 0.2]);
  for (const [x, y, z, r] of [[-0.3, 0.82, 0.14, 0.06], [0.28, 0.7, 0.2, 0.05], [0.2, 1.12, 0.22, 0.04], [-0.2, 0.66, 0.3, 0.045]]) add(b, ball(r, 6), '#b9a4d6', [x, y, z]);
  eyes(b, 0.16, 0.97, 0.3, 0.1);
  add(b, box(0.24, 0.1, 0.06), plum, [0, 0.76, 0.33]);
  cap(b, domeShape(0.84, 0.74), TINT, '#ffd9ef', { at: [0, 1.13, -0.06], turn: [-0.3, 0, 0.12], seg: 16, ridges: 12 });
  limb(b, 0.105, 0.52, skin, [-0.38, 0.72, 0.02], [-1.4, 0, -0.12]);
  limb(b, 0.105, 0.5, skin, [0.38, 0.72, 0.02], [-1.15, 0, 0.15]);
  return bake(g);
}

export function runnerModel(): Geo {
  const g = group();
  const skin = '#d5f0ea';
  for (const e of [-1, 1]) {
    const leg = limb(g, 0.1, 0.62, skin, [0.15 * e, 0.95, 0], [0, 0, 0], e);
    add(leg, ball(0.14, 8), skin, [0, -0.72, 0.08], [0, 0, 0], [1, 0.6, 1.6]);
  }
  const b = group(g, [0, 0.88, 0], [0.55, 0, 0]);
  add(b, lathe([[0.001, 0], [0.24, 0.05], [0.27, 0.35], [0.2, 0.8], [0.22, 1.2]], 10), skin);
  add(b, tube(0.28, 0.31, 0.3, 8), '#6a3f57', [0, 0.2, 0]);
  const h = group(b, [0, 0.92, 0], [-0.42, 0, 0]);
  eyes(h, 0.12, 0.04, 0.2, 0.085, '#ff5c7a');
  add(h, box(0.2, 0.13, 0.06), COLORS.plum, [0, -0.15, 0.2]);
  cap(h, spikeShape(0.5, 1.25), TINT, '#c8fff6', {
    at: [0, 0.16, 0], turn: [-0.28, 0, 0], seg: 12, spotColor: '#eafff9',
    spots: [[0.25, 0.2, 0.1], [0.28, 1.6, 0.09], [0.25, 3, 0.1], [0.28, 4.5, 0.09], [0.5, 0.8, 0.08], [0.5, 5.3, 0.08]],
  });
  limb(b, 0.07, 0.6, skin, [-0.22, 0.72, 0], [0.9, 0, -0.35]);
  limb(b, 0.07, 0.6, skin, [0.22, 0.72, 0], [-2.2, 0, 0.3]);
  return bake(g);
}

export function toadstoolModel(): Geo {
  const g = group();
  g.scale.setScalar(1.35);
  const skin = '#f0dfe9';
  for (const e of [-1, 1]) {
    const leg = limb(g, 0.34, 0.16, skin, [0.46 * e, 0.64, 0], [0, 0, 0], e * 0.6);
    add(leg, box(0.72, 0.3, 0.88), skin, [0, -0.49, 0.1]);
  }
  add(g, lathe([[0.001, 0.5], [0.85, 0.55], [1, 1], [0.86, 1.65], [0.6, 2.1], [0.56, 2.6]], 18), skin);
  add(g, tube(1, 1.02, 0.42, 11), '#3d4a78', [0, 0.86, 0]);
  add(g, box(0.36, 0.3, 0.08), '#f0b429', [0, 0.9, 1]);
  eyes(g, 0.25, 2.06, 0.58, 0.14);
  for (const e of [-1, 1]) add(g, box(0.36, 0.09, 0.12), '#8c5a80', [0.25 * e, 2.29, 0.62], [0, 0, e * 0.42]);
  add(g, box(0.62, 0.24, 0.1), COLORS.plum, [0, 1.72, 0.74], [-0.2, 0, 0]);
  for (let i = 0; i < 4; i++) add(g, tube(0, 0.07, 0.15, 5), '#ffffff', [-0.21 + i * 0.14, 1.79 - (i % 2) * 0.12, 0.81], [i % 2 ? 0 : PI, 0, 0]);
  cap(g, domeShape(1.55, 0.95), '#e0225f', '#ffc4d6', { at: [0, 2.38, 0], turn: [-0.16, 0, -0.08], spotScale: 1.65, seg: 26, ridges: 26 });
  limb(g, 0.27, 0.62, skin, [-0.98, 1.6, 0.1], [-0.9, 0, -0.3]);
  add(g, ball(0.4, 10), skin, [-1.2, 1.05, 0.72]);
  limb(g, 0.27, 0.62, skin, [0.98, 1.6, 0.1], [-0.45, 0, 0.4]);
  add(g, ball(0.4, 10), skin, [1.3, 0.9, 0.42]);
  return bake(g);
}

// ---------------------------------------------------------------- oxygen tanks

export function oxygenTank(parent: THREE.Object3D, at: Vec3, r = 0.46, h = 2) {
  const g = group(parent, at);
  const { white, dark, lime, steel, red } = COLORS;
  const body = h - 2 * r + r * 0.35;
  add(g, tube(r, r, body, 14), white, [0, r * 0.65 + body / 2, 0]);
  add(g, ball(r, 14), white, [0, h - r, 0]);
  add(g, tube(r * 1.05, r * 1.08, r * 0.4, 14), dark, [0, r * 0.2, 0]);
  add(g, tube(r * 1.03, r * 1.03, h * 0.12, 14), lime, [0, h * 0.66, 0]);
  add(g, tube(r * 1.02, r * 1.02, h * 0.035, 14), dark, [0, h * 0.575, 0]);
  add(g, tube(r * 0.3, r * 0.36, r * 0.42, 8), steel, [0, h + r * 0.1, 0]);
  add(g, ring(r * 0.42, r * 0.11, 12), red, [0, h + r * 0.5, 0], [PI / 2, 0, 0]);
  add(g, box(r * 0.8, r * 0.1, r * 0.1), red, [0, h + r * 0.5, 0]);
  return g;
}
export function looseTankModel(): Geo {
  const g = group();
  oxygenTank(g, [0, -0.9, 0], 0.42, 1.8);
  return bake(g);
}
/** The plate shows the HP. render.ts draws the number on it. */
export interface RackModel { geometry: Geo; plate: { y: number; z: number; w: number; h: number }; height: number }
export function rackModel(look: 'row' | 'rack' | 'bulk'): RackModel {
  const g = group();
  const { orange, dark, white, lime, steel, red } = COLORS;
  let plate: RackModel['plate'];
  let height: number;
  if (look === 'row') {
    for (let i = 0; i < 4; i++) oxygenTank(g, [(i - 1.5) * 0.97, 0, 0]);
    add(g, box(3.95, 0.16, 0.1), dark, [0, 1.62, 0.47]);
    plate = { y: 0.95, z: 0.62, w: 2.9, h: 0.95 };
    height = 2.2;
  } else if (look === 'rack') {
    for (const z of [-0.45, 0.45])
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 4; i++) if (z > 0 || j) oxygenTank(g, [(i - 1.5) * 0.93, j * 1.62 + 0.12, z], 0.42, 1.38);
    for (const y of [0.06, 1.66, 3.2]) for (const z of [-0.95, 0.95]) add(g, box(4.05, 0.16, 0.16), orange, [0, y, z]);
    for (const x of [-1.95, 1.95]) for (const z of [-0.95, 0.95]) add(g, box(0.2, 3.35, 0.2), orange, [x, 1.62, z]);
    plate = { y: 1.62, z: 1.14, w: 2.9, h: 1.05 };
    height = 3.3;
  } else {
    const b = group(g, [0, 1.62, 0], [0, 0, PI / 2]);
    add(b, pill(1.22, 1.5, 22), white);
    for (const e of [-1, 1]) {
      add(b, tube(1.26, 1.26, 0.3, 22), lime, [0, 0.62 * e, 0]);
      add(b, tube(1.25, 1.25, 0.08, 22), dark, [0, 0.4 * e, 0]);
      add(b, tube(1.25, 1.25, 0.08, 22), dark, [0, 0.84 * e, 0]);
      add(g, box(0.5, 0.7, 1.9), orange, [1.05 * e, 0.32, 0]);
      add(g, box(0.75, 0.2, 2.3), dark, [1.05 * e, 0.1, 0]);
    }
    add(g, tube(0.24, 0.3, 0.4, 12), steel, [0, 2.95, 0]);
    add(g, ring(0.36, 0.09), red, [0, 3.25, 0], [PI / 2, 0, 0]);
    add(g, box(0.7, 0.09, 0.09), red, [0, 3.25, 0]);
    plate = { y: 1.55, z: 1.38, w: 2.5, h: 1 };
    height = 3.4;
  }
  add(g, box(plate.w + 0.16, plate.h + 0.16, 0.16), orange, [0, plate.y, plate.z - 0.04]);
  add(g, box(plate.w, plate.h, 0.2), COLORS.plum, [0, plate.y, plate.z]);
  return { geometry: bake(g), plate: { ...plate, z: plate.z + 0.115 }, height };
}
export function gateModel(): Geo {
  const g = group();
  for (const e of [-1, 1]) {
    add(g, box(0.26, 4.2, 0.3), COLORS.plum, [1.95 * e, 2.1, 0]);
    add(g, tube(0.17, 0.17, 0.5, 10), COLORS.lime, [1.95 * e, 1.2, 0.12]);
  }
  add(g, box(4.2, 1.5, 0.3), COLORS.plum, [0, 4, 0]);
  add(g, box(3.9, 1.2, 0.36), COLORS.lime, [0, 4, 0]);
  return bake(g);
}
export function coinModel(): Geo {
  const g = group();
  add(g, tube(0.36, 0.36, 0.12, 14), COLORS.gold, [0, 0, 0], [PI / 2, 0, 0]);
  add(g, tube(0.25, 0.25, 0.15, 12), '#ffe06b', [0, 0, 0], [PI / 2, 0, 0]);
  return bake(g);
}
