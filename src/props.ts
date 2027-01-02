// Things that bosses put on the road. King Cap's mushrooms are here. Captain Jelly's bubbles are drawn by art/make.py.
import * as THREE from 'three';
import * as M from './models.ts';

/** King Cap's healer: a glowing cap with a white cross, and a few of his crystals. */
export function healer(): THREE.BufferGeometry {
  const { add, group, ball, box, lathe, cap, domeShape, tube, of } = M;
  const g = group();
  add(g, lathe([[0.001, 0], [0.62, 0.02], [0.5, 0.4], [0.4, 0.9], [0.46, 1.5]], 14), '#efe2f2');
  for (const e of [-1, 1]) {
    add(g, ball(1, 10), M.COLORS.plum, [0.17 * e, 0.92, 0.38], [0, 0, 0], [0.09, 0.15, 0.06]);
    add(g, tube(0, 0.17, 0.75, 5), '#3df0c0', [0.72 * e, 0.3, 0.1], [0, 0, -e * 0.5]);
  }
  add(g, tube(0, 0.14, 0.5, 5), '#12b8b0', [0.5, 0.2, 0.45], [0.3, 0, -0.25]);
  const c = cap(g, domeShape(1.25, 1.05), '#4fc81c', '#e8ffb0', { at: [0, 1.4, 0], turn: [0.12, 0, 0.04], seg: 24, ridges: 18, spots: [] });
  // The cross faces the squad.
  const cross = group(c, [0, 0.58, 0.98], [-0.62, 0, 0]);
  of('glow', add(cross, box(0.86, 0.3, 0.16), '#ffffff'));
  of('glow', add(cross, box(0.3, 0.86, 0.16), '#ffffff'));
  return M.bake(g);
}

/** DJ Spore's speaker, with two cones that glow. */
export function speaker(): THREE.BufferGeometry {
  const { add, group, ball, box, ring, tube, of } = M;
  const g = group();
  const turn: M.Vec3 = [Math.PI / 2, 0, 0];
  add(g, box(1.7, 2.5, 1.1), '#2a2160', [0, 1.3, 0]);
  for (const e of [-1, 1]) {
    of('glow', add(g, box(0.1, 2.5, 0.1), '#ff5fb8', [0.86 * e, 1.3, 0.56]));
    add(g, box(0.34, 0.16, 0.5), '#14103a', [0.55 * e, 0.05, 0.3]);
  }
  for (const [y, r] of [[0.85, 0.66], [1.98, 0.42]]) {
    add(g, tube(r, r, 0.12, 18), '#14103a', [0, y, 0.56], turn);
    of('glow', add(g, ring(r * 0.94, 0.07, 20), '#3df0e0', [0, y, 0.64]));
    add(g, ball(1, 12), '#7f6ad8', [0, y, 0.6], [0, 0, 0], [r * 0.5, r * 0.5, 0.2]);
  }
  return M.bake(g);
}

/** Mecha Cap's battery: a can with a charge bar and a lightning bolt. */
export function battery(): THREE.BufferGeometry {
  const { add, group, box, tube, of } = M;
  const g = group();
  add(g, tube(0.82, 0.82, 2, 18), '#3b4470', [0, 1.1, 0]);
  add(g, tube(0.9, 0.9, 0.3, 18), '#b4bfdc', [0, 0.15, 0]);
  add(g, tube(0.9, 0.9, 0.3, 18), '#ffc21a', [0, 2.05, 0]);
  add(g, tube(0.34, 0.4, 0.36, 12), '#b4bfdc', [0, 2.38, 0]);
  for (const [x, y, tilt] of [[0.13, 1.36, -0.5], [-0.13, 0.86, -0.5]]) of('glow', add(g, box(0.24, 0.66, 0.12), '#fff27a', [x, y, 0.84], [0, 0, tilt]));
  of('glow', add(g, box(0.56, 0.16, 0.12), '#fff27a', [0, 1.11, 0.85], [0, 0, 0.1]));
  for (const e of [-1, 1]) add(g, tube(0.1, 0.1, 1.2, 8), '#ff5c3a', [0.86 * e, 0.9, 0.1], [0, 0, e * 0.16]);
  return M.bake(g);
}

/** One of the blocks that circle the Frost Queen. */
export function iceBlock(): THREE.BufferGeometry {
  const { add, group, ball, box, tube } = M;
  const g = group();
  add(g, box(1.5, 1.6, 0.8), '#8fe0ff', [0, 1.5, 0], [0, 0.2, 0.06]);
  add(g, box(1.1, 1.2, 0.9), '#b8efff', [0, 1.5, 0.04], [0, 0.2, 0.06]);
  add(g, ball(1, 12), '#f4f9ff', [0, 2.3, 0], [0, 0, 0.06], [0.86, 0.24, 0.5]);
  for (const [x, l] of [[-0.5, 0.5], [0.05, 0.75], [0.5, 0.42]]) add(g, tube(0.16, 0, l, 5), '#dff8ff', [x, 0.72 - l / 2, 0.1]);
  return M.bake(g);
}
