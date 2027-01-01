// The eight bosses. Each world has two: the first shows up straight away, the second closes the world out.
import * as THREE from 'three';
import type { BossId } from './levels.ts';
import {
  add,
  bake,
  ball,
  box,
  cap,
  COLORS,
  domeShape,
  group,
  lathe,
  of,
  oxygenTank,
  pill,
  ring,
  spikeShape,
  SPOTS,
  tube,
  type Vec3,
} from './models.ts';
import type { SurfaceName } from './surface.ts';

const PI = Math.PI;
type O = THREE.Object3D;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- building blocks

/** A smooth limb that follows some points and gets thinner (or thicker) along the way. */
function taper(points: Vec3[], r0: number, r1: number, rows = 18, around = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)));
  const { normals, binormals } = curve.computeFrenetFrames(rows, false);
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const n = V(0, 0, 0);
  // Two extra rows at each end round it off.
  const ring = (t: number, r: number, push: number, tilt: number) => {
    const at = curve.getPoint(t);
    const along = curve.getTangent(t);
    const k = Math.round(t * rows);
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * PI * 2;
      n.copy(normals[k]).multiplyScalar(Math.cos(a)).addScaledVector(binormals[k], Math.sin(a));
      position.push(at.x + n.x * r + along.x * push, at.y + n.y * r + along.y * push, at.z + n.z * r + along.z * push);
      n.multiplyScalar(Math.cos(tilt)).addScaledVector(along, Math.sin(tilt));
      normal.push(n.x, n.y, n.z);
    }
  };
  ring(0, 0.001, -r0 * 0.9, -PI / 2);
  ring(0, r0 * 0.75, -r0 * 0.6, -0.8);
  for (let i = 0; i <= rows; i++) ring(i / rows, r0 + (r1 - r0) * (i / rows), 0, 0);
  ring(1, r1 * 0.75, r1 * 0.6, 0.8);
  ring(1, 0.001, r1 * 0.9, PI / 2);
  for (let i = 0; i < rows + 4; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
const limb = (p: O, points: Vec3[], r0: number, r1: number, color: string, rows = 18) => add(p, taper(points, r0, r1, rows), color);

/** A ball with grooves running down it. */
function ribbed(rx: number, ry: number, rz: number, ribs: number, depth: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, ribs * 6, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i));
    const k = 1 + Math.cos(a * ribs) * depth;
    p.setXYZ(i, p.getX(i) * rx * k, p.getY(i) * ry, p.getZ(i) * rz * k);
  }
  g.computeVertexNormals();
  return g;
}
/** The two halves of a crystal. */
const gem = (r: number, h: number): THREE.BufferGeometry[] => [
  new THREE.CylinderGeometry(0, r, h * 0.35, 6).translate(0, h * 0.825, 0),
  new THREE.CylinderGeometry(r, r * 0.55, h * 0.65, 6).translate(0, h * 0.325, 0),
];
function along(points: Vec3[], n: number, f: (p: THREE.Vector3, t: number, d: THREE.Vector3) => void): void {
  const c = new THREE.CatmullRomCurve3(points.map((p) => V(...p)));
  for (let i = 0; i <= n; i++) f(c.getPoint(i / n), i / n, c.getTangent(i / n));
}
function spike(p: O, at: THREE.Vector3, direction: THREE.Vector3, r: number, h: number, color: string, seg = 7): THREE.Mesh {
  const d = direction.clone().normalize();
  const m = add(p, tube(0, r, h, seg), color);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d);
  m.position.copy(at).addScaledVector(d, h / 2);
  return m;
}
function eye(p: O, x: number, y: number, z: number, r: number, color: string): void {
  add(p, ball(1, 12), COLORS.plum, [x, y, z - 0.05], [0, 0, 0], [r * 1.28, r * 1.28, r * 0.7]);
  of('glow', add(p, ball(1, 12), color, [x, y, z + 0.02], [0, 0, 0], [r, r, r * 0.65]));
  add(p, ball(1, 8), COLORS.plum, [x * 0.94, y - r * 0.08, z + r * 0.58], [0, 0, 0], [r * 0.38, r * 0.38, r * 0.3]);
}
function brow(p: O, x: number, y: number, z: number, w: number, color: string, angle = 0.45): void {
  for (const e of [-1, 1]) add(p, box(w, w * 0.26, 0.22), color, [x * e, y, z], [0, 0, e * angle]);
}
/** Two rows of teeth around a mouth. */
function jaws(p: O, y: number, w: number, h: number, z: number, curve: number, n = 8, r = 0.11): void {
  const lip = (x: number) => h * Math.sqrt(Math.max(0.05, 1 - (x / (w * 1.12)) ** 2));
  for (let i = 0; i < n; i++) {
    const x = -w + (i * 2 * w) / (n - 1);
    add(p, tube(0, r, r * 2.9, 7), '#fffbe8', [x, y + lip(x) - r, z - curve * x * x], [PI, 0, 0]);
    if (i === n - 1) break;
    const q = x + w / (n - 1);
    add(p, tube(0, r * 0.9, r * 2.4, 7), '#fffbe8', [q, y - lip(q) + r, z - curve * q * q + 0.02]);
  }
}
/** A strip of a hazmat suit he tore off someone. */
const scarf = (p: O, r: number, y: number, tilt = 0.3) => add(p, ring(r, 0.13, 30), COLORS.orange, [0, y, 0], [PI / 2, tilt, 0], [1.05, 1, 1.9]);

/** The part that swings. Build it in the same coordinates as `parent`; it turns around `at`. */
function weaponArm(parent: O, at: Vec3): THREE.Group {
  const pivot = group(parent, at);
  pivot.userData.part = 'arm';
  return group(pivot, [-at[0], -at[1], -at[2]]);
}
/** A part that keeps moving by itself: equalizer bars bounce, ice shards orbit. */
function moving(parent: O, kind: Extra['kind'], index: number, at: Vec3): THREE.Group {
  const g = group(parent, at);
  Object.assign(g.userData, { part: kind, index });
  return g;
}

// ---------------------------------------------------------------- Big Bridge

function king(): THREE.Group {
  const g = group();
  const skin = '#dccbf0';
  const { plum, orange, white } = COLORS;
  const spot = '#c8ff5a';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + 0.2;
    const u = Math.sin(a);
    const v = Math.cos(a);
    const q = 0.88 + ((i * 7) % 5) * 0.05;
    limb(
      g,
      [
        [u * 0.5, 0.75, v * 0.5],
        [u * 1.25, 0.42, v * 1.2],
        [u * 1.75 * q, 0.16, v * 1.6 * q],
        [u * 2.15 * q, 0.2, v * 1.95 * q + 0.1],
      ],
      0.38,
      0.11,
      skin,
    );
  }
  const b = group(g, [0, 0.3, 0], [0.08, 0, 0]);
  add(
    b,
    lathe(
      [
        [0.001, 0],
        [1.1, 0.05],
        [1.36, 0.55],
        [1.32, 1.25],
        [1.05, 1.95],
        [0.88, 2.5],
        [0.86, 3.1],
      ],
      24,
    ),
    skin,
  );
  add(b, ball(1, 20), plum, [0, 1.02, 0.95], [0, 0, 0], [1, 0.68, 0.62]);
  add(b, ball(0.5, 12), '#ff5c8a', [0, 0.78, 1.28], [0, 0, 0], [1.05, 0.42, 0.5]);
  const lip = (x: number) => 0.5 * Math.sqrt(Math.max(0.02, 1 - (x / 0.93) ** 2));
  const face = (x: number) => Math.sqrt(1.96 - x * x) + 0.04;
  for (let i = 0; i < 8; i++) {
    const x = -0.74 + i * 0.2114;
    add(b, tube(0, 0.115, 0.34, 7), '#fffbe8', [x, 0.91 + lip(x), face(x)], [PI, 0, 0]);
    const y = x + 0.105;
    if (i < 7) add(b, tube(0, 0.1, 0.27, 7), '#fffbe8', [y, 1.1 - lip(y), face(y) + 0.02]);
  }
  for (const [x, y, r] of [
    [-0.42, 2.18, 0.2],
    [0.42, 2.18, 0.2],
    [0, 2.5, 0.25],
  ]) {
    const z = x ? 0.88 : 0.9;
    add(b, ball(1, 12), plum, [x, y, z - 0.04], [0, 0, 0], [r * 1.3, r * 1.3, r * 0.7]);
    add(b, ball(1, 12), COLORS.eye, [x, y, z + 0.02], [0, 0, 0], [r, r, r * 0.65]);
    add(b, ball(1, 8), plum, [x * 0.9, y - 0.02, z + r * 0.6], [0, 0, 0], [r * 0.36, r * 0.36, r * 0.36]);
  }
  for (const e of [-1, 1]) add(b, box(0.62, 0.15, 0.2), '#8a5fb8', [0.44 * e, 2.46, 1], [0, 0, e * 0.45]);
  add(b, ring(1.2, 0.13, 28), orange, [0, 1.75, 0], [PI / 2, 0.38, 0], [1.04, 0.98, 1.9]);
  const helmet = group(b, [-1.22, 2.32, 0.18], [0.1, -0.5, 0.35]);
  add(helmet, ball(0.5, 14), orange);
  add(helmet, ball(0.42, 14), '#0f3a4c', [0, 0, 0.2], [0, 0, 0], [0.96, 0.84, 0.95]);
  add(helmet, ring(0.39, 0.055), white, [0, 0, 0.32], [0, 0, 0], [1, 0.85, 1]);
  const crown = cap(b, domeShape(2.05, 1.45), '#6a2be0', '#e9c8ff', {
    at: [0, 2.72, -0.04],
    turn: [-0.16, 0, 0.05],
    spotScale: 2,
    spotColor: spot,
    seg: 32,
    ridges: 30,
  });
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * PI * 2;
    const l = 0.12 + ((i * 13) % 7) * 0.06;
    add(crown, pill(0.09, l, 6), spot, [Math.sin(a) * 2.03, -0.02 - l / 2, Math.cos(a) * 2.03]);
    add(crown, ball(0.13, 6), spot, [Math.sin(a) * 2.03, -0.06 - l, Math.cos(a) * 2.03]);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2 + 0.22;
    cap(crown, spikeShape(0.5, 1.25), '#12c9b8', '#c8fff6', {
      at: [Math.sin(a) * 1.02, 1.42, Math.cos(a) * 1.02],
      turn: [Math.cos(a) * 0.32, 0, -Math.sin(a) * 0.32],
      scale: i % 2 ? 0.68 : 0.88,
      spots: SPOTS.slice(0, 4),
      spotScale: 0.55,
      spotColor: '#eafff9',
      seg: 12,
    });
  }
  const left = group(b, [-1.12, 2.05, 0.1], [-0.5, 0, -0.5]);
  add(left, pill(0.34, 0.7), skin, [0, -0.5, 0]);
  const leftLow = group(left, [0, -1, 0], [-0.7, 0, 0]);
  add(leftLow, pill(0.32, 0.55), skin, [0, -0.4, 0]);
  add(leftLow, ball(0.56, 14), skin, [0, -1, 0]);

  // The arm is built hanging straight down, then lifted with the club in the air.
  const arm = group(weaponArm(g, [1.15, 2.35, 0.1]), [1.15, 2.35, 0.1], [-2.2, 0, 0.55]);
  add(arm, pill(0.34, 0.7), skin, [0, -0.5, 0]);
  const low = group(arm, [0, -1, 0], [-0.3, 0, 0]);
  add(low, pill(0.32, 0.55), skin, [0, -0.4, 0]);
  add(low, ball(0.56, 14), skin, [0, -1, 0]);
  const club = group(low, [0, -1, 0.1], [-1.25 + PI, 0, 0]);
  oxygenTank(club, [0, -0.75, 0], 0.6, 2.7);
  return g;
}

function jelly(): THREE.Group {
  const g = group();
  const S = '#cfeef2';
  const b = group(g, [0, 0.2, 0]);
  add(
    b,
    lathe([
      [0.001, 0.9],
      [0.75, 1.0],
      [0.98, 1.6],
      [0.9, 2.5],
      [0.75, 3.3],
      [0.001, 3.5],
    ]),
    S,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.35,
      u = Math.sin(a),
      v = Math.cos(a),
      k = i % 2 ? 1.12 : 0.92;
    const c = i % 2 ? '#2b86c9' : '#1f6fb5';
    limb(
      b,
      [
        [u * 0.6, 1.35, v * 0.6],
        [u * 1.25 * k, 0.75, v * 1.15 * k],
        [u * 1.9 * k, 0.12, v * 1.7 * k],
        [u * 2.5 * k, 0.28, v * 2.1 * k],
        [u * 2.6 * k, 0.75, v * 2.15 * k],
      ],
      0.4,
      0.1,
      c,
      20,
    );
    along(
      [
        [u * 0.6, 1.35, v * 0.6],
        [u * 1.25 * k, 0.75, v * 1.15 * k],
        [u * 1.9 * k, 0.12, v * 1.7 * k],
        [u * 2.5 * k, 0.28, v * 2.1 * k],
      ],
      7,
      (q, t) => {
        if (t > 0.1 && v > -0.3) add(b, ball(1, 8), '#ffb3cf', [q.x + u * 0.05, q.y + 0.3 - t * 0.16, q.z + v * 0.14], [0, 0, 0], [0.11, 0.06, 0.11]);
      },
    );
  }
  add(b, ball(1, 24), '#ffffff', [0, 2.62, 0.55], [0, 0, 0], [0.72, 0.72, 0.6]);
  of('glow', add(b, ball(1, 20), '#ffd93b', [0, 2.58, 0.86], [0, 0, 0], [0.42, 0.42, 0.33]));
  add(b, ball(1, 14), '#2a1a45', [0, 2.56, 1.1], [0, 0, 0], [0.13, 0.3, 0.12]);
  add(b, box(1.5, 0.3, 0.5), '#1f6fb5', [0, 3.16, 0.92], [0.35, 0, -0.16]);
  add(b, ball(1, 20), '#2a1a45', [0, 1.56, 0.62], [0, 0, 0], [0.62, 0.34, 0.45]);
  jaws(b, 1.56, 0.48, 0.26, 1.02, 0.5, 6, 0.09);
  const k = cap(b, domeShape(2.15, 1.95), '#14b5c8', '#d8fbff', {
    at: [0, 3.3, -0.1],
    turn: [-0.14, 0, 0.05],
    spotScale: 2.1,
    spotColor: '#ff8fc0',
    seg: 36,
  });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * PI * 2;
    add(k, ball(0.27, 10), i % 2 ? '#8ef0f5' : '#5fdfeb', [Math.sin(a) * 2.12, -0.02, Math.cos(a) * 2.12]);
    if (i % 2 === 0)
      limb(
        k,
        [
          [Math.sin(a) * 2.05, -0.1, Math.cos(a) * 2.05],
          [Math.sin(a + 0.1) * 2.1, -0.7 - (i % 4) * 0.12, Math.cos(a + 0.1) * 2.1],
          [Math.sin(a) * 1.95, -1.1 - (i % 4) * 0.2, Math.cos(a) * 1.95],
        ],
        0.09,
        0.05,
        '#ffb3cf',
        8,
      );
  }
  for (const [x, y, z, s] of [
    [-1.0, 1.55, 0.95, 1],
    [-0.62, 1.72, 0.9, 0.7],
    [-1.25, 1.2, 1.15, 0.75],
    [1.35, 1.35, -0.2, 1.1],
    [1.1, 1.6, 0.2, 0.75],
  ] as number[][]) {
    const d = V(x, 1.1, z).normalize();
    const m = spike(k, V(x, y - 0.1, z), d, 0.26 * s, 0.34 * s, '#efe6d2', 9);
    m.geometry = tube(0.13 * s, 0.26 * s, 0.34 * s, 9);
    const t = add(k, ball(0.11 * s, 8), '#6b5a4a');
    t.position.copy(V(x, y - 0.1, z)).addScaledVector(d, 0.32 * s);
  }
  limb(
    b,
    [
      [-0.8, 2.2, 0.2],
      [-1.7, 2.0, 0.6],
      [-2.3, 1.5, 1.1],
      [-2.2, 1.0, 1.6],
      [-1.8, 1.1, 1.8],
    ],
    0.36,
    0.16,
    '#2b86c9',
    16,
  );

  const arm = weaponArm(b, [0.8, 2.2, 0.2]);
  limb(
    arm,
    [
      [0.8, 2.2, 0.2],
      [1.9, 2.1, 0.5],
      [2.75, 2.7, 0.8],
      [2.85, 3.5, 0.95],
      [2.6, 3.9, 1.0],
    ],
    0.38,
    0.24,
    '#2b86c9',
    18,
  );
  const w = group(arm, [2.75, 3.55, 1.0], [0.1, -0.25, -0.16]);
  const I = '#4a5372';
  add(w, tube(0.14, 0.16, 3.0, 12), I, [0, 0.9, 0]);
  add(w, ring(0.3, 0.09, 20), I, [0, -0.9, 0]);
  add(w, tube(0.1, 0.1, 1.5, 10), I, [0, -0.3, 0], [0, 0, PI / 2]);
  add(w, ring(1.0, 0.17, 24, PI), I, [0, 1.55, 0]);
  for (const e of [-1, 1]) {
    add(w, tube(0, 0.36, 0.7, 4), I, [1.02 * e, 1.45, 0], [PI, 0, -e * 0.35], [1, 1, 0.55]);
  }
  add(w, ball(0.22, 12), '#ff7a1c', [0, 2.5, 0]);
  return g;
}

// ---------------------------------------------------------------- Dust Road

function cactus(): THREE.Group {
  const g = group();
  const G1 = '#45a657',
    G2 = '#2f8646';
  const b = group(g, [0, 0.35, 0], [0.05, 0, 0]);
  for (const e of [-1, 1]) {
    add(g, pill(0.45, 0.3), G2, [0.68 * e, 0.55, 0.1]);
    add(g, ball(0.55, 14), G2, [0.72 * e, 0.28, 0.3], [0, 0, 0], [1, 0.55, 1.3]);
  }
  add(b, ribbed(1.4, 1.78, 1.3, 14, 0.075), G1, [0, 1.75, 0]);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2;
    for (let j = 0; j < 5; j++) {
      const t = -0.95 + j * 0.47,
        d = V(Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t));
      spike(b, V(d.x * 1.46, 1.75 + d.y * 1.84, d.z * 1.36), d, 0.045, 0.34, '#fff3d0', 5);
    }
  }
  add(b, ball(1, 22), '#2a1a45', [0, 1.35, 0.82], [0, 0, 0], [0.92, 0.5, 0.62]);
  add(b, ball(1, 14), '#ff5c8a', [0, 1.1, 1.12], [0, 0, 0], [0.45, 0.16, 0.25]);
  jaws(b, 1.35, 0.74, 0.38, 1.44, 0.45, 8, 0.11);
  eye(b, -0.48, 2.36, 1.14, 0.26, '#ffe94a');
  eye(b, 0.48, 2.36, 1.14, 0.26, '#ffe94a');
  brow(b, 0.5, 2.72, 1.22, 0.72, '#1d5c31', 0.42);
  scarf(b, 1.42, 0.62, 0.1);
  const k = cap(
    b,
    [
      [2.35, 0],
      [2.42, 0.1],
      [2.25, 0.3],
      [1.8, 0.55],
      [1.45, 0.8],
      [1.05, 1.1],
      [0.55, 1.3],
      [0.001, 1.34],
    ],
    '#c41f56',
    '#ffd0b8',
    {
      at: [0, 2.98, 0],
      turn: [-0.14, 0, -0.07],
      seg: 36,
      spots: [
        [0.36, 0.3, 0.2],
        [0.6, 1.4, 0.17],
        [0.55, 2.6, 0.2],
        [0.6, 3.7, 0.16],
        [0.55, 4.8, 0.2],
        [0.76, 0.9, 0.15],
        [0.78, 3.1, 0.14],
        [0.75, 5.5, 0.14],
      ],
      spotColor: '#ffe7a3',
      spotScale: 1.5,
    },
  );
  for (const [x, y, z, s] of [
    [0.15, 1.34, 0.1, 1.15],
    [-0.75, 1.1, 0.35, 0.8],
    [0.8, 1.02, 0.3, 0.75],
  ] as number[][]) {
    const f = group(k, [x, y, z], [0.25 * (z > 0.2 ? 1 : 0), 0, -x * 0.5]);
    f.scale.setScalar(s);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      add(
        f,
        ball(1, 10),
        i % 2 ? '#ff6fb0' : '#ff8ec4',
        [Math.sin(a) * 0.28, 0.14, Math.cos(a) * 0.28],
        [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6],
        [0.17, 0.3, 0.17],
      );
    }
    add(f, ball(0.17, 12), '#ffd93b', [0, 0.2, 0]);
  }
  const seg = (p: O, pts: Vec3[], r: number) => {
    limb(p, pts, r, r, G1, 16);
    along(pts, 9, (q, t, d) => {
      for (let j = 0; j < 4; j++) {
        const n = V(Math.sin(j * 1.57 + t * 5), 0.2, Math.cos(j * 1.57 + t * 5))
          .cross(d)
          .normalize();
        spike(p, q.clone().addScaledVector(n, r * 0.9), n, 0.04, 0.26, '#fff3d0', 5);
      }
    });
  };
  seg(
    b,
    [
      [-1.2, 1.9, 0],
      [-2.0, 1.75, 0.15],
      [-2.35, 2.0, 0.3],
      [-2.4, 2.75, 0.4],
    ],
    0.4,
  );
  const arm = weaponArm(b, [1.2, 1.9, 0]);
  seg(
    arm,
    [
      [1.2, 1.9, 0],
      [2.05, 1.8, 0.3],
      [2.5, 2.15, 0.55],
      [2.55, 2.9, 0.65],
    ],
    0.4,
  );
  const w = group(arm, [2.55, 3.1, 0.65], [0.15, 0, -0.1]);
  add(w, tube(0.13, 0.16, 1.5, 10), '#8a5a34', [0, 0.45, 0]);
  add(w, ball(0.95, 24), G2, [0, 1.85, 0]);
  for (let i = 0; i < 46; i++) {
    const y = 1 - (i / 45) * 2,
      r = Math.sqrt(1 - y * y),
      a = i * 2.4,
      d = V(Math.cos(a) * r, y, Math.sin(a) * r);
    spike(w, V(0, 1.85, 0).addScaledVector(d, 0.88), d, 0.085, 0.42, '#fff3d0', 6);
  }
  add(w, ball(0.24, 10), '#ff6fb0', [0, 2.85, 0]);
  return g;
}

function worm(): THREE.Group {
  const g = group();
  const A = '#e6ab66',
    B = '#c9793f',
    C = '#a85a30';
  add(
    g,
    lathe(
      [
        [2.9, 0],
        [2.3, 0.22],
        [1.75, 0.55],
        [1.5, 0.5],
        [1.2, 0.0],
      ],
      30,
    ),
    '#eeb06c',
    [0, 0, -1.2],
  );
  for (let i = 0; i < 16; i++) {
    const a = i * 0.4,
      r = 2.0 + (i % 4) * 0.25;
    add(
      g,
      new THREE.DodecahedronGeometry(0.2 + (i % 3) * 0.12),
      i % 2 ? '#d08a55' : '#8f6d60',
      [Math.sin(a) * r, 0.25, -1.2 + Math.cos(a) * r],
      [i, i * 2, 0],
    );
  }
  // Everything above the sand leans back and slams down.
  const arm = weaponArm(g, [0, 0.2, -1.5]);
  const P: Vec3[] = [
    [0, -0.3, -1.3],
    [0.15, 1.2, -1.75],
    [0.1, 2.8, -1.7],
    [0, 4.0, -0.8],
    [0, 4.15, 0.35],
  ];
  along(P, 13, (q, t, d) => {
    const r = 1.42 - Math.abs(t - 0.35) * 0.18;
    const m = add(arm, tube(1, 1, 0.3, 26), A);
    m.scale.set(r, 1, r);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d);
    m.position.copy(q);
    const k = add(arm, ring(1, 0.17, 26), (t * 13) % 2 < 1 ? B : C);
    k.scale.setScalar(r);
    k.quaternion.setFromUnitVectors(V(0, 0, 1), d);
    k.position.copy(q);
    add(arm, ball(1, 12), A, [q.x, q.y, q.z], [0, 0, 0], [r * 0.98, r * 0.98, r * 0.98]);
  });
  const h = group(arm, [0, 4.1, 0.75], [0.22, 0, 0]);
  add(h, ball(1, 30), A, [0, 0, 0], [0, 0, 0], [1.62, 1.55, 0.8]);
  add(h, ring(1.28, 0.34, 36), B, [0, 0, 0.72]);
  add(h, tube(1.16, 0.6, 0.9, 30), '#7a1f3d', [0, 0, 0.42], [PI / 2, 0, 0]);
  add(h, tube(1.02, 1.02, 0.06, 30), '#3a0f22', [0, 0, 0.88], [PI / 2, 0, 0]);
  add(h, ring(0.56, 0.12, 24), '#ff5c8a', [0, 0, 0.94]);
  add(h, ball(0.42, 14), '#1d0813', [0, 0, 0.84], [0, 0, 0], [1, 1, 0.35]);
  for (const [n, r, l, z] of [
    [15, 1.16, 0.44, 1.0],
    [10, 0.66, 0.26, 1.0],
  ] as number[][])
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2,
        d = V(-Math.cos(a), -Math.sin(a), 0.55);
      spike(h, V(Math.cos(a) * r, Math.sin(a) * r, z), d, 0.13 * (l / 0.5), l, '#fffbe8', 7);
    }
  for (const [x, y, r] of [
    [-0.95, 1.12, 0.24],
    [0.95, 1.12, 0.24],
    [-0.42, 1.42, 0.2],
    [0.42, 1.42, 0.2],
    [-1.38, 0.62, 0.17],
    [1.38, 0.62, 0.17],
  ])
    eye(h, x, y, 0.72 - Math.abs(x) * 0.12, r, '#ffe94a');
  const cs = ['#c41f56', '#ffb52e', '#b02fd6'];
  for (let i = 0; i < 9; i++) {
    const a = -0.35 + (i / 8) * (PI + 0.7),
      s = i % 2 ? 0.62 : 0.85;
    const q = group(h, [Math.cos(a) * 1.55, Math.sin(a) * 1.5, -0.35], [0.35 * -1, 0, a - PI / 2]);
    add(q, tube(0.12, 0.17, 0.5, 10), '#f6e3d0', [0, 0.2, 0]);
    cap(q, domeShape(0.84, 0.66), cs[i % 3], '#ffd9ef', { at: [0, 0.42, 0], scale: s, spots: SPOTS.slice(0, 7), spotColor: '#ffe7a3', seg: 20 });
  }
  for (const [x, y, z, s, t] of [
    [-1.25, 2.2, -1.5, 0.8, 1.1],
    [1.35, 1.7, -1.5, 0.95, -1.1],
    [-1.3, 1.1, -1.2, 0.6, 1.2],
    [1.2, 2.9, -1.2, 0.6, -1],
  ] as number[][]) {
    const q = group(arm, [x, y, z], [0.3, 0, t]);
    cap(q, spikeShape(0.55, 1.1), '#ffb52e', '#fff3c4', { scale: s, at: [0, 0.3, 0], spots: SPOTS.slice(0, 5), spotScale: 0.6, seg: 16 });
    add(q, tube(0.1, 0.14, 0.5, 8), '#f6e3d0', [0, 0.1, 0]);
  }
  limb(
    g,
    [
      [2.7, -0.2, -0.4],
      [3.1, 0.8, -0.3],
      [3.3, 1.6, 0.1],
      [3.1, 2.1, 0.5],
    ],
    0.5,
    0.18,
    B,
    12,
  );
  spike(g, V(3.1, 2.1, 0.5), V(-0.5, 0.7, 0.7), 0.24, 0.9, '#fffbe8', 9);
  add(
    g,
    lathe(
      [
        [1.1, 0],
        [0.85, 0.22],
        [0.5, 0.3],
        [0.3, 0],
      ],
      18,
    ),
    '#eeb06c',
    [2.7, 0, -0.4],
  );
  return g;
}

// ---------------------------------------------------------------- Snow Pass

function yeti(): THREE.Group {
  const g = group();
  const F = '#eef6ff',
    F2 = '#cfe2f5',
    SK = '#7fb0e0';
  const tuft = (p: O, n: number, r: number, y: number, z0: number, l: number, c: string, off = 0, zs = 0.9, front = false) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * PI * 2;
      if (front && Math.cos(a) > 0.72) continue;
      const d = V(Math.sin(a) * 0.3, -1, Math.cos(a) * 0.3);
      spike(p, V(Math.sin(a) * r, y, z0 + Math.cos(a) * r * zs), d, 0.36, l, c, 8);
    }
  };
  for (const e of [-1, 1]) {
    add(g, pill(0.55, 0.4), F, [0.78 * e, 0.75, 0]);
    tuft(group(g, [0.78 * e, 0, 0]), 9, 0.5, 0.75, 0, 0.5, F2);
    add(g, ball(0.6, 16), SK, [0.82 * e, 0.24, 0.35], [0, 0, 0], [1, 0.5, 1.45]);
    for (const k of [-1, 0, 1]) spike(g, V(0.82 * e + k * 0.28, 0.16, 1.1), V(k * 0.15, -0.05, 1), 0.1, 0.3, '#ffffff');
  }
  const b = group(g, [0, 0.2, 0], [0.08, 0, 0]);
  add(b, ball(1, 30), F, [0, 2.0, 0], [0, 0, 0], [1.6, 1.55, 1.3]);
  add(b, ball(1, 24), SK, [0, 1.75, 0.45], [0, 0, 0], [1.0, 1.05, 0.98]);
  add(b, ball(1, 24), F, [0, 2.95, 0.05], [0, 0, 0], [1.75, 0.95, 1.2]);
  tuft(b, 20, 1.36, 1.3, 0, 0.7, F2, 0, 0.9, true);
  tuft(b, 20, 1.5, 1.75, -0.05, 0.7, F, 0.5, 0.85, true);
  tuft(b, 22, 1.55, 2.25, -0.05, 0.7, F2, 0, 0.82, true);
  tuft(b, 24, 1.62, 2.8, 0, 0.72, F, 0.5, 0.78);
  scarf(b, 1.28, 3.28, 0.12);
  add(b, box(0.42, 1.0, 0.14), '#ff7a1c', [0.62, 2.72, 1.3], [-0.1, 0, 0.18]);
  add(b, box(0.44, 0.14, 0.16), '#ffffff', [0.69, 2.42, 1.34], [-0.1, 0, 0.18]);
  const h = group(b, [0, 3.72, 0.35]);
  add(h, ball(1, 26), F, [0, 0, 0], [0, 0, 0], [1.08, 0.95, 0.95]);
  add(h, ball(1, 24), SK, [0, -0.08, 0.42], [0, 0, 0], [0.84, 0.72, 0.62]);
  eye(h, -0.33, 0.16, 0.96, 0.19, '#c9fbff');
  eye(h, 0.33, 0.16, 0.96, 0.19, '#c9fbff');
  brow(h, 0.35, 0.42, 1.0, 0.58, F, 0.42);
  add(h, ball(0.13, 10), '#3f6fa8', [0, -0.08, 1.05], [0, 0, 0], [1.3, 0.8, 0.8]);
  add(h, ball(1, 18), '#2a1a45', [0, -0.4, 0.78], [0, 0, 0], [0.52, 0.2, 0.3]);
  for (const e of [-1, 1]) spike(h, V(0.34 * e, -0.5, 1.0), V(e * 0.12, 1, 0.25), 0.12, 0.46, '#fffbe8');
  for (const x of [-0.12, 0.12]) spike(h, V(x, -0.52, 1.08), V(0, 1, 0), 0.07, 0.17, '#fffbe8');
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) spike(h, V(e * 0.85, 0.1 - i * 0.18, 0.5), V(e * 0.7, -0.8, 0.5), 0.17, 0.45, F2, 6);
  const k = cap(h, domeShape(1.75, 1.35), '#1f6fd6', '#d8ecff', {
    at: [0, 0.5, -0.1],
    turn: [-0.18, 0, 0.06],
    spotScale: 1.7,
    spotColor: '#bdf3ff',
    spots: SPOTS.slice(0, 5),
    seg: 32,
  });
  add(
    k,
    lathe(
      [
        [1.42, 0.78],
        [1.5, 0.92],
        [1.15, 1.25],
        [0.6, 1.5],
        [0.001, 1.58],
      ],
      28,
    ),
    '#ffffff',
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    add(k, ball(0.27, 10), '#ffffff', [Math.sin(a) * 1.38, 0.8 - (i % 2) * 0.1, Math.cos(a) * 1.38]);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2;
    spike(k, V(Math.sin(a) * 1.72, 0.05, Math.cos(a) * 1.72), V(0, -1, 0), 0.1, 0.35 + ((i * 7) % 5) * 0.12, '#bdf3ff', 6);
  }
  const reach = (p: O, pts: Vec3[]) => {
    limb(p, pts, 0.56, 0.44, F, 12);
    along(pts, 4, (q, t) => {
      if (t > 0.1)
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * PI * 2;
          spike(p, V(q.x + Math.sin(a) * 0.42, q.y, q.z + Math.cos(a) * 0.42), V(Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35), 0.26, 0.45, F2, 7);
        }
    });
    const e = pts[pts.length - 1];
    add(p, ball(0.66, 18), SK, e);
    for (const q of [-0.3, 0, 0.3]) add(p, ball(0.24, 10), SK, [e[0] + q, e[1] - 0.1, e[2] + 0.55]);
  };
  reach(b, [
    [-1.45, 2.95, 0.1],
    [-2.3, 2.3, 0.4],
    [-2.55, 1.4, 0.9],
    [-2.4, 0.75, 1.25],
  ]);
  const arm = weaponArm(b, [1.45, 2.95, 0.1]);
  reach(arm, [
    [1.45, 2.95, 0.1],
    [2.35, 2.9, 0.3],
    [2.85, 3.3, 0.7],
    [2.9, 3.9, 0.95],
  ]);
  const w = group(arm, [2.9, 3.9, 0.95], [0.15, 0, -0.12]);
  add(w, tube(0.2, 0.26, 2.4, 10), '#7a5537', [0, 0.3, 0]);
  for (let i = 0; i < 3; i++) {
    add(w, tube(0, 1.05 - i * 0.22, 1.2, 9), '#3f9a7a', [0, 1.6 + i * 0.68, 0]);
    add(w, tube(0, 0.62 - i * 0.14, 0.66, 9), '#ffffff', [0, 1.9 + i * 0.68, 0]);
  }
  for (let i = 0; i < 6; i++) spike(w, V(0, -0.85, 0), V(Math.sin(i), -0.5, Math.cos(i)), 0.1, 0.5, '#7a5537', 5);
  return g;
}

function queen(): THREE.Group {
  const g = group();
  const tiers: [number, number, number, string, string][] = [
    [2.35, 1.5, 0.55, '#1f63c9', '#bdf3ff'],
    [1.9, 1.3, 1.35, '#3f8fe8', '#e4faff'],
    [1.45, 1.1, 2.1, '#7dc0f7', '#ffffff'],
    [1.0, 0.85, 2.78, '#c6e8ff', '#7dc0f7'],
  ];
  add(
    g,
    lathe([
      [1.5, 0],
      [1.3, 0.3],
      [0.9, 1.5],
      [0.45, 3.2],
      [0.001, 3.3],
    ]),
    '#9fd0f5',
  );
  tiers.forEach(([r, h, y, c, s], n) => {
    const k = cap(g, domeShape(r, h), c, '#eaf7ff', {
      at: [0, y, 0],
      spotColor: s,
      spotScale: r * 0.72,
      spots: n < 3 ? SPOTS.slice(0, 5).map(([a, b, q]) => [a * 0.7, b + n, q]) : [],
      seg: 34,
    });
    const N = Math.round(r * 9);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * PI * 2;
      spike(
        k,
        V(Math.sin(a) * r, 0.04, Math.cos(a) * r),
        V(Math.sin(a) * 0.15, -1, Math.cos(a) * 0.15),
        0.1,
        0.26 + ((i * 5) % 4) * 0.11,
        '#d4f6ff',
        6,
      );
    }
  });
  const b = group(g, [0, 3.35, 0]);
  add(
    b,
    lathe([
      [0.42, 0],
      [0.34, 0.35],
      [0.5, 0.85],
      [0.42, 1.1],
      [0.2, 1.25],
    ]),
    '#e9f2ff',
  );
  add(b, ring(0.4, 0.1, 24), '#ff7a1c', [0, 0.36, 0], [PI / 2, 0.15, 0]);
  const h = group(b, [0, 1.72, 0.05], [0.05, 0, -0.06]);
  add(h, ball(1, 26), '#eef4ff', [0, 0, 0], [0, 0, 0], [0.66, 0.68, 0.6]);
  for (const e of [-1, 1]) {
    add(h, ball(1, 14), '#2a1a45', [0.25 * e, 0.05, 0.5], [0, 0, e * 0.35], [0.2, 0.13, 0.12]);
    of('glow', add(h, ball(1, 12), '#ff6fd0', [0.25 * e, 0.05, 0.56], [0, 0, e * 0.35], [0.14, 0.09, 0.09]));
    add(h, box(0.36, 0.06, 0.1), '#3f6fb8', [0.26 * e, 0.24, 0.53], [0, 0, e * 0.42]);
  }
  add(h, ball(1, 12), '#2a1a45', [0, -0.28, 0.5], [0, 0, 0], [0.24, 0.1, 0.12]);
  for (const e of [-1, 1]) spike(h, V(0.12 * e, -0.22, 0.61), V(0, -1, 0), 0.045, 0.16, '#ffffff', 6);
  const k = cap(
    h,
    [
      [1.25, 0],
      [1.3, 0.1],
      [1.05, 0.34],
      [0.75, 0.6],
      [0.5, 1.0],
      [0.28, 1.5],
      [0.001, 1.95],
    ],
    '#1f4fb8',
    '#d8ecff',
    { at: [0, 0.38, -0.05], turn: [-0.16, 0, 0.04], spotColor: '#bdf3ff', spotScale: 0.95, seg: 30 },
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2,
      s = i % 2 ? 0.7 : 1.05;
    const q = group(k, [Math.sin(a) * 0.95, 0.35, Math.cos(a) * 0.95], [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3]);
    q.scale.setScalar(s);
    for (const o of gem(0.16, 0.95)) of('glow', add(q, o, i % 2 ? '#8ff0ff' : '#d0fbff'));
  }
  limb(
    b,
    [
      [-0.42, 0.85, 0],
      [-1.0, 0.6, 0.4],
      [-1.55, 0.95, 0.9],
    ],
    0.16,
    0.12,
    '#e9f2ff',
    12,
  );
  for (let i = -1; i < 2; i++) spike(b, V(-1.55, 0.95, 0.9), V(-0.5 + i * 0.35, 0.8, 0.5), 0.05, 0.34, '#e9f2ff', 6);
  for (let i = 0; i < 5; i++) {
    const q = group(b, [-1.75 + Math.sin(i * 1.26) * 0.55, 1.75 + Math.cos(i * 1.26) * 0.55, 1.05], [0, i, -i * 1.26]);
    for (const o of gem(0.13, 0.55)) of('glow', add(q, o, '#a8f4ff'));
  }

  const arm = weaponArm(b, [0.42, 0.85, 0]);
  limb(
    arm,
    [
      [0.42, 0.85, 0],
      [1.1, 0.45, 0.35],
      [1.75, 0.6, 0.75],
    ],
    0.16,
    0.12,
    '#e9f2ff',
    12,
  );
  const w = group(arm, [1.8, 0.6, 0.78], [0.06, 0, -0.08]);
  add(w, tube(0.09, 0.12, 5.2, 10), '#3f6fb8', [0, -0.55, 0]);
  const t = group(w, [0, 2.0, 0]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2,
      c = i === 6;
    const q = group(t, [0, 0, 0], c ? [0, 0, 0] : [Math.cos(a) * 0.75, 0, -Math.sin(a) * 0.75]);
    q.scale.setScalar(c ? 1.3 : 0.85);
    for (const o of gem(0.26, 1.35)) of('glow', add(q, o, c ? '#d0fbff' : '#6fdcff'));
  }
  add(t, ring(0.34, 0.1, 20), '#c6e8ff', [0, 0.05, 0], [PI / 2, 0, 0]);
  // Ice shards drift around her.
  const shards = moving(g, 'orbit', 0, [0, 0, 0]);
  for (let i = 0; i < 8; i++) {
    const a = i * 0.85 + 0.3,
      q = group(shards, [Math.sin(a) * 2.9, 1.3 + ((i * 3) % 5) * 0.5, Math.cos(a) * 1.9], [0.3, a, 0.4]);
    for (const o of gem(0.14, 0.6 + (i % 3) * 0.15)) of('glow', add(q, o, '#a8f4ff'));
  }
  return g;
}

// ---------------------------------------------------------------- Neon City

function dj(): THREE.Group {
  const g = group();
  const S = '#dccbf0',
    P = '#ff3d8b',
    C = '#3df0e0',
    Y = '#fff27a',
    D = '#241a52';
  for (const e of [-1, 1]) {
    limb(
      g,
      [
        [0.55 * e, 1.3, 0],
        [0.75 * e, 0.8, 0.1],
        [0.8 * e, 0.4, 0.15],
      ],
      0.4,
      0.34,
      D,
      6,
    );
    add(g, pill(0.38, 0.62), '#ffffff', [0.84 * e, 0.32, 0.45], [PI / 2, 0, 0]);
    add(g, box(0.86, 0.16, 1.5), '#ffffff', [0.84 * e, 0.09, 0.45]);
    of('glow', add(g, box(0.9, 0.06, 1.54), e > 0 ? P : C, [0.84 * e, 0.16, 0.45]));
    add(g, box(0.5, 0.12, 0.3), P, [0.84 * e, 0.68, 0.55], [0.3, 0, 0]);
  }
  const b = group(g, [0, 0.75, 0], [0.05, 0, 0]);
  add(
    b,
    lathe([
      [0.001, 0.1],
      [1.05, 0.2],
      [1.3, 0.75],
      [1.2, 1.5],
      [0.95, 2.15],
      [0.9, 3.0],
      [0.001, 3.1],
    ]),
    S,
  );
  add(
    b,
    lathe([
      [1.1, 0.15],
      [1.38, 0.7],
      [1.3, 1.45],
      [1.08, 1.95],
      [1.0, 1.9],
      [1.0, 0.2],
    ]),
    D,
  );
  add(b, ring(1.12, 0.12), '#ff7a1c', [0, 1.95, 0], [PI / 2, 0, 0]);
  add(b, box(1.75, 0.95, 0.22), '#120c33', [0, 1.02, 1.28], [-0.05, 0, 0]); // The equalizer bars bounce on their own.
  for (let i = 0; i < 7; i++) {
    const bar = moving(b, 'bounce', i, [-0.69 + i * 0.23, 0.64, 1.42]);
    for (let k = 0; k < 5; k++) of('glow', add(bar, box(0.17, 0.1, 0.06), k > 3 ? P : k > 2 ? Y : C, [0, 0.06 + k * 0.155, -k * 0.008]));
  }

  const sh = group(b, [0, 2.42, 0.86]);
  add(sh, box(1.95, 0.62, 0.26), '#120c33', [0, 0, 0.12]);
  for (let k = 0; k < 4; k++) for (const e of [-1, 1]) of('glow', add(sh, box(0.8, 0.07, 0.06), k % 2 ? P : C, [0.46 * e, 0.2 - k * 0.135, 0.27]));
  add(b, ball(1, 20), '#2a1a45', [0, 1.84, 0.72], [0, 0, 0], [0.66, 0.24, 0.5]);
  for (let i = 0; i < 6; i++)
    add(b, box(0.17, 0.17, 0.08), i === 1 || i === 4 ? '#ffc21a' : '#ffffff', [-0.44 + i * 0.176, 1.92, 1.16 - Math.abs(i - 2.5) ** 2 * 0.022]);
  const k = cap(b, domeShape(2.1, 1.5), P, '#ffd0e8', { at: [0, 2.78, -0.05], turn: [-0.12, 0, 0.05], spotScale: 1.9, spotColor: Y, seg: 36 });
  for (const [r, y, c] of [[2.16, 0.12, C]] as [number, number, string][]) of('glow', add(k, ring(r, 0.07, 48), c, [0, y, 0], [PI / 2, 0, 0]));
  add(b, ring(2.34, 0.19, 40, PI), '#120c33', [0, 2.75, -0.05], [0, 0, 0], [1, 0.8, 1]);
  of('glow', add(b, ring(2.34, 0.075, 40, PI), C, [0, 2.75, 0.13], [0, 0, 0], [1, 0.8, 1]));
  for (const e of [-1, 1]) {
    add(b, tube(0.86, 0.86, 0.5, 26), '#33277a', [2.3 * e, 2.5, 0.1], [0, 0, PI / 2]);
    add(b, tube(0.7, 0.84, 0.28, 26), '#ff7ab2', [1.92 * e, 2.5, 0.1], [0, 0, (PI / 2) * e]);
    of('glow', add(b, ring(0.6, 0.08, 28), e > 0 ? P : C, [2.57 * e, 2.5, 0.1], [0, PI / 2, 0]));
    of('glow', add(b, ball(0.2, 12), Y, [2.55 * e, 2.5, 0.1], [0, 0, 0], [0.5, 1, 1]));
  }
  limb(
    b,
    [
      [-1.1, 1.85, 0.1],
      [-1.9, 1.1, 0.5],
      [-2.5, 1.2, 1.2],
      [-2.5, 1.5, 1.5],
    ],
    0.33,
    0.28,
    S,
    12,
  );
  add(b, ball(0.42, 14), S, [-2.5, 1.55, 1.55]);
  for (const q of [-0.14, 0.14]) add(b, pill(0.1, 0.4, 8), S, [-2.5 + q, 2.05, 1.6], [0, 0, -q * 1.6]);

  const arm = weaponArm(b, [1.1, 1.85, 0.1]);
  limb(
    arm,
    [
      [1.1, 1.85, 0.1],
      [2.0, 1.7, 0.4],
      [2.7, 2.2, 0.9],
      [2.85, 2.75, 1.1],
    ],
    0.33,
    0.28,
    S,
    12,
  );
  add(arm, ball(0.44, 14), S, [2.85, 2.8, 1.12]);
  const w = group(arm, [2.85, 4.3, 1.2], [0.0, -0.3, -0.1]);
  add(w, tube(1.5, 1.5, 0.12, 48), '#120c33', [0, 0, 0], [PI / 2, 0, 0]);
  for (const r of [1.3, 1.1, 0.9, 0.72]) add(w, ring(r, 0.022, 48), '#4d3f95', [0, 0, 0.07]);
  of('glow', add(w, tube(0.5, 0.5, 0.15, 30), P, [0, 0, 0], [PI / 2, 0, 0]));
  add(w, tube(0.1, 0.1, 0.18, 14), '#ffffff', [0, 0, 0], [PI / 2, 0, 0]);
  of('glow', add(w, ring(1.5, 0.055, 48), C));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * PI * 2;
    spike(w, V(Math.cos(a) * 1.48, Math.sin(a) * 1.48, 0), V(Math.cos(a), Math.sin(a), 0), 0.12, 0.26, '#cfd6e6', 4);
  }
  return g;
}

function mecha(): THREE.Group {
  const g = group();
  const M = '#9aa5e6',
    N = '#6670c4',
    D = '#2a2468',
    P = '#ff3d9a',
    C = '#3df0e0',
    Y = '#fff27a';
  for (const e of [-1, 1]) {
    add(g, box(1.15, 0.42, 1.7), N, [1.05 * e, 0.22, 0.25]);
    for (const q of [-0.34, 0, 0.34]) add(g, box(0.26, 0.3, 0.5), M, [1.05 * e + q, 0.16, 1.2]);
    add(g, box(0.5, 1.3, 0.6), M, [1.05 * e, 0.95, -0.15], [0.35, 0, 0]);
    add(g, tube(0.36, 0.36, 0.72, 18), D, [1.0 * e, 1.5, -0.35], [0, 0, PI / 2]);
    of('glow', add(g, ring(0.24, 0.05, 20), P, [1.38 * e, 1.5, -0.35], [0, PI / 2, 0]));
    add(g, box(0.5, 1.0, 0.6), N, [0.85 * e, 1.85, 0], [-0.5, 0, e * -0.15]);
    of('glow', add(g, box(0.1, 0.9, 0.06), C, [1.05 * e, 0.95, 0.2], [0.35, 0, 0]));
  }
  const b = group(g, [0, 1.9, 0], [0.04, 0, 0]);
  add(b, tube(1.5, 1.05, 1.55, 8), M, [0, 0.95, 0], [0, PI / 8, 0]);
  add(b, tube(1.62, 1.55, 0.3, 8), N, [0, 1.8, 0], [0, PI / 8, 0]);
  add(b, tube(1.1, 0.8, 0.35, 8), D, [0, 0.05, 0], [0, PI / 8, 0]);
  add(b, tube(0.62, 0.62, 0.2, 28), D, [0, 0.98, 1.24], [PI / 2 - 0.25, 0, 0]);
  of('glow', add(b, tube(0.44, 0.44, 0.24, 28), P, [0, 0.98, 1.26], [PI / 2 - 0.25, 0, 0]));
  add(b, ring(0.6, 0.09, 30), '#cfd6e6', [0, 0.96, 1.34], [-0.25, 0, 0]);
  for (let i = 0; i < 6; i++)
    for (const e of [-1, 1])
      if (i < 3) add(b, box(0.16, 0.46, 0.06), i % 2 ? D : '#ffc21a', [e * (0.84 + i * 0.16), 1.0, 1.24 - i * 0.14], [-0.2, e * 0.7, 0.3]);
  for (const e of [-1, 1]) {
    add(b, ball(0.68, 20), N, [1.85 * e, 1.5, 0]);
    add(b, box(0.9, 0.28, 1.2), '#ff7a1c', [1.9 * e, 2.05, 0], [0, 0, -e * 0.2]);
    of('glow', add(b, box(0.94, 0.06, 1.24), Y, [1.9 * e, 1.92, 0], [0, 0, -e * 0.2]));
    add(b, tube(0.16, 0.2, 1.1, 12), '#cfd6e6', [0.75 * e, 2.1, -1.25], [-0.3, 0, e * -0.15]);
    of('glow', add(b, tube(0.17, 0.17, 0.1, 12), '#ff8a3d', [0.83 * e, 2.66, -1.42], [-0.3, 0, e * -0.15]));
  }
  const c = group(b, [0, 1.95, 0]);
  add(c, tube(1.15, 1.35, 0.3, 24), D);
  add(
    c,
    lathe(
      [
        [0.45, 0.1],
        [0.55, 0.45],
        [0.42, 1.0],
        [0.3, 1.05],
      ],
      20,
    ),
    '#dccbf0',
    [0, 0, 0.15],
  );
  eye(c, -0.19, 0.72, 0.6, 0.13, Y);
  eye(c, 0.19, 0.72, 0.6, 0.13, Y);
  brow(c, 0.2, 0.92, 0.64, 0.34, '#8a5fb8', 0.42);
  add(c, box(0.3, 0.1, 0.06), '#2a1a45', [0, 0.47, 0.68]);
  for (const q of [-0.07, 0.07]) add(c, box(0.06, 0.07, 0.04), '#ffffff', [q, 0.5, 0.71]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.52;
    add(c, pill(0.055, 1.05, 8), '#cfd6e6', [Math.sin(a) * 1.18, 0.66, Math.cos(a) * 1.18], [Math.cos(a) * 0.02, 0, 0]);
  }
  const k = cap(c, domeShape(1.95, 1.25), '#7a3fe0', '#3b4179', { at: [0, 1.25, 0], turn: [-0.08, 0, 0], spots: [], seg: 10 });
  add(k, tube(2.02, 2.02, 0.16, 10), '#cfd6e6', [0, 0.06, 0]);
  for (const [a, r, y, s] of [
    [0.3, 1.5, 0.74, 0.3],
    [1.5, 1.55, 0.7, 0.24],
    [-0.75, 1.4, 0.82, 0.24],
    [2.8, 1.5, 0.74, 0.3],
    [4.2, 1.5, 0.74, 0.28],
    [0.9, 0.85, 1.14, 0.2],
    [-0.2, 0.7, 1.2, 0.2],
  ] as number[][]) {
    const d = V(Math.sin(a) * 0.7, 0.75, Math.cos(a) * 0.7).normalize();
    const m = of('glow', add(k, tube(s, s, 0.1, 18), P));
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d);
    m.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
  }
  for (const e of [-1, 1]) {
    add(k, tube(0.03, 0.05, 1.1, 6), '#cfd6e6', [0.5 * e, 1.6, -0.2], [0, 0, -e * 0.3]);
    of('glow', add(k, ball(0.12, 10), e > 0 ? P : C, [0.67 * e, 2.15, -0.2]));
  }
  limb(
    b,
    [
      [-1.95, 1.3, 0.1],
      [-2.4, 0.7, 0.4],
      [-2.45, 0.35, 0.9],
    ],
    0.36,
    0.34,
    M,
    8,
  );
  const cl = group(b, [-2.45, 0.3, 1.2]);
  add(cl, tube(0.5, 0.42, 0.6, 16), N, [0, 0, 0], [PI / 2, 0, 0]);
  of('glow', add(cl, ring(0.46, 0.05, 24), C, [0, 0, 0.3]));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.5;
    limb(
      cl,
      [
        [Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0.3],
        [Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.75],
        [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1.25],
      ],
      0.17,
      0.07,
      '#cfd6e6',
      8,
    );
  }

  const arm = weaponArm(b, [1.95, 1.3, 0.1]);
  limb(
    arm,
    [
      [1.95, 1.3, 0.1],
      [2.65, 1.5, 0.4],
      [2.95, 2.1, 0.8],
    ],
    0.36,
    0.34,
    M,
    8,
  );
  const w = group(arm, [2.95, 2.2, 0.85], [0.1, 0.35, 0.1]);
  add(w, tube(0.16, 0.16, 2.3, 14), '#cfd6e6', [0, 0.7, 0]);
  add(w, tube(0.72, 0.72, 1.9, 20), N, [0, 2.05, 0], [0, 0, PI / 2]);
  for (const e of [-1, 1]) {
    add(w, tube(0.82, 0.82, 0.32, 20), '#cfd6e6', [0.95 * e, 2.05, 0], [0, 0, PI / 2]);
    of('glow', add(w, ring(0.52, 0.08, 28), P, [1.13 * e, 2.05, 0], [0, PI / 2, 0]));
  }
  of('glow', add(w, tube(0.745, 0.745, 0.2, 24), Y, [0, 2.05, 0], [0, 0, PI / 2]));
  return g;
}

// ---------------------------------------------------------------- putting them together

export interface Extra {
  kind: 'bounce' | 'orbit';
  index: number;
  geometry: THREE.BufferGeometry;
  at: THREE.Vector3;
}
export interface BossModel {
  body: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  /** Where the arm is attached. */
  shoulder: THREE.Vector3;
  extras: Extra[];
  /** Evens out the sizes, so they all fill the lane about the same. */
  size: number;
  /** How far the weapon arm turns when he pulls back, and when he hits. */
  back: number;
  slam: number;
}
interface Recipe {
  build: () => THREE.Group;
  size: number;
  back?: number;
  slam?: number;
  surfaces?: Record<string, SurfaceName>;
}

const RECIPES: Record<BossId, Recipe> = {
  king: { build: king, size: 1 },
  jelly: {
    build: jelly,
    size: 0.84,
    surfaces: {
      '#2b86c9': 'wet',
      '#1f6fb5': 'wet',
      '#8ef0f5': 'wet',
      '#5fdfeb': 'wet',
      '#ffb3cf': 'wet',
      '#4a5372': 'metal',
      '#efe6d2': 'stone',
      '#ffffff': 'wet',
    },
  },
  cactus: {
    build: cactus,
    size: 1.05,
    surfaces: { '#45a657': 'plant', '#2f8646': 'plant', '#1d5c31': 'plant', '#fff3d0': 'bone', '#8a5a34': 'wood' },
  },
  worm: { build: worm, back: 0.35, slam: 0.95, size: 0.95, surfaces: { '#eeb06c': 'sand', '#d08a55': 'stone', '#8f6d60': 'stone', '#ff5c8a': 'wet' } },
  yeti: {
    build: yeti,
    size: 0.9,
    surfaces: { '#eef6ff': 'fur', '#cfe2f5': 'fur', '#bdf3ff': 'ice', '#ffffff': 'snow', '#7a5537': 'wood', '#3f9a7a': 'plant' },
  },
  queen: { build: queen, size: 0.88, surfaces: { '#d4f6ff': 'ice', '#3f6fb8': 'metal', '#c6e8ff': 'cap', '#ffffff': 'bone' } },
  dj: {
    build: dj,
    size: 1,
    surfaces: {
      '#120c33': 'paint',
      '#241a52': 'cloth',
      '#ff7ab2': 'rubber',
      '#4d3f95': 'paint',
      '#cfd6e6': 'metal',
      '#33277a': 'paint',
      '#ffffff': 'rubber',
      '#ffc21a': 'metal',
    },
  },
  mecha: {
    build: mecha,
    size: 0.95,
    surfaces: { '#9aa5e6': 'steel', '#6670c4': 'steel', '#2a2468': 'rubber', '#cfd6e6': 'metal', '#ffc21a': 'paint', '#3b4179': 'steel' },
  },
};

const finished = new Map<BossId, BossModel>();

/** Builds a boss the first time he is needed. */
export function bossModel(id: BossId): BossModel {
  const done = finished.get(id);
  if (done) return done;
  const { build, size, surfaces, back = 0.75, slam = 1.45 } = RECIPES[id];
  const options = { fallback: 'skin' as const, surfaces };
  const root = build();
  root.updateMatrixWorld(true);
  const loose: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData.part) loose.push(o);
  });
  const at = new THREE.Vector3();
  let arm = new THREE.BufferGeometry();
  const shoulder = new THREE.Vector3();
  const extras: Extra[] = [];
  for (const part of loose) {
    // Take it off the body but keep the way it was turned.
    at.setFromMatrixPosition(part.matrixWorld);
    const world = part.matrixWorld.clone().setPosition(0, 0, 0);
    part.removeFromParent();
    world.decompose(part.position, part.quaternion, part.scale);
    const geometry = bake(part, options);
    if (part.userData.part === 'arm') {
      arm = geometry;
      shoulder.copy(at);
    } else extras.push({ kind: part.userData.part, index: part.userData.index, geometry, at: at.clone() });
  }
  const model: BossModel = { body: bake(root, options), arm, shoulder, extras, size, back, slam };
  finished.set(id, model);
  return model;
}
