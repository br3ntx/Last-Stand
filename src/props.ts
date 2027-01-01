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
