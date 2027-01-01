// The four places you fight in: their colors, light and scenery.
import * as THREE from 'three';
import { ROAD } from './config.ts';
import type { Lane, World } from './levels.ts';
import type { SurfaceName } from './surface.ts';
import { add, bake, box, cap, domeShape, group, spikeShape, SPOTS, tube, ball, type Vec3 } from './models.ts';

export interface Theme {
  sky: string;
  fog: string;
  ground: string;
  /** How far below the road the ground or sea is. */
  groundY: number;
  road: string;
  line: string;
  wall: string;
  wallAccent: string;
  sun: [color: string, strength: number];
  ambient: [sky: string, ground: string, strength: number];
  walkers: string[];
  runners: string[];
  /** What the ground is made of, and the light that catches edges. */
  floor: SurfaceName;
  rim: string;
}

export const THEMES: Record<World, Theme> = {
  bridge: {
    sky: '#8fdcff', fog: '#a9e4ff', ground: '#2fa9ee', groundY: -9, road: '#6d7890', line: '#f4f7ff', wall: '#f3f5fb', wallAccent: '#ff6a3d',
    sun: ['#fff3d6', 2.7], ambient: ['#e2f4ff', '#8d8fb5', 2.3],
    walkers: ['#b02fd6', '#7a3fe0', '#d13bb0'], runners: ['#12b8b0', '#2a8de0', '#19c7a0'],
    floor: 'sea', rim: '#c9efff',
  },
  desert: {
    sky: '#ffb27a', fog: '#ffc48d', ground: '#eeb06c', groundY: -0.62, road: '#8f6d60', line: '#ffe9c4', wall: '#f2cf9c', wallAccent: '#b84a2e',
    sun: ['#ffe0b0', 2.8], ambient: ['#ffe9cf', '#b07a5e', 2.1],
    walkers: ['#b02fd6', '#d8246a', '#7a3fe0'], runners: ['#12b8b0', '#2f9e8f', '#2a8de0'],
    floor: 'sand', rim: '#ffdcae',
  },
  snow: {
    sky: '#cfe8fb', fog: '#e2f1fd', ground: '#f3f9ff', groundY: -0.62, road: '#7f8ea8', line: '#ffffff', wall: '#ffffff', wallAccent: '#4aa3d8',
    sun: ['#ffffff', 2.3], ambient: ['#f4faff', '#a9bcd8', 2.2],
    walkers: ['#2a7de0', '#7a3fe0', '#b02fd6'], runners: ['#e0225f', '#12b8b0', '#d13bb0'],
    floor: 'snow', rim: '#ffffff',
  },
  neon: {
    sky: '#23185a', fog: '#33246f', ground: '#1a1450', groundY: -0.9, road: '#454a78', line: '#a9f0ff', wall: '#5c5fa8', wallAccent: '#ff3d9a',
    sun: ['#d2d8ff', 2.9], ambient: ['#b4b0ff', '#6a58b4', 4.6],
    walkers: ['#d86bff', '#ff5fb8', '#a07bff'], runners: ['#3df0e0', '#5fdcff', '#8dff6a'],
    floor: 'stone', rim: '#8f7bff',
  },
};

const PI = Math.PI;

/** Everything that never moves. `glow` holds the parts that shine at night. */
export function worldModel(world: World, lanes: Lane[]): { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry | null } {
  const theme = THEMES[world];
  const half = lanes[lanes.length - 1].right;
  const side = half + 0.8;
  const g = group();
  const lights = group();
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const between = (a: number, b: number) => a + (b - a) * random();
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  const caps = [...theme.walkers, theme.runners[0]];

  // Road, side walls and the walls between lanes.
  add(g, box(half * 2 + 1.2, 0.6, 150), theme.road, [0, -0.3, -55]);
  const dividers = lanes.slice(0, -1).map((l) => l.right);
  for (const x of dividers) {
    for (let z = 17; z > ROAD.dividerStartZ; z -= 4.2) add(g, box(0.2, 0.02, 2), theme.line, [x, 0.012, z]);
    for (let z = ROAD.dividerStartZ - 1.5; z > -110; z -= 3) add(g, box(0.3, 0.85, 2.94), theme.wall, [x, 0.42, z]);
  }
  for (const e of [-1, 1]) {
    add(g, box(0.14, 0.02, 130), theme.line, [(half + 0.15) * e, 0.012, -45]);
    let i = 0;
    for (let z = 18; z > -110; z -= 3) {
      const color = i++ % 4 === 0 ? theme.wallAccent : theme.wall;
      add(g, box(0.62, 0.8, 2.92), color, [side * e, 0.4, z]);
      add(g, tube(0.31, 0.31, 2.92, 8), color, [side * e, 0.8, z], [PI / 2, 0, 0]);
    }
  }

  const mushroom = (at: Vec3, s: number) => {
    add(g, tube(0.13 * s, 0.2 * s, 1.1 * s, 6), '#efe2f2', [at[0], at[1] + 0.5 * s, at[2]]);
    const shape = random() < 0.65 ? domeShape(0.84, 0.62) : spikeShape(0.55, 1.1);
    cap(g, shape, pick(caps), '#ffd9ef', { at: [at[0], at[1] + 0.98 * s, at[2]], scale: s, seg: s > 1 ? 14 : 10, spots: SPOTS.slice(0, 5) });
  };
  for (let i = 0; i < 24; i++) mushroom([(i % 2 ? 1 : -1) * between(side - 0.1, side + 0.3), 1, between(-60, 6)], between(0.32, 0.7));

  if (world === 'bridge') {
    const up = new THREE.Vector3(0, 1, 0);
    const tower = side + 2.2;
    for (const z of [-26, -70]) {
      for (const e of [-1, 1]) {
        add(g, box(1.3, 46, 1.5), '#ffc93d', [tower * e, 8, z]);
        for (let k = 1; k < 7; k++) {
          for (const q of [-1, 1]) {
            const a = new THREE.Vector3(tower * e, 9 + k * 3, z);
            const b = new THREE.Vector3((side + 0.6) * e, 0.6, z + q * k * 3.4);
            const cable = add(g, tube(0.06, 0.06, 1, 4), '#fff7dc');
            cable.position.copy(a).add(b).multiplyScalar(0.5);
            cable.scale.y = a.distanceTo(b);
            cable.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
          }
        }
        for (let k = 0; k < 2; k++) {
          cap(g, domeShape(1.5, 0.5), pick(caps), '#ffd9ef', {
            at: [e * (tower - 0.9), 3 + k * 5 + (e > 0 ? 2.6 : 0), z + 0.6], turn: [0, 0, e * 0.12], spotScale: 1.4, seg: 14,
          });
        }
      }
      add(g, box(tower * 2, 1.4, 1.2), '#ffc93d', [0, 24, z]);
    }
    for (let i = 0; i < 90; i++) add(g, box(between(1, 4.5), 0.05, 0.22), '#74d2ff', [between(-70, 70), -8.95, between(-100, 16)]);
  } else {
    for (let i = 0; i < 18; i++) mushroom([(i % 2 ? 1 : -1) * (side + between(3, 14)), theme.groundY, between(-70, 6)], between(1.6, 3.8));
  }

  if (world === 'desert') {
    for (let i = 0; i < 18; i++) {
      const c = group(g, [(i % 2 ? 1 : -1) * (side + between(3, 20)), theme.groundY, between(-70, 6)]);
      c.scale.setScalar(between(0.9, 1.6));
      const green = '#4fa35a';
      add(c, tube(0.42, 0.46, 3.4, 9), green, [0, 1.7, 0]);
      add(c, ball(0.42, 9), green, [0, 3.4, 0]);
      for (const e of [-1, 1]) {
        add(c, tube(0.25, 0.25, 0.9, 7), green, [0.6 * e, 1.6 + e * 0.3, 0], [0, 0, PI / 2]);
        add(c, tube(0.26, 0.26, 1.1, 7), green, [1.02 * e, 2.1 + e * 0.3, 0]);
        add(c, ball(0.26, 7), green, [1.02 * e, 2.65 + e * 0.3, 0]);
      }
    }
    for (let i = 0; i < 14; i++) {
      const h = between(7, 16);
      const r = between(4, 9);
      const at: Vec3 = [(i % 2 ? 1 : -1) * (side + between(20, 50)), 0, between(-80, -10)];
      add(g, tube(r * 0.75, r, h, 7), '#d9704a', [at[0], h / 2 - 1, at[2]]);
      add(g, tube(r * 0.77, r * 0.8, h * 0.16, 7), '#f29a5f', [at[0], h * 0.68, at[2]]);
    }
  }
  if (world === 'snow') {
    for (let i = 0; i < 44; i++) {
      const p = group(g, [(i % 2 ? 1 : -1) * (side + between(3, 30)), theme.groundY, between(-75, 6)]);
      p.scale.setScalar(between(1.1, 2.3));
      add(p, tube(0.22, 0.28, 1, 6), '#7a5537', [0, 0.5, 0]);
      for (let k = 0; k < 3; k++) {
        add(p, tube(0, 1.35 - k * 0.3, 1.5, 8), '#3f9a7a', [0, 1.5 + k * 0.95, 0]);
        add(p, tube(0, 0.8 - k * 0.2, 0.8, 8), '#ffffff', [0, 1.92 + k * 0.95, 0]);
      }
    }
  }
  if (world === 'neon') {
    for (let i = 0; i < 34; i++) {
      const e = i % 2 ? 1 : -1;
      const w = between(4, 8);
      const h = between(10, 34);
      const x = e * (side + between(9, 34) + w / 2);
      const z = between(-80, 0);
      add(g, box(w, h, w), pick(['#251c66', '#2d2275', '#1f1858']), [x, h / 2 - 2, z]);
      const color = pick(['#ffd76a', '#6fe8ff', '#ff7ac0']);
      for (let y = 1; y < h - 3; y += 1.7) {
        for (let k = -1; k <= 1; k++) {
          if (random() < 0.5) add(lights, box(w * 0.16, 0.7, 0.06), color, [x + k * w * 0.28, y, z + w / 2 + 0.03]);
          if (random() < 0.5) add(lights, box(0.06, 0.7, w * 0.16), color, [x - e * (w / 2 + 0.03), y, z + k * w * 0.28]);
        }
      }
    }
    for (let z = 2; z > -90; z -= 13) {
      for (const e of [-1, 1]) {
        add(g, tube(0.09, 0.12, 6, 6), '#8f90d8', [(side + 0.6) * e, 3, z]);
        add(g, box(1.7, 0.16, 0.3), '#8f90d8', [(side - 0.1) * e, 6, z]);
        add(lights, box(0.9, 0.16, 0.4), '#9ff6ff', [(side - 0.7) * e, 5.88, z]);
      }
    }
    for (const e of [-1, 1]) add(lights, box(0.08, 0.1, 110), '#ff5fb8', [(side - 0.33) * e, 0.62, -45]);
  }
  add(g, new THREE.PlaneGeometry(400, 300), theme.ground, [0, theme.groundY, -60], [-PI / 2, 0, 0]);
  const surfaces: Record<string, SurfaceName> = {
    [theme.road]: 'asphalt', [theme.line]: 'spot', [theme.ground]: theme.floor, '#efe2f2': 'skin', '#ffc93d': 'paint', '#fff7dc': 'metal',
    '#4fa35a': 'plant', '#3f9a7a': 'plant', '#7a5537': 'wood', '#8f90d8': 'metal', '#74d2ff': 'wet', '#ffffff': 'snow',
  };
  return {
    solid: bake(g, { fallback: 'stone', surfaces, creases: false }),
    glow: lights.children.length ? bake(lights, { fallback: 'glow', creases: false }) : null,
  };
}
