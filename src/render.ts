// Draws whatever the simulation says. It never changes the rules, only shows them.
import * as THREE from 'three';
import { BOSS, GUN, SQUAD, type MonsterType } from './config.ts';
import { shortNumber, type FloatStyle } from './format.ts';
import { bossModel, type BossModel } from './bosses.ts';
import { BOSS_NAMES, LAYOUTS, type BossId, type Lane, type Level, type World } from './levels.ts';
import * as models from './models.ts';
import * as mobs from './mobs.ts';
import { battery, healer, iceBlock, speaker } from './props.ts';
import type { GameEvent, Sim, Tank } from './sim.ts';
import { isSimple, reflections, setSky, simplify, surfaceMaterial } from './surface.ts';
import { THEMES, worldModel } from './worlds.ts';

const WHITE = new THREE.Color('#ffffff');
const LIME = new THREE.Color('#a6ff3d');
const AMBER = new THREE.Color('#ffb52e');

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const scaling = new THREE.Vector3();
const color = new THREE.Color();

/** Many copies of one character, drawn in a single call. */
class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private look: THREE.InstancedBufferAttribute;
  private cap: THREE.InstancedBufferAttribute;
  private n = 0;
  private max: number;

  constructor(scene: THREE.Scene, geometry: THREE.BufferGeometry, max: number, close = false) {
    this.max = max;
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.cap = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.look.setUsage(THREE.DynamicDrawUsage);
    this.cap.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('iLook', this.look);
    geometry.setAttribute('iCap', this.cap);
    this.mesh = new THREE.InstancedMesh(geometry, surfaceMaterial({ crowd: true, far: !close }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  begin(): void {
    this.n = 0;
  }
  put(x: number, y: number, z: number, turn: number, tilt: number, size: number, phase: number, swing: number, flash: number, cap: THREE.Color): void {
    if (this.n >= this.max) return;
    matrix.compose(position.set(x, y, z), quaternion.setFromEuler(euler.set(0, turn, tilt)), scaling.setScalar(size));
    this.mesh.setMatrixAt(this.n, matrix);
    this.look.setXYZ(this.n, phase, swing, flash);
    this.cap.setXYZ(this.n, cap.r, cap.g, cap.b);
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.look.needsUpdate = true;
    this.cap.needsUpdate = true;
  }
}

/** Simple copies with a color each: bullets, puffs, coins, flying tanks. */
class Bits {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private max: number;
  constructor(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, max: number, shadow = false) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, WHITE);
    this.mesh.castShadow = shadow;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  begin(): void {
    this.n = 0;
  }
  put(x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number, tint: THREE.Color): void {
    if (this.n >= this.max) return;
    matrix.compose(position.set(x, y, z), quaternion.setFromEuler(euler.set(rx, ry, rz)), scaling.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.n, matrix);
    this.mesh.setColorAt(this.n, tint);
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

interface Particle {
  kind: 'puff' | 'glow' | 'coin' | 'tank';
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number;
  life: number;
  size: number;
  spin: number;
  gravity: number;
  tint: THREE.Color;
}

/** Text on a sign, drawn to a small picture. */
class Sign {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private shown = '';
  private outline: boolean;
  constructor(width: number, height: number, outline: boolean) {
    this.outline = outline;
    this.canvas.height = 128;
    this.canvas.width = Math.round((128 * width) / height);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, toneMapped: false }),
    );
  }
  write(text: string): void {
    if (text === this.shown) return;
    this.shown = text;
    const c = this.canvas.getContext('2d')!;
    const { width, height } = this.canvas;
    c.clearRect(0, 0, width, height);
    c.font = "108px 'Lilita One', sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    if (this.outline) {
      c.lineWidth = 22;
      c.strokeStyle = '#2a1a45';
      c.strokeText(text, width / 2, height / 2 + 5, width - 20);
    }
    c.fillStyle = '#ffffff';
    c.fillText(text, width / 2, height / 2 + 5, width - 20);
    this.texture.needsUpdate = true;
  }
  dispose(): void {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

class RackView {
  readonly group = new THREE.Group();
  private hpSign: Sign;
  private gateSign: Sign | null = null;
  private gun: THREE.Mesh | null = null;
  private lastHp: number;
  private jolt = 0;
  constructor(tank: Tank, kit: Kit) {
    const { look, reward } = tank.data;
    const model = kit.racks[look];
    const rack = new THREE.Mesh(model.geometry, kit.solid);
    rack.castShadow = rack.receiveShadow = true;
    this.group.add(rack);
    const { plate } = model;
    this.hpSign = new Sign(plate.w * 0.92, plate.h, false);
    this.hpSign.mesh.position.set(0, plate.y, plate.z);
    this.group.add(this.hpSign.mesh);
    if (reward.kind === 'soldiers') {
      const gate = new THREE.Mesh(kit.gate, kit.solid);
      gate.position.z = -1.7;
      gate.castShadow = true;
      this.group.add(gate);
      this.gateSign = new Sign(3.4, 1.25, true);
      this.gateSign.mesh.position.set(0, 4, -1.5);
      this.gateSign.write(`+${reward.count}`);
      this.group.add(this.gateSign.mesh);
    } else {
      this.gun = new THREE.Mesh(kit.gun, kit.solid);
      this.gun.castShadow = true;
      this.group.add(this.gun);
    }
    this.lastHp = tank.hp;
    this.group.position.x = tank.x;
  }
  update(tank: Tank, time: number, dt: number): void {
    if (tank.hp < this.lastHp) this.jolt = 1;
    this.lastHp = tank.hp;
    this.jolt = Math.max(0, this.jolt - dt * 9);
    this.group.position.x = tank.x;
    this.group.position.z = tank.z - this.jolt * 0.12;
    this.group.scale.setScalar(1 + this.jolt * 0.025);
    this.hpSign.write(shortNumber(tank.hp));
    if (this.gun) {
      this.gun.position.y = 4.3 + Math.sin(time * 3) * 0.2;
      this.gun.rotation.y = time * 1.6;
    }
  }
  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.hpSign.dispose();
    this.gateSign?.dispose();
  }
}

/** Shapes and materials that are shared by many things. */
interface Kit {
  solid: THREE.MeshStandardMaterial;
  racks: Record<'row' | 'rack' | 'bulk', models.RackModel>;
  gate: THREE.BufferGeometry;
  gun: THREE.BufferGeometry;
}

class BossView {
  readonly group = new THREE.Group();
  private model: BossModel;
  private arm: THREE.Mesh;
  private extras: THREE.Mesh[];
  private material = surfaceMaterial();
  private swing = 0;
  private fall = 0;
  falling = false;
  /** He has fallen and vanished. */
  gone = false;
  private size: number;
  constructor(model: BossModel, scale: number) {
    this.model = model;
    this.material.emissive.set('#ffffff');
    this.material.emissiveIntensity = 0;
    const piece = (geometry: THREE.BufferGeometry) => {
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    piece(model.body);
    this.arm = piece(model.arm);
    this.arm.position.copy(model.shoulder);
    this.extras = model.extras.map((extra) => {
      const mesh = piece(extra.geometry);
      mesh.position.copy(extra.at);
      return mesh;
    });
    this.size = scale * model.size;
    this.group.scale.setScalar(this.size);
  }
  /** Equalizer bars and floating ice move all the time. */
  private animate(time: number): void {
    this.model.extras.forEach(({ kind, index }, i) => {
      if (kind === 'orbit') this.extras[i].rotation.y = time * 0.7;
      else this.extras[i].scale.y = 0.3 + 0.7 * Math.abs(Math.sin(time * (4.2 + (index % 3) * 1.1) + index * 1.9));
    });
  }
  hit(): void {
    this.swing = 1;
  }
  /** Standing around on the title screen. */
  pose(time: number): void {
    this.group.position.set(-0.25, Math.abs(Math.sin(time * 1.5)) * 0.08, -6.3);
    this.group.rotation.z = Math.sin(time * 1.5) * 0.025;
    this.arm.rotation.x = Math.sin(time * 1.5) * 0.06;
    this.animate(time);
  }
  update(sim: Sim, dt: number): void {
    const boss = sim.boss;
    if (this.falling) {
      this.fall += dt;
      const t = Math.min(1, this.fall / 0.7);
      this.group.rotation.x = -1.35 * t * t;
      this.group.position.y = Math.sin(t * Math.PI) * 1.2 + t * 0.9;
      // He lies there for a moment, then shrinks away.
      const vanish = THREE.MathUtils.clamp((this.fall - 0.85) / 0.3, 0, 1);
      this.group.scale.setScalar(Math.max(0.001, this.size * (1 + Math.sin(vanish * Math.PI) * 0.12) * (1 - vanish * vanish)));
      this.material.emissiveIntensity = Math.max(0, 0.6 - this.fall * 2, vanish * 0.7);
      this.gone = vanish >= 1;
      return;
    }
    if (!boss) return;
    this.swing = Math.max(0, this.swing - dt * 2.6);
    const walking = boss.state === 'walk';
    const step = sim.time * (walking ? 7 : 3);
    // Gone under the road.
    this.group.visible = boss.state !== 'under';
    this.group.position.set(boss.x, Math.abs(Math.sin(step)) * (walking ? 0.25 : 0.06), boss.z);
    this.group.rotation.z = Math.sin(step) * (walking ? 0.07 : 0.025);
    // Resting: weapon up. Wind-up: pulled right back. Hit: slammed down in front.
    let lift = 0;
    if (boss.state === 'windUp') lift = -this.model.back * Math.min(1, (1 - boss.timer / BOSS.windUp) * 1.6);
    if (this.swing > 0) lift = this.model.slam * Math.min(1, this.swing * 1.7);
    this.arm.rotation.x = lift;
    this.animate(sim.time);
    this.group.rotation.x = this.swing * 0.16 - (boss.state === 'windUp' ? 0.1 : 0);
    this.material.emissiveIntensity = boss.flash > 0 ? 0.05 : 0;
  }
  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.material.dispose();
  }
}

export class Renderer {
  /** Called when a number or word should pop up at a point on the screen. */
  onFloat: (text: string, style: FloatStyle, x: number, y: number) => void = () => {};

  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.5, 200);
  private lookAt = new THREE.Vector3();
  private home = new THREE.Vector3();
  private shake = 0;
  private time = 0;

  private kit: Kit;
  /** The five on the title screen, with more detail than the ones in the game. */
  private heroes: Crowd;
  private soldiers: Crowd;
  private walkers: Crowd;
  private runners: Crowd;
  private toadstools: Crowd;
  private puffballs: Crowd;
  private huggers: Crowd;
  /** Plain ice here, and without the number. Only the pixel version has one for each world. */
  private shields: Crowd;
  /** Everything a boss can put on the road, except bubbles. */
  private things: Record<'mushroom' | 'ice' | 'speaker' | 'battery', Crowd>;
  private bullets: Bits;
  private puffs: Bits;
  private glows: Bits;
  private coins: Bits;
  private looseTanks: Bits;
  private particles: Particle[] = [];
  private racks = new Map<number, RackView>();
  private skies = new Map<World, THREE.Texture>();
  private homeBoss: BossId = 'king';
  private caps: Record<MonsterType, THREE.Color[]> = { walker: [], runner: [], toadstool: [new THREE.Color('#e0225f')], puffball: [new THREE.Color('#ffb52e')], hugger: [new THREE.Color('#4fd08a')] };
  private stage = '';
  private world: World = 'bridge';
  private halfWidth = 5.2;
  private scenery: THREE.Mesh;
  private lights: THREE.Mesh;
  private sun: THREE.DirectionalLight;
  private ambient: THREE.HemisphereLight;
  private fog = new THREE.Fog('#a9e4ff', 44, 84);
  private boss: BossView | null = null;
  private target: THREE.Group;
  private targetFill: THREE.Mesh;
  private ray = new THREE.Raycaster();
  private width = 1;
  private height = 1;
  private pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  private slowFrames = 0;
  private gameFov = 50;
  private atHome = false;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.NeutralToneMapping;
    const { scene } = this;

    scene.background = new THREE.Color();
    scene.fog = this.fog;
    this.ambient = new THREE.HemisphereLight();
    scene.add(this.ambient);
    const sun = new THREE.DirectionalLight();
    this.sun = sun;
    sun.position.set(-14, 24, 10);
    sun.target.position.set(0, 0, -10);
    sun.castShadow = true;
    const small = Math.min(window.screen.width, window.screen.height) < 600;
    sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 26, bottom: -20, near: 1, far: 70 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.05;
    scene.add(sun, sun.target);

    const solid = surfaceMaterial();
    this.scenery = new THREE.Mesh(new THREE.BufferGeometry(), surfaceMaterial({ scenery: true }));
    this.scenery.receiveShadow = true;
    this.lights = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    scene.add(this.scenery, this.lights);

    this.kit = {
      solid,
      racks: { row: models.rackModel('row'), rack: models.rackModel('rack'), bulk: models.rackModel('bulk') },
      gate: models.gateModel(),
      gun: models.gunModel(),
    };
    this.heroes = new Crowd(scene, models.soldierModel(), 5, true);
    this.soldiers = new Crowd(scene, models.crowdSoldierModel(), SQUAD.maxSoldiers + 70);
    this.walkers = new Crowd(scene, models.crowdWalkerModel(), 260);
    this.runners = new Crowd(scene, models.runnerModel(), 120);
    this.toadstools = new Crowd(scene, models.toadstoolModel(), 14);
    this.puffballs = new Crowd(scene, mobs.puffball('bridge'), 30);
    this.huggers = new Crowd(scene, mobs.hugger('bridge'), 20);
    this.shields = new Crowd(scene, mobs.shield('snow'), 260);
    this.things = { mushroom: new Crowd(scene, healer(), 8), ice: new Crowd(scene, iceBlock(), 8), speaker: new Crowd(scene, speaker(), 8), battery: new Crowd(scene, battery(), 8) };

    const drop = new THREE.SphereGeometry(1, 8, 6);
    const bright = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.bullets = new Bits(scene, drop, bright, 700);
    this.puffs = new Bits(scene, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1 }), 400);
    this.glows = new Bits(
      scene,
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      160,
    );
    this.coins = new Bits(scene, models.coinModel(), solid, 120);
    this.looseTanks = new Bits(scene, models.looseTankModel(), solid, 40, true);

    // The red circle that shows where the boss will hit.
    this.target = new THREE.Group();
    const red = new THREE.MeshBasicMaterial({ color: '#ff2f3f', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
    this.targetFill = new THREE.Mesh(new THREE.CircleGeometry(BOSS.hitRadius, 40), red);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(BOSS.hitRadius - 0.16, BOSS.hitRadius, 48),
      new THREE.MeshBasicMaterial({ color: '#ff2f3f', depthWrite: false, toneMapped: false }),
    );
    for (const m of [this.targetFill, rim]) m.rotation.x = -Math.PI / 2;
    this.target.add(this.targetFill, rim);
    this.target.position.y = 0.06;
    this.target.visible = false;
    scene.add(this.target);

    this.setStage('bridge', 'horde-tanks');
  }

  /** Builds the place a level happens in. Does nothing if it is already there. */
  private setStage(world: World, layout: Level['layout']): void {
    if (this.stage === `${world} ${layout}`) return;
    this.stage = `${world} ${layout}`;
    this.world = world;
    const theme = THEMES[world];
    const lanes = LAYOUTS[layout];
    this.halfWidth = lanes[lanes.length - 1].right;
    this.moveWalls(lanes);
    (this.scene.background as THREE.Color).set(theme.sky);
    this.fog.color.set(theme.fog);
    setSky(theme.rim, theme.ground, 0.32);
    let sky = this.skies.get(world);
    if (!sky) this.skies.set(world, (sky = reflections(this.gl, theme.rim, theme.ground, theme.sun[0])));
    this.scene.environment = sky;
    this.scene.environmentIntensity = 0.32;
    this.sun.color.set(theme.sun[0]);
    this.sun.intensity = theme.sun[1] * 1.12;
    this.ambient.color.set(theme.ambient[0]);
    this.ambient.groundColor.set(theme.ambient[1]);
    this.ambient.intensity = theme.ambient[2] * 0.6;
    this.caps.walker = theme.walkers.map((c) => new THREE.Color(c));
    this.caps.runner = theme.runners.map((c) => new THREE.Color(c));
    this.atHome = false;
    this.reset();
    this.resize();
  }

  /** The road with everything beside it, and walls between these lanes. */
  private moveWalls(lanes: Lane[]): void {
    const { solid, glow } = worldModel(this.world, lanes);
    this.scenery.geometry.dispose();
    this.scenery.geometry = solid;
    this.lights.geometry.dispose();
    this.lights.geometry = glow ?? new THREE.BufferGeometry();
    this.lights.visible = !!glow;
  }

  /** Gets everything for a level ready, so nothing has to be built while you play. */
  prepare(level: Level): void {
    this.setStage(level.world, level.layout);
    const last = level.bosses.at(-1)?.who ?? 'king';
    if (last !== this.homeBoss) this.atHome = false;
    this.homeBoss = last;
    const everyone = level.endless ? (Object.keys(BOSS_NAMES) as BossId[]) : level.bosses.map((b) => b.who);
    everyone.forEach(bossModel);
  }

  resize(): void {
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    const aspect = this.width / this.height;
    this.gl.setPixelRatio(this.pixelRatio);
    this.gl.setSize(this.width, this.height, false);
    // Phones get a high camera that fits the whole road. Wide screens get a lower one.
    const wide = THREE.MathUtils.smoothstep(aspect, 0.6, 1.3);
    this.home.set(0.2, 16.6, 20.2).lerp(position.set(0.8, 11.6, 20.6), wide);
    this.lookAt.set(0.2, 0, -4.6).lerp(position.set(0.5, 0, -3), wide);
    // Wider roads need the camera further back.
    const back = (this.halfWidth / 5.2) ** 0.94;
    this.home.sub(this.lookAt).multiplyScalar(back).add(this.lookAt);
    this.fog.near = 44 * back;
    this.fog.far = 84 + (back - 1) * 26;
    let fov = THREE.MathUtils.lerp(54.5, 42, wide);
    if (aspect < 0.462) fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(27.25)) * 0.462) / aspect));
    this.camera.aspect = aspect;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.gameFov = fov;
    this.placeCamera(0);
  }

  /** Clears everything left over from the last run. */
  reset(): void {
    for (const r of this.racks.values()) r.dispose(this.scene);
    this.racks.clear();
    this.boss?.dispose(this.scene);
    this.boss = null;
    this.particles = [];
    this.shake = 0;
  }

  /** Which x on the road is under this point of the screen? */
  roadXAt(clientX: number, clientY: number): number {
    const ndc = new THREE.Vector2((clientX / this.width) * 2 - 1, -(clientY / this.height) * 2 + 1);
    // Always measure at the squad's distance, so moving the mouse up or down changes nothing.
    ndc.y = position.set(0, 0, SQUAD.frontZ + 1).project(this.camera).y;
    this.ray.setFromCamera(ndc, this.camera);
    const { origin, direction } = this.ray.ray;
    return origin.x + direction.x * (-origin.y / direction.y);
  }

  toScreen(x: number, y: number, z: number): { x: number; y: number } {
    position.set(x, y, z).project(this.camera);
    return { x: ((position.x + 1) / 2) * this.width, y: ((1 - position.y) / 2) * this.height };
  }

  private placeCamera(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const s = this.shake * this.shake * 0.5;
    if (this.camera.fov !== this.gameFov) {
      this.camera.fov = this.gameFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(this.home.x + (Math.random() - 0.5) * s, this.home.y + (Math.random() - 0.5) * s, this.home.z);
    this.camera.lookAt(this.lookAt);
    this.camera.updateMatrixWorld();
  }

  private float(text: string, style: FloatStyle, x: number, y: number, z: number): void {
    const at = this.toScreen(x, y, z);
    this.onFloat(text, style, at.x, at.y);
  }

  private emit(kind: Particle['kind'], x: number, y: number, z: number, size: number, life: number, tint: THREE.Color, speed = 0, up = 0, gravity = 0): void {
    if (this.particles.length > 700) return;
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.6);
    this.particles.push({
      kind, x, y, z, size, tint, gravity, age: 0,
      vx: Math.cos(a) * v, vy: up * (0.6 + Math.random() * 0.6), vz: Math.sin(a) * v,
      life: life * (0.8 + Math.random() * 0.4), spin: (Math.random() - 0.5) * 14,
    });
  }

  private play(event: GameEvent, sim: Sim): void {
    switch (event.kind) {
      case 'shot':
        this.emit('glow', event.x + 0.34, 1.1, event.z - 0.5, 0.34, 0.07, sim.gunLevel ? AMBER : LIME);
        break;
      case 'kill': {
        const big = event.type === 'toadstool';
        const tint = this.caps[event.type][event.tint % this.caps[event.type].length];
        for (let i = 0; i < (big ? 22 : 5); i++) {
          this.emit('puff', event.x, 1.2, event.z, big ? 0.55 : 0.3, 0.45, i % 3 ? tint : WHITE, big ? 6 : 3.4, 3, -7);
        }
        if (event.coins) {
          for (let i = 0; i < (big ? 6 : 1); i++) this.emit('coin', event.x, 1.6, event.z, 0.9, 0.65, WHITE, big ? 3 : 0.6, 6.5, -16);
        }
        break;
      }
      case 'swapWarning':
        this.float(`Lanes swap ${event.left}`, 'gun', 0, 2, 0);
        break;
      case 'swap':
        // The walls only move on a road with two lanes.
        if (sim.lanes.length === 2) {
          this.moveWalls(sim.lanes);
          this.stage = 'swapped';
        }
        break;
      case 'dig':
        this.shake = Math.max(this.shake, 0.6);
        for (let i = 0; i < 26; i++) this.emit('puff', event.x, 0.4, event.z, 0.6, 0.6, color.set(i % 2 ? '#efb26a' : '#a85c36').clone(), 8, 5, -9);
        break;
      case 'quake':
        this.boss?.hit();
        this.shake = 1.4;
        for (let i = 0; i < 40; i++) this.emit('puff', (Math.random() - 0.5) * sim.halfWidth * 2, 0.3, event.z + Math.random() * 9, 0.5, 0.6, WHITE, 3, 5, -9);
        break;
      case 'spikes':
        // Only the pixel version draws the warning lines.
        for (const s of sim.spikes) for (let i = 0; i < 4; i++) this.emit('glow', s.x, 1.2, s.z + i * 0.8, 0.35, 0.35, LIME, 0.5, 0, 0);
        break;
      case 'propBreak':
        for (let i = 0; i < 14; i++) this.emit('puff', event.x, 1.2, event.z, 0.4, 0.5, color.set({ mushroom: '#7ae83a', bubble: '#7fd8ff', ice: '#7fd8ff', speaker: '#ff5fb8', battery: '#ffe04a' }[event.prop]).clone(), 6, 4, -6);
        break;
      case 'puffballBlast':
        this.shake = Math.max(this.shake, 0.5);
        for (let i = 0; i < 26; i++) this.emit('puff', event.x, 1.2, event.z, 0.6, 0.5, color.set(i % 2 ? '#ffb52e' : '#fff6a8').clone(), 9, 4, -6);
        break;
      case 'shieldBreak':
        for (let i = 0; i < 8; i++) this.emit('puff', event.x, 1, event.z + 0.6, 0.22, 0.45, color.set('#8fe0ff').clone(), 4, 4, -12);
        break;
      case 'pump':
        this.float(`+${shortNumber(event.hp)}`, 'gain', event.x, 2.6, event.z);
        break;
      case 'lost':
        for (let i = 0; i < 6; i++) this.emit('puff', event.x, 1.2, event.z, 0.3, 0.5, color.set('#ff7a1c').clone(), 3.6, 4, -10);
        this.float('-1', 'loss', event.x, 2.4, event.z);
        break;
      case 'bossHit':
        this.boss?.hit();
        this.shake = 1;
        for (let i = 0; i < 18; i++) this.emit('puff', event.x, 0.3, event.z, 0.5, 0.5, color.set('#c9cfdd').clone(), 8, 2.4, -6);
        break;
      case 'break': {
        this.shake = Math.max(this.shake, 0.6);
        const tanks = event.look === 'row' ? 4 : event.look === 'rack' ? 7 : 5;
        for (let i = 0; i < tanks; i++) this.emit('tank', event.x + (i / tanks - 0.4) * 3.4, 1.2, event.z, 1, 1.1, WHITE, 6.5, 11, -17);
        for (let i = 0; i < 26; i++) this.emit('puff', event.x + (Math.random() - 0.5) * 3.4, 0.6 + Math.random(), event.z, 0.75, 0.6, WHITE, 5, 2.5, -1);
        for (let i = 0; i < 4; i++) this.emit('glow', event.x, 1.2, event.z, 2.6, 0.22, LIME, 2);
        if (event.reward.kind === 'soldiers') this.float(`+${event.reward.count}`, 'gain', event.x, 3.2, event.z + 2);
        else this.float('New gun!', 'gun', event.x, 3.2, event.z + 2);
        break;
      }
      case 'bossDown':
        this.shake = 1;
        if (this.boss) this.boss.falling = true;
        for (let i = 0; i < 46; i++) this.emit('puff', event.x, 2.5, event.z, 0.7, 0.9, i % 2 ? LIME : this.caps.walker[1], 9, 7, -9);
        for (let i = 0; i < 24; i++) this.emit('coin', event.x, 3, event.z, 1.1, 1.1, WHITE, 6, 10, -17);
        break;
      default:
        break;
    }
  }

  /** The title screen: the crew facing you, with the next level's boss behind them. */
  drawHome(dt: number): void {
    this.time += dt;
    const t = this.time;
    if (!this.atHome) {
      this.reset();
      this.atHome = true;
      this.boss = new BossView(bossModel(this.homeBoss), 1.42);
      this.scene.add(this.boss.group);
    }
    this.boss!.pose(t);
    this.heroes.mesh.visible = true;
    this.heroes.begin();
    const crew: [number, number, number, number][] = [[-3.3, 2.1, 0.25, 0.95], [3.3, 2.1, -0.25, 0.95], [-1.75, 3, 0.12, 0.95], [1.75, 3, -0.12, 0.95], [0, 4.6, -0.15, 1.16]];
    crew.forEach(([x, z, turn, size], i) => {
      this.heroes.put(x, 0, z, turn + Math.sin(t * 1.3 + i) * 0.08, Math.sin(t * 2 + i * 2) * 0.03, size, 0, 0, 0, WHITE);
    });
    this.heroes.end();
    this.walkers.begin();
    this.runners.begin();
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const crowd = i % 4 === 3 ? this.runners : this.walkers;
      const caps = i % 4 === 3 ? this.caps.runner : this.caps.walker;
      const x = side * (this.halfWidth / 2 + ((i * 37) % 26) / 10);
      crowd.put(x, 0, -9 - Math.floor(i / 2) * 1.7, 0, Math.sin(t * 3 + i) * 0.1, 1, t * 5 + i, 0.4, 0, caps[i % 3]);
    }
    this.walkers.end();
    this.runners.end();
    for (const empty of [this.soldiers, this.toadstools, this.puffballs, this.huggers, this.shields, ...Object.values(this.things), this.bullets, this.puffs, this.glows, this.coins, this.looseTanks]) {
      empty.begin();
      empty.end();
    }
    this.target.visible = false;
    const wide = THREE.MathUtils.smoothstep(this.width / this.height, 0.6, 1.3);
    this.camera.fov = THREE.MathUtils.lerp(Math.max(50, this.gameFov), 38, wide);
    this.camera.updateProjectionMatrix();
    // On wide screens the menu sits on the right, so the crew moves to the left.
    const shift = wide * 4.6;
    this.camera.position.set(shift + Math.sin(t * 0.3) * 0.5, 6, 24);
    // Short phones: lift the crew above the menu.
    const lift = THREE.MathUtils.clamp((790 - this.height) / 60, 0, 2.8);
    this.camera.lookAt(shift, THREE.MathUtils.lerp(1 - lift, 2.9, wide), 0);
    this.gl.render(this.scene, this.camera);
  }

  draw(sim: Sim, events: GameEvent[], dt: number, cheering: boolean): void {
    this.heroes.mesh.visible = false;
    if (this.atHome) {
      this.atHome = false;
      this.reset();
    }
    this.time += dt;
    for (const e of events) this.play(e, sim);

    this.drawCharacters(sim, cheering);
    this.drawRacks(sim, dt);
    this.drawBoss(sim, dt);
    this.drawBullets(sim);
    this.drawParticles(dt);
    this.placeCamera(dt);
    // Before drawing, because changing the sharpness wipes the picture.
    this.watchSpeed(dt);
    this.gl.render(this.scene, this.camera);
  }

  private drawCharacters(sim: Sim, cheering: boolean): void {
    const t = this.time;
    this.soldiers.begin();
    // Nearest first, so hidden ones are skipped.
    for (const s of [...sim.soldiers].sort((a, b) => b.z - a.z)) {
      const phase = t * 14 + s.id * 1.7;
      const hop = cheering ? Math.abs(Math.sin(t * 7 + s.id)) * 0.55 : Math.abs(Math.sin(phase)) * 0.07 * s.pace;
      // Soldiers face away from the camera, or toward it to celebrate.
      this.soldiers.put(s.x, hop, s.z, cheering ? Math.sin(s.id) * 0.4 : Math.PI, Math.sin(phase) * 0.05 * s.pace, 0.86, phase, s.pace * 0.75, 0, WHITE);
    }
    // The ones a boss has caught. The bubble itself is only in the pixel version.
    for (const p of sim.props) if (p.kind === 'bubble') this.soldiers.put(p.x, 1 + Math.sin(t * 3 + p.id) * 0.2, p.z, Math.sin(t * 2 + p.id) * 0.6, 0.2, 0.86, t * 14, 0.8, p.flash > 0 ? 0.6 : 0, WHITE);
    // The ones still waiting behind the barricades.
    for (const tank of sim.queues.flat()) {
      if (tank.data.reward.kind !== 'soldiers' || tank.z < -48) continue;
      const n = Math.min(6, tank.data.reward.count);
      for (let i = 0; i < n; i++) {
        const wave = Math.sin(t * 5 + i * 2) * 0.06;
        this.soldiers.put(tank.x + ((i % 3) - 1) * 1.15, Math.max(0, wave), tank.z - 2.7 - Math.floor(i / 3) * 1.1, 0, wave, 0.84, 0, 0, 0, WHITE);
      }
    }
    this.soldiers.end();

    const crowds = { walker: this.walkers, runner: this.runners, toadstool: this.toadstools, puffball: this.puffballs, hugger: this.huggers };
    for (const c of [...Object.values(crowds), this.shields]) c.begin();
    const base = { walker: { pace: 9, swing: 0.75, size: 1 }, runner: { pace: 17, swing: 1.1, size: 1 }, toadstool: { pace: 5, swing: 0.5, size: 0.95 }, puffball: { pace: 8, swing: 0.8, size: 0.9 }, hugger: { pace: 11, swing: 0, size: 1 } };
    for (const m of [...sim.monsters].sort((a, b) => b.z - a.z)) {
      const b = base[m.type];
      const phase = sim.time * b.pace + m.id * 2.1;
      const caps = this.caps[m.type];
      const turn = Math.sin(m.id * 5) * 0.2;
      const up = m.hop ? Math.sin(m.hop.done * Math.PI) * 3 : m.hug ? 0.5 + Math.sin(m.hug.jump * Math.PI) * 2.5 : Math.abs(Math.sin(phase)) * 0.08;
      crowds[m.type].put(m.x, up, m.z, turn, Math.sin(phase) * 0.09, b.size, phase, b.swing, m.flash > 0 ? (m.type === 'toadstool' ? 0.22 : 0.6) : 0, caps[m.tint % caps.length]);
      const big = m.type === 'toadstool' ? 1.6 : 0.9;
      if (m.shield > 0) this.shields.put(m.x, big, m.z + big * 0.95, 0, 0, big, 0, 0, m.shieldFlash > 0 ? 0.6 : 0, WHITE);
    }
    for (const c of [...Object.values(crowds), this.shields]) c.end();
    for (const c of Object.values(this.things)) c.begin();
    for (const p of sim.props) if (p.kind !== 'bubble') this.things[p.kind].put(p.x, 0, p.z, 0, Math.sin(t * 5 + p.id) * 0.05, Math.min(1, p.age / 0.45), 0, 0, p.flash > 0 ? 0.5 : 0, WHITE);
    for (const c of Object.values(this.things)) c.end();
  }

  private drawRacks(sim: Sim, dt: number): void {
    const alive = new Set<number>();
    for (const tank of sim.queues.flat()) {
      if (tank.z < -75) continue;
      alive.add(tank.id);
      let view = this.racks.get(tank.id);
      if (!view) {
        view = new RackView(tank, this.kit);
        this.racks.set(tank.id, view);
        this.scene.add(view.group);
      }
      view.update(tank, this.time, dt);
    }
    for (const [id, view] of this.racks) {
      if (alive.has(id)) continue;
      view.dispose(this.scene);
      this.racks.delete(id);
    }
  }

  private drawBoss(sim: Sim, dt: number): void {
    if (sim.boss && (!this.boss || this.boss.falling)) {
      this.boss?.dispose(this.scene);
      this.boss = new BossView(bossModel(sim.boss.data.who), sim.boss.data.scale);
      this.scene.add(this.boss.group);
    }
    this.boss?.update(sim, dt);
    if (this.boss?.gone) {
      const { x, z } = this.boss.group.position;
      for (let i = 0; i < 34; i++) this.emit('puff', x, 1.4, z - 1.5, 0.8, 0.7, i % 3 ? this.caps.walker[i % this.caps.walker.length] : WHITE, 6, 5, -5);
      this.boss.dispose(this.scene);
      this.boss = null;
    }
    const windUp = sim.boss?.state === 'windUp' && !sim.over;
    this.target.visible = windUp;
    if (windUp) {
      this.target.position.x = sim.boss!.targetX;
      this.target.position.z = SQUAD.frontZ + 0.8;
      this.targetFill.scale.setScalar(Math.max(0.01, 1 - sim.boss!.timer / BOSS.windUp));
    }
  }

  private drawBullets(sim: Sim): void {
    this.bullets.begin();
    const tint = sim.gunLevel ? AMBER : LIME;
    // Thinner shots when there are hundreds, so they do not melt into a blob.
    const size = (sim.gunLevel ? 0.17 : 0.13) * Math.min(1, (110 / Math.max(1, sim.bullets.length)) ** 0.35);
    for (const b of sim.bullets) {
      this.bullets.put(b.x + 0.3 * (b.left / GUN.range), 1.1, b.z, 0, Math.atan2(b.vx, b.vz), 0, size, size, size * 4.4, tint);
    }
    this.bullets.end();
  }

  private drawParticles(dt: number): void {
    const { puffs, glows, coins, looseTanks } = this;
    for (const bits of [puffs, glows, coins, looseTanks]) bits.begin();
    const extra: Particle[] = [];
    this.particles = this.particles.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) return false;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.15 && p.vy < 0 && Math.abs(p.x) < this.halfWidth + 0.8) {
        p.y = 0.15;
        p.vy *= -0.4;
      }
      const left = 1 - p.age / p.life;
      const spin = p.age * p.spin;
      if (p.kind === 'puff') {
        const s = p.size * Math.min(1, p.age * 14) * Math.sqrt(left);
        puffs.put(p.x, p.y, p.z, spin, spin, 0, s, s, s, p.tint);
      } else if (p.kind === 'glow') {
        const s = p.size * (0.6 + left * 0.6);
        glows.put(p.x, p.y, p.z, 0, 0, 0, s, s, s, p.tint);
      } else if (p.kind === 'coin') {
        const s = p.size * Math.min(1, left * 4);
        coins.put(p.x, p.y, p.z, 0, this.time * 9 + p.spin, 0, s, s, s, WHITE);
      } else {
        looseTanks.put(p.x, p.y, p.z, spin, 0, spin * 0.7, p.size, p.size, p.size, WHITE);
        if (Math.random() < dt * 40) {
          extra.push({ ...p, kind: 'puff', size: 0.35, age: 0, life: 0.35, vx: 0, vy: 0.5, vz: 0, gravity: 0, tint: WHITE });
        }
      }
      return true;
    });
    this.particles.push(...extra);
    for (const bits of [puffs, glows, coins, looseTanks]) bits.end();
  }

  /** If the device struggles, draw fewer pixels, then drop the fine surface patterns. */
  private watchSpeed(dt: number): void {
    if (dt > 1 / 40 && dt < 0.2) this.slowFrames++;
    else this.slowFrames = Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames < 45) return;
    this.slowFrames = 0;
    // First a slightly softer picture, then plainer surfaces, then softer again.
    if (this.pixelRatio > 1.3 || (isSimple() && this.pixelRatio > 0.8)) {
      this.pixelRatio = Math.max(0.75, this.pixelRatio * 0.8);
      this.resize();
    } else simplify();
  }
}
