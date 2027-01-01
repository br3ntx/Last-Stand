// What the mushroom mobs wear in each world, plus the Puffball, the Tank hugger and the shields.
// Only the sprite tools use the outfits. The bridge has the plain ones from models.ts.
import * as THREE from 'three';
import type { World } from './levels.ts';
import * as M from './models.ts';

/** Mosskeep's outfits are ready, but that world is not in the game yet. */
export type Outfit = World | 'moss';
/** Worlds where the walkers, runners and toadstools dress up. */
export type Dress = Exclude<Outfit, 'bridge'>;
type P = THREE.Object3D;
type Spot = M.Vec3;
const { add: A, group: G, ball, tube, box, pill, ring, lathe, cap, domeShape, spikeShape, COLORS } = M;
const PI = Math.PI;
const TINT = 'tint';
const { plum: PLUM, skin: SKIN, steel: STEEL, gold: GOLD, eye: EYE } = COLORS;
const WOOD = '#9a6238';
const LEATHER = '#8a5a34';
const DSTEEL = '#66719c';
const glow = (m: THREE.Mesh) => M.of('glow', m);

function limb(p: P, r: number, len: number, color: string, at: Spot, turn: Spot = [0, 0, 0], leg = 0) {
  const g = G(p, at, turn);
  g.userData.leg = leg;
  A(g, pill(r, len, 8), color, [0, -len / 2, 0]);
  return g;
}
function eyes(p: P, x: number, y: number, z: number, r: number, color = EYE) {
  for (const e of [-1, 1]) {
    A(p, ball(1, 8), PLUM, [x * e, y, z - 0.03], [0, 0, 0], [r * 1.35, r * 1.55, r * 0.7]);
    A(p, ball(1, 8), color, [x * e, y, z + 0.02], [0, 0, 0], [r, r * 1.1, r * 0.65]);
    A(p, ball(1, 6), PLUM, [x * e * 0.85, y - 0.01, z + r * 0.62], [0, 0, 0], [r * 0.36, r * 0.36, r * 0.36]);
  }
}
function cowboy(p: P, at: Spot, turn: Spot, s: number, color = LEATHER, band = '#ffd23d') {
  const h = G(p, at, turn);
  h.scale.setScalar(s);
  A(h, tube(1, 1, 0.1, 18), color, [0, 0, 0], [0, 0, 0], [1.25, 1, 0.9]);
  for (const e of [-1, 1]) A(h, pill(0.1, 1, 6), color, [1.12 * e, 0.12, 0], [PI / 2, 0, 0]);
  A(h, tube(0.42, 0.62, 0.72, 14), color, [0, 0.38, 0]);
  A(h, tube(0.63, 0.65, 0.18, 14), band, [0, 0.14, 0]);
  A(h, box(0.2, 0.1, 0.8), PLUM, [0, 0.74, 0]);
  return h;
}
function scarf(p: P, r: number, y: number, c: string, c2: string, k = 0.12) {
  A(p, ring(r, k, 18), c, [0, y, 0.02], [PI / 2, 0.12, 0], [1, 1, 1.7]);
  A(p, box(k * 2, 0.5, 0.1), c, [r * 0.45, y - 0.3, r * 0.95], [-0.1, 0, 0.12]);
  A(p, box(k * 2.05, 0.1, 0.11), c2, [r * 0.47, y - 0.46, r * 0.97], [-0.1, 0, 0.12]);
}
const snowtop = (p: P, y: number, r: number, h = 0.34) => A(p, ball(1, 16), '#f4f9ff', [0, y, 0], [0, 0, 0], [r, h, r]);
const shades = (p: P, y: number, z: number, w: number, h: number, c: string) => {
  A(p, box(w * 1.12, h * 1.3, 0.16), PLUM, [0, y, z]);
  glow(A(p, box(w, h, 0.18), c, [0, y, z + 0.03]));
};
function phones(p: P, r: number, y: number, c: string, c2: string, cup = 0.24, z = 0) {
  A(p, ring(r, 0.07, 22, PI), c, [0, y, z]);
  for (const e of [-1, 1]) {
    A(p, tube(cup, cup, 0.22, 12), c, [r * e, y - 0.05, z], [0, 0, PI / 2]);
    glow(A(p, tube(cup * 0.6, cup * 0.6, 0.26, 10), c2, [r * e, y - 0.05, z], [0, 0, PI / 2]));
  }
}
function jester(p: P, r: number, y: number, a: string, b: string) {
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * PI * 2;
    A(p, tube(0, 0.16, 0.34, 4), i % 2 ? a : b, [Math.sin(t) * r, y, Math.cos(t) * r], [Math.cos(t) * 2.2, 0, -Math.sin(t) * 2.2]);
    A(p, ball(0.07, 6), GOLD, [Math.sin(t) * (r + 0.22), y - 0.17, Math.cos(t) * (r + 0.22)]);
  }
}

export function walkerIn(w: Dress): THREE.BufferGeometry {
  const g = G();
  const shoes: Record<Dress, string> = { desert: LEATHER, snow: '#e0225f', neon: '#ffffff', moss: LEATHER };
  for (const e of [-1, 1]) {
    const leg = limb(g, 0.15, 0.34, SKIN, [0.2 * e, 0.62, 0], [0, 0, 0], e);
    A(leg, ball(0.2, 8), shoes[w], [0, -0.4, 0.07], [0, 0, 0], [1, 0.85, 1.4]);
  }
  const b = G(g, [0, 0.56, 0], [0.12, 0, -0.06]);
  A(
    b,
    lathe(
      [
        [0.001, 0],
        [0.4, 0.02],
        [0.44, 0.3],
        [0.36, 0.75],
        [0.3, 1],
        [0.32, 1.35],
      ],
      12,
    ),
    SKIN,
  );
  eyes(b, 0.16, 0.97, 0.3, 0.1);
  let R: P;
  const cp = (o: Partial<M.CapOptions> = {}) => (R = cap(b, domeShape(0.84, 0.74), TINT, '#ffd9ef', { at: [0, 1.13, -0.06], turn: [-0.3, 0, 0.12], seg: 16, ridges: 12, ...o }));
  if (w === 'desert') {
    cp();
    A(b, tube(0.34, 0.68, 0.62, 12), '#e0703a', [0, 0.42, 0]);
    A(b, tube(0.53, 0.6, 0.12, 12), '#ffe0a0', [0, 0.28, 0]);
    A(b, tube(0.44, 0.49, 0.09, 12), '#3df0c0', [0, 0.46, 0]);
    A(b, tube(0.34, 0.4, 0.22, 10), '#d8246a', [0, 0.76, 0.03]);
    A(b, tube(0.2, 0, 0.3, 4), '#d8246a', [0, 0.58, 0.42]);
    cowboy(R!, [0, 0.66, 0.02], [0.1, 0, 0], 0.66);
  }
  if (w === 'snow') {
    cp({ spots: [] });
    snowtop(R!, 0.56, 0.7, 0.3);
    A(b, tube(0.42, 0.5, 0.52, 10), '#3d6ad0', [0, 0.28, 0]);
    A(b, tube(0.5, 0.52, 0.12, 10), '#f4f9ff', [0, 0.06, 0]);
    scarf(b, 0.36, 0.74, '#ff7a1c', '#ffe0a0', 0.11);
    for (const e of [-1, 1]) A(b, ball(0.15, 8), '#ff7a1c', [0.42 * e, 0.98, 0.08]);
  }
  if (w === 'neon') {
    cp({ spotColor: '#fff6a8' });
    A(b, tube(0.42, 0.5, 0.56, 10), '#2a2160', [0, 0.28, 0]);
    glow(A(b, tube(0.49, 0.5, 0.07, 10), '#3df0e0', [0, 0.12, 0]));
    glow(A(b, box(0.07, 0.5, 0.06), '#ff5fb8', [0, 0.3, 0.46], [-0.1, 0, 0]));
    shades(b, 0.98, 0.36, 0.56, 0.13, '#3df0e0');
    phones(R!, 0.9, 0.1, '#2a2160', '#ffd23d', 0.25);
  }
  if (w === 'moss') {
    cp();
    A(b, tube(0.42, 0.56, 0.6, 9), '#8a7a3a', [0, 0.26, 0]);
    A(b, tube(0.47, 0.49, 0.1, 9), LEATHER, [0, 0.3, 0]);
    A(b, box(0.18, 0.18, 0.04), '#c8a24a', [-0.24, 0.12, 0.47], [-0.1, -0.4, 0.2]);
    A(b, tube(0.34, 0.46, 0.24, 10), '#5a7a3a', [0, 0.74, 0]);
    const k = G(R!, [0, 0.5, 0.02]);
    A(k, tube(0.3, 0.62, 0.36, 14), STEEL, [0, 0.12, 0]);
    A(k, tube(0.86, 0.9, 0.08, 16), DSTEEL, [0, -0.04, 0]);
    A(k, ball(0.12, 8), STEEL, [0, 0.32, 0]);
    const f = G(b, [0.62, 0.55, 0.36], [0.05, 0, -0.08]);
    A(f, tube(0.05, 0.05, 2.1, 6), WOOD);
    A(f, box(0.46, 0.07, 0.07), DSTEEL, [0, 1.05, 0]);
    for (const x of [-0.2, 0, 0.2]) A(f, tube(0.01, 0.045, 0.42, 5), STEEL, [x, 1.28, 0]);
  }
  A(b, box(0.24, 0.1, 0.06), PLUM, [0, w === 'desert' ? -9 : 0.78, 0.35]);
  const sleeve: Record<Dress, string> = { desert: SKIN, snow: '#3d6ad0', neon: '#2a2160', moss: '#8a7a3a' };
  limb(b, 0.105, 0.52, sleeve[w], [-0.38, 0.72, 0.02], [-1.4, 0, -0.12]);
  limb(b, 0.105, 0.5, sleeve[w], [0.38, 0.72, 0.02], [-1.15, 0, 0.15]);
  if (w === 'snow') for (const e of [-1, 1]) A(b, ball(0.15, 8), '#e0225f', [0.42 * e, 0.62, 0.6]);
  if (w === 'neon') {
    glow(A(b, tube(0.06, 0.06, 0.62, 6), '#9dff3a', [-0.46, 0.84, 0.58], [0.2, 0, 0.3]));
  }
  return M.bake(g);
}
export function runnerIn(w: Dress): THREE.BufferGeometry {
  const g = G();
  const skin = '#d5f0ea';
  for (const e of [-1, 1]) {
    const leg = limb(g, 0.1, 0.62, skin, [0.15 * e, 0.95, 0], [0, 0, 0], e);
    if (w === 'snow') {
      A(leg, ball(0.15, 8), '#3d6ad0', [0, -0.72, 0.04], [0, 0, 0], [1, 0.8, 1.4]);
      A(leg, box(0.18, 0.06, 1.5), '#ff7a1c', [0, -0.86, 0.2]);
      A(leg, box(0.18, 0.06, 0.34), '#ffd23d', [0, -0.78, 1.0], [-0.6, 0, 0]);
    } else if (w === 'neon') {
      A(leg, box(0.26, 0.2, 0.44), '#ffffff', [0, -0.68, 0.08]);
      for (const z of [-0.08, 0.22]) glow(A(leg, ball(0.1, 8), '#ff5fb8', [0, -0.84, z]));
    } else if (w === 'moss') {
      A(leg, tube(0.12, 0.1, 0.5, 8), e < 0 ? '#d8246a' : '#ffc21a', [0, -0.3, 0]);
      A(leg, ball(0.14, 8), e < 0 ? '#ffc21a' : '#d8246a', [0, -0.72, 0.1], [0, 0, 0], [1, 0.6, 1.9]);
      A(leg, ball(0.07, 6), GOLD, [0, -0.64, 0.38]);
    } else {
      A(leg, box(0.24, 0.3, 0.36), LEATHER, [0, -0.64, 0.05]);
      A(leg, box(0.24, 0.1, 0.5), '#5a3a28', [0, -0.78, 0.1]);
    }
  }
  const b = G(g, [0, 0.88, 0], [0.55, 0, 0]);
  A(
    b,
    lathe(
      [
        [0.001, 0],
        [0.24, 0.05],
        [0.27, 0.35],
        [0.2, 0.8],
        [0.22, 1.2],
      ],
      10,
    ),
    skin,
  );
  const h = G(b, [0, 0.92, 0], [-0.42, 0, 0]);
  eyes(h, 0.12, 0.04, 0.2, 0.085, '#ff5c7a');
  const R = cap(h, spikeShape(0.5, 1.25), TINT, '#c8fff6', {
    at: [0, 0.16, 0],
    turn: [-0.28, 0, 0],
    seg: 12,
    spotColor: '#eafff9',
    spots: [
      [0.25, 0.2, 0.1],
      [0.28, 1.6, 0.09],
      [0.25, 3, 0.1],
      [0.28, 4.5, 0.09],
      [0.5, 0.8, 0.08],
      [0.5, 5.3, 0.08],
    ],
  });
  if (w === 'desert') {
    A(b, tube(0.27, 0.32, 0.55, 8), '#4a3a5a', [0, 0.38, 0]);
    A(h, tube(0.22, 0.3, 0.3, 8), '#e0225f', [0, -0.16, 0.05]);
    A(h, tube(0.2, 0, 0.3, 4), '#e0225f', [0, -0.34, 0.24]);
    A(h, box(0.5, 0.16, 0.12), PLUM, [0, 0.05, 0.18]);
    for (const e of [-1, 1]) glow(A(h, ball(1, 8), '#ffd23d', [0.12 * e, 0.05, 0.26], [0, 0, 0], [0.08, 0.06, 0.05]));
    cowboy(R, [0, 0.2, 0.02], [0.05, 0, 0], 0.72, '#6d4128', '#e0225f');
    for (const s of [0, 1]) A(h, box(0.1, 0.5, 0.06), '#e0225f', [0.24 + s * 0.12, -0.1, -0.24], [0.9, 0, 0.5 + s * 0.3]);
  }
  if (w === 'snow') {
    A(b, tube(0.27, 0.32, 0.6, 8), '#f4f9ff', [0, 0.36, 0]);
    A(b, tube(0.3, 0.31, 0.12, 8), '#e0225f', [0, 0.38, 0]);
    A(h, box(0.5, 0.24, 0.16), '#ff7a1c', [0, 0.05, 0.19]);
    glow(A(h, box(0.38, 0.13, 0.2), '#7fe8ff', [0, 0.05, 0.21]));
    A(R, ball(1, 10), '#f4f9ff', [0, 1.12, 0], [0, 0, 0], [0.24, 0.3, 0.24]);
    scarf(h, 0.22, -0.18, '#3d6ad0', '#ffffff', 0.07);
  }
  if (w === 'neon') {
    A(b, tube(0.27, 0.32, 0.6, 8), '#2a2160', [0, 0.36, 0]);
    glow(A(b, tube(0.3, 0.31, 0.08, 8), '#ffd23d', [0, 0.4, 0]));
    shades(h, 0.05, 0.22, 0.46, 0.13, '#ffd23d');
    glow(A(R, ring(0.42, 0.05, 14), '#ff5fb8', [0, 0.34, 0], [PI / 2, 0, 0]));
    glow(A(R, ring(0.26, 0.05, 12), '#3df0e0', [0, 0.78, 0], [PI / 2, 0, 0]));
  }
  if (w === 'moss') {
    A(b, tube(0.27, 0.3, 0.5, 8), '#d8246a', [0, 0.36, 0]);
    A(b, box(0.27, 0.5, 0.3), '#ffc21a', [0.15, 0.36, 0.14]);
    jester(h, 0.3, -0.14, '#d8246a', '#ffc21a');
    A(R, ball(0.13, 8), GOLD, [0, 1.38, 0]);
    for (const e of [-1, 1]) {
      const q = G(R, [0.32 * e, 0.3, 0], [0, 0, -e * 1.15]);
      A(q, tube(0.02, 0.2, 0.8, 8), e < 0 ? '#ffc21a' : '#d8246a', [0, 0.36, 0]);
      A(q, ball(0.12, 8), GOLD, [0, 0.8, 0]);
    }
  }
  limb(b, 0.07, 0.6, skin, [-0.22, 0.72, 0], [0.9, 0, -0.35]);
  const arm = limb(b, 0.07, 0.6, skin, [0.22, 0.72, 0], [-2.2, 0, 0.3]);
  if (w === 'snow') A(arm, tube(0.03, 0.03, 1.5, 5), '#b9c2d6', [0, -0.5, 0.2], [0.5, 0, 0]);
  return M.bake(g);
}
export function toadstoolIn(w: Dress): THREE.BufferGeometry {
  const g = G();
  g.scale.setScalar(1.35);
  const skin = '#f0dfe9';
  const CAPS: Record<Dress, string> = { desert: '#d8501c', snow: '#2a6ad8', neon: '#8f3bff', moss: '#4a8a34' };
  const shoe: Record<Dress, string> = { desert: LEATHER, snow: '#f4f9ff', neon: '#1a1440', moss: DSTEEL };
  for (const e of [-1, 1]) {
    const leg = limb(g, 0.34, 0.16, skin, [0.46 * e, 0.64, 0], [0, 0, 0], e * 0.6);
    A(leg, box(0.74, 0.32, 0.9), shoe[w], [0, -0.49, 0.1]);
  }
  A(
    g,
    lathe(
      [
        [0.001, 0.5],
        [0.85, 0.55],
        [1, 1],
        [0.86, 1.65],
        [0.6, 2.1],
        [0.56, 2.6],
      ],
      18,
    ),
    skin,
  );
  const mouth = () => {
    A(g, box(0.62, 0.24, 0.1), PLUM, [0, 1.72, 0.74], [-0.2, 0, 0]);
    for (let i = 0; i < 4; i++) A(g, tube(0, 0.07, 0.15, 5), '#ffffff', [-0.21 + i * 0.14, 1.79 - (i % 2) * 0.12, 0.81], [i % 2 ? 0 : PI, 0, 0]);
  };
  if (w !== 'neon') {
    eyes(g, 0.25, 2.06, 0.58, 0.14);
    for (const e of [-1, 1]) A(g, box(0.36, 0.1, 0.12), '#8c5a80', [0.25 * e, 2.29, 0.62], [0, 0, e * 0.42]);
  }
  const R = cap(g, domeShape(1.55, 0.95), CAPS[w], '#ffc4d6', { at: [0, 2.38, 0], turn: [-0.16, 0, -0.08], spotScale: 1.65, seg: 26, ridges: 26 });
  const arms = (c: string, hand: string) => {
    limb(g, 0.27, 0.62, c, [-0.98, 1.6, 0.1], [-0.9, 0, -0.3]);
    A(g, ball(0.4, 10), hand, [-1.2, 1.05, 0.72]);
    limb(g, 0.27, 0.62, c, [0.98, 1.6, 0.1], [-0.45, 0, 0.4]);
    A(g, ball(0.4, 10), hand, [1.3, 0.9, 0.42]);
  };
  if (w === 'desert') {
    mouth();
    for (const e of [-1, 1]) A(g, pill(0.11, 0.34, 8), '#5a3a28', [0.24 * e, 1.9, 0.78], [0, 0, PI / 2 + e * 0.35]);
    A(g, tube(0.98, 1.05, 0.62, 14), '#6d4128', [0, 1.02, 0]);
    A(g, box(0.72, 0.8, 0.1), '#ffe0a0', [0, 1.1, 0.96], [-0.1, 0, 0]);
    A(g, tube(1.06, 1.06, 0.2, 14), '#3a2418', [0, 0.72, 0]);
    A(g, box(0.42, 0.32, 0.12), GOLD, [0, 0.72, 1.04]);
    const s = G(g, [-0.62, 1.28, 0.86], [-0.15, -0.5, 0]);
    for (let i = 0; i < 5; i++) A(s, tube(0, 0.12, 0.3, 4), GOLD, [Math.sin(i * 1.257) * 0.13, Math.cos(i * 1.257) * 0.13, 0], [0, 0, -i * 1.257], [1, 1, 0.5]);
    cowboy(R, [0, 0.9, 0], [0.05, 0, 0.04], 1.05);
    arms('#6d4128', skin);
  }
  if (w === 'snow') {
    mouth();
    snowtop(R, 0.78, 1.28, 0.42);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * PI * 2;
      A(R, tube(0.1, 0, 0.3 + (i % 3) * 0.16, 5), '#dff8ff', [Math.sin(a) * 1.5, -0.14, Math.cos(a) * 1.5]);
    }
    A(g, tube(0.9, 1.06, 0.85, 14), '#3d5ab0', [0, 1, 0]);
    A(g, tube(1.08, 1.12, 0.26, 14), '#f4f9ff', [0, 0.62, 0]);
    A(g, box(0.24, 0.85, 0.1), '#f4f9ff', [0, 1.02, 0.98], [-0.14, 0, 0]);
    scarf(g, 0.74, 1.52, '#ff7a1c', '#ffe0a0', 0.17);
    arms('#3d5ab0', '#e0225f');
  }
  if (w === 'neon') {
    shades(g, 2.07, 0.62, 0.92, 0.2, '#3df0e0');
    mouth();
    A(g, tube(0.88, 1.06, 0.95, 14), '#1f1850', [0, 1.05, 0]);
    A(g, box(0.5, 0.8, 0.1), '#ffffff', [0, 1.16, 0.9], [-0.16, 0, 0]);
    glow(A(g, tube(1.07, 1.08, 0.09, 14), '#ff5fb8', [0, 0.64, 0]));
    for (const e of [-1, 1]) for (let i = 0; i < 5; i++) A(g, ball(0.085, 7), GOLD, [e * (0.52 - i * 0.11), 1.48 - i * 0.1, 0.78 + i * 0.055]);
    glow(A(g, ball(1, 10), '#ffd23d', [0, 0.96, 1.02], [0, 0, 0], [0.19, 0.19, 0.08]));
    glow(A(R, ring(1.54, 0.07, 30), '#3df0e0', [0, 0.04, 0], [PI / 2, 0, 0]));
    arms('#1f1850', skin);
  }
  if (w === 'moss') {
    mouth();
    A(g, tube(0.9, 1.05, 0.9, 14), DSTEEL, [0, 1.02, 0]);
    for (let j = 0; j < 3; j++) A(g, ring(0.96 + j * 0.04, 0.05, 22), STEEL, [0, 1.34 - j * 0.24, 0], [PI / 2, 0, 0]);
    A(g, tube(1.08, 1.08, 0.2, 14), LEATHER, [0, 0.64, 0]);
    A(g, box(0.4, 0.32, 0.12), GOLD, [0, 0.64, 1.06]);
    A(R, ring(1.28, 0.13, 26), STEEL, [0, 0.52, 0], [PI / 2, 0, 0]);
    A(R, ball(1, 16), STEEL, [0, 0.72, 0], [0, 0, 0], [1.0, 0.5, 1.0]);
    A(R, tube(0, 0.16, 0.5, 8), GOLD, [0, 1.38, 0]);
    for (const e of [-1, 1]) {
      A(R, tube(0.03, 0.2, 0.8, 8), '#fff3d0', [1.45 * e, 0.95, 0], [0, 0, -e * 0.45]);
      A(g, ball(0.52, 12), STEEL, [1.0 * e, 1.66, 0.02], [0, 0, 0], [1, 0.75, 1]);
      A(g, tube(0, 0.12, 0.34, 6), GOLD, [1.25 * e, 2.0, 0.05], [0, 0, -e * 0.5]);
    }
    arms(DSTEEL, skin);
    const c = G(g, [1.42, 1.3, 0.62], [0.25, 0, -0.32]);
    A(c, tube(0.3, 0.13, 1.9, 9), WOOD, [0, 0.5, 0]);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      A(c, tube(0, 0.08, 0.26, 5), STEEL, [Math.sin(a) * 0.32, 0.72 + i * 0.09, Math.cos(a) * 0.32], [Math.cos(a) * 1.57, 0, -Math.sin(a) * 1.57]);
    }
  }
  return M.bake(g);
}
function legs(g: THREE.Group, color: string, foot: string) {
  for (const e of [-1, 1]) {
    const l = G(g, [0.24 * e, 0.62, 0]);
    l.userData.leg = e;
    A(l, pill(0.16, 0.34, 8), color, [0, -0.17, 0]);
    A(l, box(0.36, 0.24, 0.56), foot, [0, -0.46, 0.08]);
  }
}
function fuse(b: P, y = 0.9) {
  const t = G(b, [0, y, 0], [0, 0, 0.15]);
  A(t, tube(0.14, 0.24, 0.34, 8), '#d08a2a', [0, 0.12, 0]);
  glow(A(t, ball(0.16, 8), '#ff5c3a', [0, 0.36, 0]));
}
export function puffball(w: Outfit): THREE.BufferGeometry {
  const g = G();
  const shoes: Record<Outfit, string> = { bridge: '#262b45', desert: LEATHER, snow: '#3d6ad0', neon: '#ffffff', moss: DSTEEL };
  legs(g, SKIN, shoes[w]);
  const b = G(g, [0, 1.35, 0]);
  A(b, ball(1, 20), '#fff0a8', [0, 0, 0], [0, 0, 0], [1, 0.94, 0.96]);
  for (let i = 0; i < 26; i++) {
    const t = Math.acos(1 - (2 * (i + 0.5)) / 26),
      a = i * 2.4;
    const d = new THREE.Vector3(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
    if ((d.z > 0.7 && d.y < 0.35) || d.y > 0.72) continue;
    const m = A(b, tube(0, 0.13, 0.3, 6), '#ff9a2e', [d.x * 1.02, d.y * 0.96, d.z * 0.98]);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  }
  const face = (ey = true) => {
    for (const e of [-1, 1]) {
      if (ey) {
        A(b, ball(1, 10), PLUM, [0.34 * e, 0.12, 0.86], [0, 0, 0], [0.2, 0.24, 0.14]);
        glow(A(b, ball(1, 8), '#ff5c3a', [0.34 * e, 0.12, 0.95], [0, 0, 0], [0.13, 0.17, 0.1]));
      }
      A(b, box(0.5, 0.15, 0.16), '#8a3f12', [0.33 * e, 0.44, 0.92], [0, 0, e * 0.5]);
    }
    A(b, ball(1, 10), PLUM, [0, -0.3, 0.88], [0, 0, 0], [0.24, 0.13, 0.1]);
  };
  if (w === 'bridge') {
    face();
    A(b, box(1.05, 0.14, 1.05), '#d8501c', [0, 0.86, 0], [0, 0, 0.05]);
    A(b, tube(0.1, 0.42, 1.1, 14), '#ff7a1c', [0.02, 1.42, 0], [0, 0, 0.05]);
    A(b, tube(0.24, 0.32, 0.26, 14), '#ffffff', [0.02, 1.36, 0], [0, 0, 0.05]);
    glow(A(b, ball(0.13, 8), '#ff5c3a', [-0.02, 2.0, 0]));
  }
  if (w === 'desert') {
    face();
    cowboy(b, [0, 0.8, 0], [0.06, 0, 0.1], 0.92);
    A(b, tube(0.3, 0, 0.5, 4), '#e0225f', [0, -0.66, 0.72], [0.5, 0, 0]);
    A(b, ring(0.8, 0.1, 20), '#e0225f', [0, -0.55, 0], [PI / 2, 0, 0]);
  }
  if (w === 'snow') {
    face();
    const k = G(b, [0, 0.62, 0], [-0.05, 0, 0.1]);
    A(k, tube(0.3, 0.84, 0.62, 16), '#e0225f', [0, 0.28, 0]);
    A(k, tube(0.88, 0.88, 0.26, 16), '#f4f9ff', [0, 0.02, 0]);
    A(k, tube(0.62, 0.7, 0.12, 16), '#ffffff', [0, 0.32, 0]);
    A(k, ball(0.3, 10), '#f4f9ff', [0, 0.76, 0]);
    scarf(b, 0.8, -0.6, '#3d6ad0', '#ffffff', 0.13);
  }
  if (w === 'neon') {
    face(false);
    shades(b, 0.12, 0.92, 1.05, 0.26, '#ff5fb8');
    phones(b, 1.06, 0.1, '#2a2160', '#3df0e0', 0.34);
    fuse(b);
  }
  if (w === 'moss') {
    face();
    const k = G(b, [0, 0.42, -0.02], [-0.12, 0, 0]);
    A(k, ball(1, 16), STEEL, [0, 0.12, 0], [0, 0, 0], [0.94, 0.62, 0.92]);
    A(k, tube(0.99, 0.99, 0.18, 18), GOLD, [0, 0.16, 0]);
    A(k, box(0.2, 0.56, 0.16), GOLD, [0, 0.02, 0.94]);
    for (let i = 0; i < 5; i++) A(k, ball(1, 8), '#e0225f', [0, 0.82 + Math.sin(i * 0.55) * 0.34, 0.2 - i * 0.26], [0, 0, 0], [0.16, 0.28, 0.24]);
  }
  return M.bake(g);
}
export function hugger(w: Outfit): THREE.BufferGeometry {
  const g = G();
  const C = '#4fd08a',
    D = '#2f9e78';
  const b = G(g, [0, 1.1, 0]);
  A(b, ball(1, 16), C, [0, 0, 0], [0, 0, 0], [0.62, 0.78, 0.5]);
  A(b, ball(1, 12), '#d8ffe0', [0, -0.1, 0.24], [0, 0, 0], [0.42, 0.52, 0.36]);
  const tip: Record<Outfit, string> = { bridge: '#ff9ad0', desert: '#ff9ad0', snow: '#e0225f', neon: '#ffd23d', moss: STEEL };
  for (const e of [-1, 1])
    for (const [y, l, r] of [
      [0.42, 1.15, 0.5],
      [0, 1.3, 0.08],
      [-0.42, 1.1, -0.45],
    ]) {
      A(b, pill(0.13, l, 8), D, [(0.45 + l / 2) * e, y + r * 0.45, -0.05], [0, 0, PI / 2 + e * r]);
      const t = A(b, ball(w === 'snow' ? 0.27 : 0.22, 8), tip[w], [(0.5 + l) * e, y + r * 1.0, 0]);
      if (w === 'neon') glow(t);
      if (w === 'neon') glow(A(b, tube(0.16, 0.16, 0.12, 8), '#ff5fb8', [(0.45 + l * 0.55) * e, y + r * 0.5, -0.05], [0, 0, PI / 2 + e * r]));
    }
  const ey = () => {
    for (const e of [-1, 1]) {
      A(b, ball(1, 10), PLUM, [0.24 * e, 0.3, 0.44], [0, 0, 0], [0.17, 0.2, 0.1]);
      glow(A(b, ball(1, 8), EYE, [0.24 * e, 0.3, 0.5], [0, 0, 0], [0.11, 0.14, 0.08]));
    }
  };
  const mo = () => {
    A(b, box(0.34, 0.1, 0.1), PLUM, [0, 0, 0.56]);
    for (const x of [-0.1, 0.1]) A(b, tube(0.05, 0, 0.14, 5), '#fff', [x, -0.06, 0.6]);
  };
  const R = cap(b, domeShape(0.95, 0.7), '#12a87a', '#c8fff0', { at: [0, 0.62, -0.05], turn: [-0.15, 0, 0], seg: 18, ridges: 12, spotColor: '#d8ff6a' });
  if (w === 'bridge') {
    ey();
    mo();
    A(b, box(0.86, 0.44, 0.14), '#ff7a1c', [0, 0.3, 0.46]);
    glow(A(b, box(0.66, 0.28, 0.17), '#9fe8ff', [0, 0.3, 0.48]));
    for (const e of [-1, 1]) glow(A(b, ball(1, 8), PLUM, [0.18 * e, 0.3, 0.58], [0, 0, 0], [0.07, 0.1, 0.04]));
    A(b, tube(0.08, 0.08, 1.25, 8), '#ff7a1c', [0.6, 0.72, 0.36], [0, 0, -0.06]);
    A(b, tube(0.1, 0.1, 0.22, 8), '#ffffff', [0.64, 1.36, 0.36]);
  }
  if (w === 'desert') {
    ey();
    for (const e of [-1, 1]) A(b, pill(0.09, 0.26, 8), '#5a3a28', [0.18 * e, 0.06, 0.56], [0, 0, PI / 2 + e * 0.4]);
    const k = G(R, [0, 0.5, 0.02], [0.08, 0, 0]);
    A(k, tube(1.35, 1.25, 0.12, 20), '#ffce6a', [0, 0, 0]);
    A(k, ring(1.3, 0.1, 24), '#e0703a', [0, 0.08, 0], [PI / 2, 0, 0]);
    A(k, tube(0.22, 0.56, 0.72, 14), '#ffce6a', [0, 0.38, 0]);
    A(k, tube(0.5, 0.55, 0.14, 14), '#e0225f', [0, 0.14, 0]);
  }
  if (w === 'snow') {
    ey();
    mo();
    snowtop(R, 0.56, 0.78, 0.28);
    scarf(b, 0.52, -0.3, '#ff7a1c', '#ffe0a0', 0.12);
    for (const e of [-1, 1]) A(b, ball(0.24, 10), '#ff7a1c', [0.62 * e, 0.42, 0.1]);
  }
  if (w === 'neon') {
    mo();
    shades(b, 0.3, 0.46, 0.86, 0.22, '#ff5fb8');
    glow(A(R, ring(0.95, 0.06, 22), '#3df0e0', [0, 0.02, 0], [PI / 2, 0, 0]));
  }
  if (w === 'moss') {
    ey();
    mo();
    const k = G(R, [0, 0.3, 0.02]);
    A(k, ball(1, 14), STEEL, [0, 0.14, 0], [0, 0, 0], [0.74, 0.5, 0.74]);
    A(k, tube(0.8, 0.82, 0.16, 16), GOLD, [0, 0.12, 0]);
    for (const e of [-1, 1]) {
      A(k, tube(0.13, 0.2, 0.42, 8), '#fff3d0', [0.86 * e, 0.3, 0], [0, 0, -e * 1.1]);
      A(k, tube(0.01, 0.13, 0.5, 8), '#fff3d0', [1.1 * e, 0.62, 0], [0, 0, -e * 0.15]);
    }
  }
  return M.bake(g);
}

/** The one thing each world hides behind: a cactus pad, a block of ice, a hologram or a knight's shield. */
export function shield(w: Dress): THREE.BufferGeometry {
  const g = G();
  if (w === 'desert') {
    A(g, ball(1, 14), '#3f9a56', [0, 0, 0], [0, 0, 0], [0.86, 1.0, 0.2]);
    A(g, ball(1, 10), '#3f9a56', [0.62, 0.95, 0], [0, 0, -0.5], [0.34, 0.44, 0.16]);
    A(g, ball(0.16, 8), '#ff7ab2', [0.78, 1.38, 0.05]);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * PI * 2;
      A(g, tube(0, 0.05, 0.28, 4), '#fff3d0', [Math.sin(a) * 0.92, Math.cos(a) * 1.06, 0.05], [0, 0, -a]);
    }
  }
  if (w === 'snow') {
    A(g, box(1.55, 1.75, 0.3), '#8fe0ff', [0, 0, 0], [0, 0, 0.05]);
    A(g, box(1.25, 1.45, 0.34), '#b8efff', [0, 0, 0.02], [0, 0, 0.05]);
    A(g, ball(1, 10), '#f4f9ff', [0, 0.86, 0], [0, 0, 0.05], [0.9, 0.24, 0.26]);
    for (const [x, l] of [
      [-0.55, 0.5],
      [0.1, 0.7],
      [0.5, 0.4],
    ])
      A(g, tube(0.11, 0, l, 5), '#dff8ff', [x, -0.9 - l / 2, 0.05]);
  }
  if (w === 'neon') {
    glow(A(g, tube(1.02, 1.02, 0.05, 6), '#3df0e0', [0, 0, -0.02], [PI / 2, 0, 0]));
    A(g, tube(0.88, 0.88, 0.08, 6), '#2a5fc8', [0, 0, 0], [PI / 2, 0, 0]);
    glow(A(g, ring(0.66, 0.035, 6), '#7ff8ff', [0, 0, 0.08], [0, 0, 0]));
  }
  if (w === 'moss') {
    const shape = new THREE.Shape();
    shape.moveTo(-1, 0.85);
    shape.quadraticCurveTo(0, 1.2, 1, 0.85);
    shape.quadraticCurveTo(1.35, -0.85, 0, -1.45);
    shape.quadraticCurveTo(-1.35, -0.85, -1, 0.85);
    const plate = (depth: number) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 });
    A(g, plate(0.16), GOLD, [0, 0.16, -0.1], [0, 0, 0], [1.02, 1.02, 1]);
    A(g, plate(0.12), '#8f3fd0', [0, 0.18, 0.02], [0, 0, 0], [0.84, 0.84, 1]);
  }
  return M.bake(g);
}
