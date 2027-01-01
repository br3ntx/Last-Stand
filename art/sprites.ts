import * as THREE from 'three';
import * as M from '../src/models.ts';
import { bossModel } from '../src/bosses.ts';
import { THEMES } from '../src/worlds.ts';
const SS = 6;
const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
gl.setPixelRatio(1); gl.setClearColor(0, 0); gl.outputColorSpace = THREE.LinearSRGBColorSpace;
const mat = new THREE.ShaderMaterial({
  blending: THREE.NoBlending, side: THREE.DoubleSide,
  uniforms: { mode: { value: 0 }, tint: { value: new THREE.Color() }, phase: { value: 0 }, swing: { value: 0 }, cut: { value: -9 }, near: { value: 0 }, far: { value: 1 } },
  vertexShader: `attribute vec4 aPart; attribute vec3 color; varying vec3 c; varying vec3 n; varying vec4 p; varying float d; varying float gy; uniform vec3 tint; uniform float phase, swing;
  void main(){ c=mix(color,tint,aPart.y); p=aPart; n=normalize(mat3(modelMatrix)*normal); vec3 q=position; q.z+=aPart.x*sin(phase)*swing*max(0.,.85-q.y); q.y+=abs(aPart.x)*max(0.,sin(phase)*sign(aPart.x))*swing*.25*step(q.y,.5);
  vec4 m=modelViewMatrix*vec4(q,1.); d=-m.z; gy=(modelMatrix*vec4(q,1.)).y; gl_Position=projectionMatrix*m; }`,
  fragmentShader: `varying vec3 c; varying vec3 n; varying vec4 p; varying float d; varying float gy; uniform int mode; uniform float cut; uniform float near, far;
  void main(){ if(gy<cut) discard; if(mode==0){ gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.); return; }
  vec3 N=normalize(n); vec3 L=normalize(vec3(-.55,.85,.55)); float k=dot(N,L); float l=pow(clamp(k*.5+.5,0.,1.),1.25)*mix(.45,1.,p.z); 
  vec3 H=normalize(L+normalize(vec3(0.,.57,.82))); float s=pow(max(dot(N,H),0.),40.);
  gl_FragColor=vec4(l, (d-near)/(far-near), p.w>.5?1.:s*.45, 1.); }`,
});
const cam = new THREE.OrthographicCamera();
interface Opt { w: number; h: number; s: number; base: number; el?: number; tint?: string; phase?: number; swing?: number }
function shot(root: THREE.Object3D, o: Opt) {
  const { w, h, s, base } = o; const el = ((o.el ?? 32) * Math.PI) / 180;
  gl.setSize(w * SS, h * SS, false);
  cam.left = -w / 2 / s; cam.right = w / 2 / s; cam.bottom = -base / s; cam.top = (h - base) / s; cam.near = 1; cam.far = 60; cam.updateProjectionMatrix();
  cam.position.set(0, Math.sin(el) * 30, Math.cos(el) * 30); cam.lookAt(0, 0, 0);
  const u = mat.uniforms; u.tint.value.set(o.tint ?? '#fff'); u.phase.value = o.phase ?? 0; u.swing.value = o.swing ?? 0; u.cut.value = (o as any).cut ?? -9; u.near.value = 30 - 9; u.far.value = 30 + 9;
  const scene = new THREE.Scene(); scene.add(root);
  return [0, 1].map((m) => { u.mode.value = m; gl.render(scene, cam); return gl.domElement.toDataURL(); });
}
const mesh = (g: THREE.BufferGeometry) => new THREE.Mesh(g, mat);
const T = Math.PI * 2;
function person(geo: THREE.BufferGeometry, turn: number, lean = 0, roll = 0, squash = 1, pitch = 0) {
  const g = new THREE.Group(); const m = mesh(geo); g.add(m); m.rotation.set(pitch + lean, turn, roll, 'ZXY'); m.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)); return g;
}
function boss(id: any, f: number, n: number, lift: number, crouch = 0) {
  const b = bossModel(id); const g = new THREE.Group(); let t = f / n; const turn = t; if (n === 32) t *= 4;
  g.add(mesh(b.body)); const a = mesh(b.arm); a.position.copy(b.shoulder); a.rotation.x = lift > 0 ? lift * b.slam : lift * b.back; if (!lift) a.rotation.x = Math.sin(t * T) * 0.1; g.add(a);
  b.extras.forEach((e) => { const m = mesh(e.geometry); m.position.copy(e.at); if (e.kind === 'orbit') m.rotation.y = (n === 32 ? turn * T : t * T / 8); else m.scale.y = 0.3 + 0.7 * Math.abs(Math.sin(t * T / 2 * (1 + (e.index % 3)) + e.index * 1.9)); g.add(m); });
  const q = 1 + Math.sin(t * T) * 0.03 - crouch * 0.12; g.scale.set(b.size / Math.sqrt(q), b.size * q, b.size / Math.sqrt(q)); g.rotation.x = crouch * 0.16; g.rotation.z = Math.sin(t * T) * 0.012;
  const o = new THREE.Group(); o.add(g); return o;
}
const geo: Record<string, () => THREE.BufferGeometry> = { soldier: M.soldierModel, walker: M.walkerModel, runner: M.runnerModel, toad: M.toadstoolModel, tank: M.looseTankModel, coin: M.coinModel, gun: M.gunModel };
const made: Record<string, THREE.BufferGeometry> = {};
const get = (k: string) => (made[k] ??= geo[k]());
function shroom(kind: string, tint: string) {
  const g = M.group(); const r = kind === 'dome' ? 1.6 : 0.9;
  M.add(g, M.lathe([[0.001, 0], [0.5, 0.03], [0.4, 0.5], [0.32, 1.3], [0.36, 2]], 12), '#efe2f2');
  M.cap(g, kind === 'dome' ? M.domeShape(r, 1.15) : M.spikeShape(r, 2), tint, '#ffd9ef', { at: [0, 1.9, 0], turn: [0.05, 0, 0.08], seg: 24, ridges: 16, spotScale: 1.3 }); return M.bake(g);
}
function prop(kind: string) {
  const g = M.group(); const A = M.add;
  if (kind === 'cactus') { const c = '#3f9a56'; A(g, M.pill(0.55, 2.6), c, [0, 1.8, 0]); A(g, M.pill(0.34, 0.5), c, [0.75, 1.9, 0], [0, 0, 1.57]); A(g, M.pill(0.34, 0.9), c, [1.1, 2.5, 0]); A(g, M.pill(0.32, 0.5), c, [-0.75, 1.3, 0], [0, 0, 1.57]); A(g, M.pill(0.32, 0.6), c, [-1.05, 1.75, 0]); A(g, M.ball(0.28), '#ff7ab2', [0, 3.65, 0.1]); for (let i = 0; i < 12; i++) A(g, M.box(0.07, 0.16, 0.07), '#fff3d0', [Math.sin(i * 2.4) * 0.5, 0.6 + i * 0.22, 0.35 + Math.cos(i * 2.4) * 0.2]); }
  if (kind === 'rock') { A(g, M.ball(1, 7), '#b8673f', [0, 0.5, 0], [0.3, 0.4, 0.2], [1.3, 0.9, 1]); A(g, M.ball(0.6, 6), '#a65a38', [1.1, 0.3, 0.3], [0.5, 1, 0]); A(g, M.ball(0.3, 6), '#c4784a', [-1.2, 0.15, 0.5]); }
  return M.bake(g);
}
Object.assign(window, {
  THEMES,
  make(kind: string, o: any) {
    const frames: any[] = []; const n = o.n ?? 1;
    for (let f = 0; f < n; f++) {
      const t = f / n; let r: THREE.Object3D;
      if (kind === 'boss') r = boss(o.id, o.freeze ?? f, o.freeze != null ? 8 : n, o.lifts ? o.lifts[f] : 0, o.crouch ? o.crouch[f] : 0);
      else if (kind === 'rack') { r = new THREE.Group(); r.add(mesh(M.rackModel(o.look).geometry)); }
      else if (kind === 'shroom') { const q = 1 + Math.sin(t * T) * 0.05; r = person(shroom(o.cap, o.tint), 0, 0, Math.sin(t * T + 1) * 0.03, q); }
      else if (kind === 'prop') r = person(prop(o.id), 0, 0, Math.sin(t * T) * (o.sway ?? 0));
      else if (kind === 'spin') r = person(get(o.of), t * T * (o.turns ?? 1) + (o.turn ?? 0), 0, o.roll ?? 0);
      else r = person(get(kind), o.turn ?? 0, 0, (o.roll ?? 0) + Math.sin(t * T) * (o.sway ?? 0), 1 + Math.cos(t * T * 2) * (o.squash ?? 0), o.pitch ?? 0);
      frames.push(shot(r, { ...o, phase: t * T, swing: o.swing ?? 0 }));
    }
    return frames;
  },
});
