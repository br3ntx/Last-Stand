// The rules of the game. Nothing in here draws anything, so bots can play it without a screen.
import { BOSS, DIG, GUN, HUGGER, MONSTERS, PUFFBALL, QUAKE, ROAD, SHIELDS, SPIKES, SQUAD, SWAP, TANKS, TRICKS, type MonsterType } from './config.ts';
import { LAYOUTS, swapLanes, type Barricade, type BossSpawn, type Lane, type Level, type Reward, type Wave, type World } from './levels.ts';
import { STARTING_GEAR, valueAt, type Gear } from './upgrades.ts';

export interface Soldier {
  id: number;
  x: number;
  z: number;
  /** Seconds until the next shot. */
  reload: number;
  /** Still running over from a barricade. */
  joining: boolean;
  /** How fast they are moving right now, for the walk animation. */
  pace: number;
}

export interface Monster {
  id: number;
  type: MonsterType;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  bite: number;
  biteWait: number;
  /** Counts down after a hit, for the white flash. */
  flash: number;
  tint: number;
  lane: Lane;
  /** How many times its HP was multiplied. */
  power: number;
  /** Whose clothes it wears. Only differs from the level in endless mode. */
  outfit: World;
  /** Bullets left before the shield breaks. 0 means it has none. */
  shield: number;
  /** Counts down after the shield gets hit. */
  shieldFlash: number;
  /** In the air, on the way to its new lane. */
  hop?: { wait: number; done: number; from: number; to: number };
  /** A Tank hugger on a tank, or in the air on its way there. */
  hug?: Hug;
}

interface Hug {
  tank: Tank;
  /** 0 to 1 while it flies over. */
  jump: number;
  from: { x: number; z: number };
  /** Where on the tank it sits. */
  side: number;
  /** Seconds until the next pump. */
  pump: number;
}

export interface Bullet {
  x: number;
  z: number;
  vx: number;
  vz: number;
  left: number;
}

export interface Tank {
  id: number;
  /** Middle of its lane. */
  x: number;
  z: number;
  hp: number;
  data: Barricade;
}

/** slam: one big hit where the circle is. spikes: straight lines down the road. quake: every lane at once. */
export type Move = 'slam' | 'spikes' | 'quake';

export interface Boss {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  data: BossSpawn;
  state: 'walk' | 'rest' | 'windUp' | 'under';
  timer: number;
  /** Where the hit will land. Locked in when the wind-up starts. */
  targetX: number;
  flash: number;
  /** What he is winding up for, and how many attacks he has done. */
  move: Move;
  attacks: number;
  /** Where the spikes will fly. */
  lines: number[];
  /** How many times he has used his trick, and seconds until he may again. */
  tricks: number;
  trickWait: number;
  /** Counts down while he shows that he is doing it. */
  cast: number;
}

/** Something a boss put on the road. He hardly takes damage until it is gone. */
export interface Prop {
  id: number;
  kind: 'mushroom' | 'bubble' | 'ice' | 'speaker' | 'battery';
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  flash: number;
  age: number;
  /** A bubble flies from where the soldier stood to its own spot. */
  from: { x: number; z: number };
  to: { x: number; z: number };
}

export interface Swap {
  time: number;
  phase: 'warn' | 'cross' | 'rise';
  /** The lanes that trade places, counted from the left. */
  a: number;
  b: number;
  /** The tanks on their way over, and where they came from. */
  sliding: { queue: Tank[]; from: number; to: number } | null;
}

interface Stream {
  wave: Wave;
  start: number;
  sent: number;
}

export type GameEvent =
  | { kind: 'shot'; x: number; z: number }
  | { kind: 'kill'; type: MonsterType; x: number; z: number; coins: number; tint: number; outfit: World }
  /** hits: how many came off at once. left: what the number says now. */
  | { kind: 'shieldHit'; x: number; z: number; hits: number; left: number; big: boolean }
  | { kind: 'shieldBreak'; x: number; z: number; outfit: World; big: boolean }
  | { kind: 'puffballBlast'; x: number; z: number }
  | { kind: 'hug'; x: number; z: number }
  | { kind: 'pump'; x: number; z: number; hp: number }
  | { kind: 'lost'; x: number; z: number }
  /** left: how much of the tank's HP is still there, 0 to 1. */
  | { kind: 'tankHit'; x: number; left: number }
  | { kind: 'monsterHit'; x: number }
  | { kind: 'bossArrives'; final: boolean }
  | { kind: 'windUp'; move: Move }
  | { kind: 'spikes' }
  /** The speakers call one more runner. */
  | { kind: 'beat' }
  | { kind: 'quake'; x: number; z: number }
  /** Sand Maw goes down, and comes back up. */
  | { kind: 'dig'; x: number; z: number; down: boolean }
  | { kind: 'wave'; wave: number }
  /** left: seconds until the lanes swap. */
  | { kind: 'swapWarning'; left: number }
  | { kind: 'swap' }
  | { kind: 'swapDone' }
  | { kind: 'bossHit'; x: number; z: number; lost: number }
  | { kind: 'break'; x: number; z: number; reward: Reward; look: Barricade['look'] }
  | { kind: 'bossDown'; x: number; z: number; final: boolean }
  /** A boss does his trick. */
  | { kind: 'trick'; prop: Prop['kind'] }
  | { kind: 'propHit'; prop: Prop['kind']; x: number; left: number }
  /** last: the boss takes full damage again. */
  | { kind: 'propBreak'; prop: Prop['kind']; x: number; z: number; hp: number; last: boolean }
  | { kind: 'heal'; x: number; z: number; hp: number }
  | { kind: 'end'; won: boolean };

/** Half the width of a barricade. */
const RACK_HALF = 1.98;
const FIRST_SWING_WAIT = 0.6;

/** Small repeatable random number generator, so a bot run can be replayed exactly. */
function makeRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where each soldier stands, for a squad of n. The front row is always at z = 0. */
function formation(n: number): { x: number; z: number }[] {
  const gap = n > 40 ? 0.84 : n > 24 ? 0.92 : 1.02;
  const reach = SQUAD.maxWidth / 2;
  const spots: { x: number; z: number; d: number }[] = [];
  for (let row = -12; row <= 12; row++) {
    for (let col = -4; col <= 4; col++) {
      const x = col * gap + (row & 1 ? gap / 2 : 0);
      const z = row * gap * 0.88;
      if (Math.abs(x) <= reach) spots.push({ x, z, d: Math.hypot(x, z * 1.1) + x * 0.001 });
    }
  }
  spots.sort((a, b) => a.d - b.d);
  const used = spots.slice(0, n);
  const front = Math.min(...used.map((s) => s.z));
  const middle = (Math.min(...used.map((s) => s.x)) + Math.max(...used.map((s) => s.x))) / 2;
  return used.map((s) => ({ x: s.x - middle, z: s.z - front }));
}
const formations = Array.from({ length: SQUAD.maxSoldiers + 1 }, (_, n) => (n ? formation(n) : []));

export class Sim {
  readonly level: Level;
  lanes: Lane[];
  /** Set while the lanes trade places, from the first arrow until the wall is back. */
  swap: Swap | null = null;
  /** Half the width of this level's road. */
  readonly halfWidth: number;
  /** Which wave endless mode is on. */
  wave = 0;
  time = 0;
  coins = 0;
  kills = 0;
  gunLevel = 0;
  over: null | 'won' | 'lost' = null;
  /** What new zombies wear. Endless mode changes it after every boss, along with the music. */
  outfit: World;

  /** Middle of the squad, and where the player wants it to be. */
  squadX = 0;
  targetX = 0;

  soldiers: Soldier[] = [];
  monsters: Monster[] = [];
  bullets: Bullet[] = [];
  /** One queue of barricades for each tank lane. The first in each is the one you can hit. */
  queues: Tank[][] = [];
  boss: Boss | null = null;
  /** What he put on the road. */
  props: Prop[] = [];
  /** Prickles' spikes in the air. */
  spikes: { id: number; x: number; z: number; left: number }[] = [];
  events: GameEvent[] = [];

  private random: () => number;
  private nextId = 1;
  private streams: Stream[];
  private bosses: BossSpawn[];
  private nextWaveAt = 0;
  private hordeLanes: Lane[];
  private tankLanes: Lane[];
  private baseDamage: number;
  private fireRate: number;
  private tanksAdded = 0;
  private bossesBeaten = 0;
  private nextRunner = 0;
  private swaps: number[];

  constructor(level: Level, seed = 1, gear: Gear = STARTING_GEAR) {
    this.level = level;
    this.outfit = level.world;
    this.lanes = LAYOUTS[level.layout];
    this.halfWidth = this.lanes[this.lanes.length - 1].right;
    this.swaps = level.endless ? [SWAP.endlessFirst] : [...level.swaps];
    this.hordeLanes = this.lanes.filter((l) => l.kind === 'horde');
    this.tankLanes = this.lanes.filter((l) => l.kind === 'tanks');
    this.baseDamage = valueAt('damage', gear.damage);
    this.fireRate = valueAt('fireRate', gear.fireRate);
    this.random = makeRandom(seed);
    this.streams = level.waves.map((wave) => ({ wave, start: 0, sent: 0 }));
    this.bosses = [...level.bosses];
    const spots = formations[SQUAD.startSoldiers];
    for (const s of spots) this.addSoldier(s.x, SQUAD.frontZ + s.z, false);
    this.queues = this.tankLanes.map(() => []);
    for (const b of level.barricades) this.addTank(b);
    // A few monsters are already on the bridge, so there is something to shoot straight away.
    for (const z of [-15, -21, -27]) this.addMonster('walker', level.waves[0]?.hp ?? 1, z);
  }

  /** How fast zombies move. DJ Spore's speakers turn it up. */
  get tempo(): number {
    return this.props.some((p) => p.kind === 'speaker') ? TRICKS.speaker.tempo : 1;
  }

  /** Something is up that soaks up nearly all damage to the boss. Ice only stops what hits it. */
  get guarded(): boolean {
    return this.props.some((p) => p.kind !== 'ice');
  }

  get damage(): number {
    return this.baseDamage * GUN.upgradeMultiplier ** this.gunLevel;
  }

  /** 0 to 1. Reaches 1 when the final boss arrives. */
  get progress(): number {
    return Math.min(1, this.time / this.level.length);
  }

  /** How far the squad can slide to each side without leaving the road. */
  get reach(): number {
    const spots = formations[Math.min(this.soldiers.length, SQUAD.maxSoldiers)];
    const half = spots.length ? Math.max(...spots.map((s) => Math.abs(s.x))) : 0;
    return Math.max(0, this.halfWidth - SQUAD.margin - 0.3 - half);
  }

  step(dt: number): void {
    if (this.over) return;
    this.time += dt;
    this.spawn();
    this.moveLanes(dt);
    this.moveSquad(dt);
    this.shoot(dt);
    this.moveBullets(dt);
    this.moveTanks(dt);
    this.moveMonsters(dt);
    this.moveBoss(dt);
    this.moveSpikes(dt);
    this.moveProps(dt);
    if (this.soldiers.length === 0) this.end(false);
  }

  private end(won: boolean): void {
    if (this.over) return;
    this.over = won ? 'won' : 'lost';
    this.events.push({ kind: 'end', won });
  }

  private addSoldier(x: number, z: number, joining: boolean): void {
    if (this.soldiers.length >= SQUAD.maxSoldiers) return;
    const reload = this.random() / this.fireRate;
    this.soldiers.push({ id: this.nextId++, x, z, reload, joining, pace: 0 });
  }

  private addTank(data: Barricade): void {
    const i = this.tanksAdded++ % this.tankLanes.length;
    const lane = this.tankLanes[i];
    const queue = this.queues[i];
    const z = Math.min(TANKS.holdZ - queue.length * TANKS.spacing, (queue[queue.length - 1]?.z ?? Infinity) - TANKS.spacing);
    queue.push({ id: this.nextId++, x: (lane.left + lane.right) / 2, z, hp: data.hp, data });
  }

  /** How close a monster can get to each side of its lane before the walls end. */
  private laneLimits(lane: Lane, radius: number): [number, number] {
    const wall = (x: number) => (Math.abs(x) === this.halfWidth ? 0.1 : 0.22) + radius;
    return [lane.left + wall(lane.left), lane.right - wall(lane.right)];
  }

  private addMonster(type: MonsterType, hpScale: number, z = ROAD.spawnZ, shield?: Wave['shield']): void {
    const base = MONSTERS[type];
    const lane = this.hordeLanes[Math.floor(this.random() * this.hordeLanes.length)];
    const [left, right] = this.laneLimits(lane, base.radius);
    const hp = base.hp * hpScale;
    this.monsters.push({
      id: this.nextId++,
      type,
      x: left + this.random() * (right - left),
      z: z - this.random() * 1.5,
      hp,
      maxHp: hp,
      bite: base.bite,
      biteWait: 0,
      flash: 0,
      tint: Math.floor(this.random() * 3),
      lane,
      power: hpScale,
      outfit: this.outfit,
      shield: shield && this.random() < shield.share ? shield.hits : 0,
      shieldFlash: 0,
    });
  }

  private spawn(): void {
    const { endless } = this.level;
    if (endless) while (this.queues[0].length < 4) this.addTank(endless.barricade(this.tanksAdded + 1));
    if (endless && this.time >= this.nextWaveAt) {
      this.wave++;
      const next = endless.wave(this.wave);
      for (const wave of next.waves) this.streams.push({ wave, start: this.time, sent: 0 });
      if (next.boss) this.bosses.push({ ...next.boss, at: this.time });
      this.nextWaveAt = this.time + next.length;
      this.events.push({ kind: 'wave', wave: this.wave });
    }
    for (const s of this.streams) {
      const { from, to, count, type, hp, shield } = s.wave;
      const part = Math.min(1, Math.max(0, (this.time - s.start - from) / (to - from)));
      for (const due = Math.floor(part * count); s.sent < due; s.sent++) this.addMonster(type, hp ?? 1, ROAD.spawnZ, shield);
    }
    if (endless) this.streams = this.streams.filter((s) => s.sent < s.wave.count);

    const next = this.bosses[0];
    if (next && this.time >= next.at && !this.boss) {
      this.bosses.shift();
      const lane = this.hordeLanes[Math.floor(this.random() * this.hordeLanes.length)];
      this.boss = {
        x: (lane.left + lane.right) / 2,
        z: ROAD.spawnZ,
        hp: next.hp,
        maxHp: next.hp,
        data: next,
        state: 'walk',
        timer: 0,
        targetX: 0,
        flash: 0,
        move: 'slam',
        attacks: 0,
        lines: [],
        tricks: 0,
        trickWait: 0,
        cast: 0,
      };
      this.events.push({ kind: 'bossArrives', final: !!next.final });
    }
  }

  /** Whether a boss is here or about to be. */
  private bossNear(): boolean {
    if (this.boss) return true;
    const soon = this.time + SWAP.bossGap;
    const { endless } = this.level;
    if (endless) return soon > this.nextWaveAt && !!endless.wave(this.wave + 1).boss;
    return this.bosses.some((b) => b.at < soon);
  }

  private moveLanes(dt: number): void {
    const { swap } = this;
    if (!swap) {
      if (!this.swaps.length || this.time < this.swaps[0] || this.bossNear()) return;
      this.swaps.shift();
      if (this.level.endless) this.swaps.push(this.time + SWAP.endlessEvery);
      // With three lanes, the middle one trades with a side that has the other kind.
      const middle = this.lanes.length > 2 ? 1 : 0;
      const others = this.lanes.flatMap((l, i) => (l.kind !== this.lanes[middle].kind ? [i] : []));
      const other = others[Math.floor(this.random() * others.length)];
      this.swap = { time: 0, phase: 'warn', a: Math.min(middle, other), b: Math.max(middle, other), sliding: null };
      this.events.push({ kind: 'swapWarning', left: SWAP.warn });
      return;
    }
    const before = swap.time;
    swap.time += dt;
    if (swap.phase === 'warn') {
      const left = SWAP.warn - Math.floor(swap.time);
      if (left > 0 && Math.floor(before) !== Math.floor(swap.time)) this.events.push({ kind: 'swapWarning', left });
      if (swap.time >= SWAP.warn) this.startCrossing(swap);
      return;
    }
    const { sliding } = swap;
    if (sliding) {
      const k = Math.min(1, (swap.time - SWAP.warn) / SWAP.cross);
      for (const t of sliding.queue) t.x = sliding.from + (sliding.to - sliding.from) * k * k * (3 - 2 * k);
    }
    if (swap.phase === 'cross' && swap.time >= SWAP.warn + SWAP.cross) {
      swap.phase = 'rise';
      swap.sliding = null;
      this.events.push({ kind: 'swapDone' });
    }
    if (swap.time >= SWAP.warn + SWAP.cross + SWAP.rise) this.swap = null;
  }

  /** The wall is down: every lane, tank and zombie gets its new place. */
  private startCrossing(swap: Swap): void {
    const old = this.lanes;
    const next = swapLanes(old, swap.a, swap.b);
    const moved = new Map([[old[swap.a], next[swap.b]], [old[swap.b], next[swap.a]]]);
    this.lanes = next;
    this.hordeLanes = next.filter((l) => l.kind === 'horde');
    this.tankLanes = this.tankLanes.map((lane, i) => {
      const to = moved.get(lane);
      if (!to) return lane;
      swap.sliding = { queue: this.queues[i], from: (lane.left + lane.right) / 2, to: (to.left + to.right) / 2 };
      return to;
    });
    for (const m of this.monsters) {
      const to = moved.get(m.lane);
      if (!to) continue;
      const radius = MONSTERS[m.type].radius;
      const [left, right] = this.laneLimits(m.lane, radius);
      const [toLeft, toRight] = this.laneLimits(to, radius);
      m.lane = to;
      // Those already past the wall are busy with the squad.
      if (m.hug || m.z > ROAD.dividerStartZ) continue;
      const spot = Math.min(1, Math.max(0, (m.x - left) / (right - left)));
      m.hop = { wait: (m.id % 5) * 0.25 * (SWAP.cross - SWAP.hop), done: 0, from: m.x, to: toLeft + spot * (toRight - toLeft) };
    }
    swap.phase = 'cross';
    this.events.push({ kind: 'swap' });
  }

  private moveSquad(dt: number): void {
    const reach = this.reach;
    const goal = Math.min(reach, Math.max(-reach, this.targetX));
    const step = SQUAD.moveSpeed * dt;
    const before = this.squadX;
    this.squadX += Math.min(step, Math.max(-step, goal - this.squadX));
    const slide = this.squadX - before;

    const spots = formations[this.soldiers.length];
    this.soldiers.forEach((s, i) => {
      const gx = this.squadX + spots[i].x;
      const gz = SQUAD.frontZ + spots[i].z;
      if (!s.joining) s.x += slide;
      const dx = gx - s.x;
      const dz = gz - s.z;
      const d = Math.hypot(dx, dz);
      const speed = s.joining ? 13 : 5;
      const move = Math.min(d, speed * dt);
      if (d > 0.001) {
        s.x += (dx / d) * move;
        s.z += (dz / d) * move;
      }
      const pace = Math.min(1, (move + Math.abs(slide)) / dt / 6);
      s.pace += (pace - s.pace) * Math.min(1, dt * 12);
      if (s.joining && d < 0.5) s.joining = false;
    });
  }

  private shoot(dt: number): void {
    for (const s of this.soldiers) {
      s.reload -= dt;
      if (s.joining || s.reload > 0) continue;
      s.reload += 1 / this.fireRate;
      if (s.reload < 0) s.reload = 0;

      // Turn a little toward the closest monster that is nearly straight ahead.
      let vx = 0;
      let bestZ = -GUN.range;
      const consider = (x: number, z: number, radius: number) => {
        if (z > bestZ && z < s.z - 0.4 && Math.abs(x - s.x) < GUN.aimAssist + radius) {
          bestZ = z;
          vx = ((x - s.x) / Math.max(1, s.z - z)) * GUN.bulletSpeed;
        }
      };
      for (const m of this.monsters) consider(m.x, m.z, MONSTERS[m.type].radius);
      for (const p of this.props) consider(p.x, p.z, TRICKS[p.kind].radius);
      if (this.boss && this.boss.state !== 'under') consider(this.boss.x, this.boss.z, 1.6 * this.boss.data.scale);

      const limit = GUN.bulletSpeed * 0.35;
      vx = Math.min(limit, Math.max(-limit, vx));
      const z = s.z - 1;
      this.bullets.push({ x: s.x, z, vx, vz: -GUN.bulletSpeed, left: GUN.range });
      this.events.push({ kind: 'shot', x: s.x, z });
    }
  }

  private moveBullets(dt: number): void {
    const fronts = this.queues.flatMap((q) => q.slice(0, 1));
    this.bullets = this.bullets.filter((b) => {
      const fromZ = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.left += b.vz * dt;
      if (b.left <= 0) return false;

      // Of everything the bullet passed through this step, hit the closest one.
      let hit: Monster | null = null;
      let hitZ = -Infinity;
      for (const m of this.monsters) {
        const r = MONSTERS[m.type].radius;
        if (m.z > hitZ && m.z - r < fromZ && m.z + r > b.z && Math.abs(m.x - b.x) < r) {
          hit = m;
          hitZ = m.z;
        }
      }
      const prop = this.props.find((p) => {
        const r = TRICKS[p.kind].radius;
        // Ice behind her stops nothing.
        if (p.kind === 'ice' && this.boss && p.z < this.boss.z) return false;
        return p.z > hitZ && p.z - r < fromZ && p.z + r > b.z && Math.abs(p.x - b.x) < r;
      });
      if (prop) {
        this.hurtProp(prop, prop.kind === 'ice' ? 1 : this.damage);
        return false;
      }
      const boss = this.boss;
      if (boss && boss.state !== 'under' && boss.z > hitZ) {
        const r = 1.6 * boss.data.scale;
        if (boss.z - r < fromZ && boss.z + r > b.z && Math.abs(boss.x - b.x) < r) {
          this.hurtBoss(this.damage * (this.guarded ? TRICKS.guard : 1));
          return false;
        }
      }
      if (hit) {
        if (hit.shield > 0) this.hurtShield(hit, 1);
        else this.hurtMonster(hit, this.damage);
        return false;
      }
      for (const t of fronts) {
        if (Math.abs(b.x - t.x) < RACK_HALF && b.z < t.z + 0.6 && fromZ > t.z - 1) {
          t.hp -= this.damage;
          this.events.push({ kind: 'tankHit', x: t.x, left: Math.min(1, Math.max(0, t.hp / t.data.hp)) });
          return false;
        }
      }
      return Math.abs(b.x) < this.halfWidth + 2;
    });
  }

  private pay(coins: number): number {
    const amount = Math.round(coins * this.level.coinRate);
    this.coins += amount;
    return amount;
  }

  private hurtMonster(m: Monster, damage: number): void {
    if (m.hp <= 0) return;
    m.hp -= damage;
    m.flash = 0.09;
    if (m.hp > 0) {
      this.events.push({ kind: 'monsterHit', x: m.x });
      return;
    }
    const coins = this.pay(MONSTERS[m.type].coins);
    this.kills++;
    this.events.push({ kind: 'kill', type: m.type, x: m.x, z: m.z, coins, tint: m.tint, outfit: m.outfit });
    if (m.type === 'puffball') this.blowUp(m);
  }

  private hurtShield(m: Monster, hits: number): void {
    const before = m.shield;
    m.shield = Math.max(0, m.shield - hits);
    m.shieldFlash = 0.09;
    const big = m.type === 'toadstool';
    this.events.push({ kind: 'shieldHit', x: m.x, z: m.z, hits: before - m.shield, left: m.shield, big });
    if (m.shield === 0) this.events.push({ kind: 'shieldBreak', x: m.x, z: m.z, outfit: m.outfit, big });
  }

  /** A blast hits the shield if there is one, and the zombie if not. */
  private blast(m: Monster, damage: number): void {
    if (m.hp <= 0) return;
    if (m.shield > 0) this.hurtShield(m, Math.max(SHIELDS.blast, Math.ceil(m.shield * SHIELDS.blastShare)));
    else this.hurtMonster(m, damage);
  }

  /** A Puffball takes everyone around it along, and can set off the next one. */
  private blowUp(puff: Monster): void {
    this.events.push({ kind: 'puffballBlast', x: puff.x, z: puff.z });
    for (const m of this.monsters) {
      if (m === puff || Math.hypot(m.x - puff.x, m.z - puff.z) > PUFFBALL.radius + MONSTERS[m.type].radius * 0.5) continue;
      this.blast(m, PUFFBALL.damage * puff.power);
    }
  }

  private hurtBoss(damage: number): void {
    const boss = this.boss;
    if (!boss) return;
    boss.hp -= damage;
    boss.flash = 0.07;
    if (boss.hp > 0) return;
    const final = !!boss.data.final;
    this.pay(final ? BOSS.coins : BOSS.coins / 5);
    this.kills++;
    this.events.push({ kind: 'bossDown', x: boss.x, z: boss.z, final });
    this.boss = null;
    // Whatever he left behind goes with him, and everyone in a bubble gets out.
    for (const p of this.props.splice(0)) this.clearProp(p, true);
    this.bossesBeaten++;
    const outfits = this.level.endless?.outfits;
    if (outfits) this.outfit = outfits[this.bossesBeaten % outfits.length];
    if (final) this.end(true);
  }

  // ------------------------------------------------------------ boss tricks

  private addProp(kind: Prop['kind'], from: Prop['from'], to: Prop['to'], hits = 0): void {
    const hp = kind === 'ice' ? hits : this.boss!.maxHp * TRICKS[kind].hp;
    this.props.push({ id: this.nextId++, kind, ...from, from, to, hp, maxHp: hp, flash: 0, age: 0 });
  }
  private hurtProp(p: Prop, damage: number): void {
    if (p.hp <= 0) return;
    p.hp -= damage;
    p.flash = 0.08;
    if (p.hp > 0) {
      this.events.push({ kind: 'propHit', prop: p.kind, x: p.x, left: p.hp / p.maxHp });
      return;
    }
    this.props = this.props.filter((o) => o !== p);
    this.clearProp(p, !this.props.length);
    // It was a part of him.
    if (p.kind !== 'ice') this.hurtBoss(p.maxHp);
  }
  private clearProp(p: Prop, last: boolean): void {
    this.events.push({ kind: 'propBreak', prop: p.kind, x: p.x, z: p.z, hp: p.maxHp, last });
    if (p.kind !== 'bubble') return;
    if (this.soldiers.length >= SQUAD.maxSoldiers) this.pay(GUN.fullSquadCoins);
    this.addSoldier(p.x, p.z, true);
  }

  /** Spots across the road, from left to right. */
  private spread(count: number): number[] {
    const reach = this.halfWidth * (count > 2 ? 0.7 : 0.62);
    return Array.from({ length: count }, (_, i) => (count > 1 ? (i / (count - 1)) * 2 - 1 : 0) * reach);
  }

  private moveProps(dt: number): void {
    for (const p of this.props) {
      const before = p.age;
      p.age += dt;
      p.flash = Math.max(0, p.flash - dt);
      if (p.kind === 'ice') {
        // `from.x` is where on the circle it started.
        const { wide, deep, turn } = TRICKS.ice;
        const a = p.from.x + p.age * turn;
        const out = Math.min(1, p.age / 0.5);
        if (this.boss) {
          p.x = this.boss.x + Math.cos(a) * wide * out;
          p.z = this.boss.z + Math.sin(a) * deep * out;
        }
      } else if (p.kind === 'bubble') {
        const k = Math.min(1, p.age / TRICKS.bubble.fly);
        p.x = p.from.x + (p.to.x - p.from.x) * k * (2 - k);
        p.z = p.from.z + (p.to.z - p.from.z) * k * (2 - k);
        if (p.age < TRICKS.bubble.life) continue;
        // Too late for this one.
        p.hp = 0;
        this.events.push({ kind: 'lost', x: p.x, z: p.z });
      } else if (p.kind === 'mushroom' && this.boss && p.age > TRICKS.mushroom.grow) {
        const { boss } = this;
        boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * TRICKS.mushroom.heal * dt);
        if (Math.floor(before * 2) !== Math.floor(p.age * 2)) this.events.push({ kind: 'heal', x: p.x, z: p.z, hp: boss.maxHp * TRICKS.mushroom.heal * 0.5 });
      }
    }
    this.props = this.props.filter((p) => p.hp > 0);
    const { boss } = this;
    if (!boss) return;
    if (this.tempo > 1) {
      this.nextRunner -= dt;
      if (this.nextRunner <= 0) {
        this.nextRunner = TRICKS.speaker.runner;
        this.addMonster('runner', boss.data.crew ?? 1);
        this.events.push({ kind: 'beat' });
      }
    }
    boss.cast = Math.max(0, boss.cast - dt);
    if (this.props.length || boss.data.simple) return;
    if (boss.data.who === 'worm') return;
    boss.trickWait -= dt;
    // One thing at a time: not while he swings.
    if (boss.state === 'windUp' || boss.trickWait > 0) return;
    if (boss.data.who === 'king') this.setUp(boss, 'mushroom');
    if (boss.data.who === 'dj') this.setUp(boss, 'speaker');
    if (boss.data.who === 'mecha') this.setUp(boss, 'battery');
    if (boss.data.who === 'jelly') this.blowBubbles(boss);
    if (boss.data.who === 'queen') this.raiseIce(boss);
    if (!this.props.length) return;
    boss.tricks++;
    boss.cast = 0.7;
    this.events.push({ kind: 'trick', prop: this.props[0].kind });
  }

  /** Puts two or three things across the road that guard him. */
  private setUp(boss: Boss, kind: 'mushroom' | 'speaker' | 'battery'): void {
    const { calls, near, z } = TRICKS[kind];
    const big = boss.data.final || boss.data.scale >= 1;
    if (boss.tricks >= (big ? calls.length : 1)) return;
    if (boss.hp > boss.maxHp * calls[boss.tricks] && (boss.tricks > 0 || boss.z < near)) return;
    for (const x of this.spread(big ? 3 : 2)) this.addProp(kind, { x, z }, { x, z });
  }

  private raiseIce(boss: Boss): void {
    const { count, seconds, least, times, every, near, hurt } = TRICKS.ice;
    if (boss.tricks >= times || (boss.z < near && boss.hp > boss.maxHp * hurt)) return;
    boss.trickWait = every;
    const hits = Math.max(least, Math.round(this.soldiers.length * this.fireRate * seconds));
    const spot = { x: boss.x, z: boss.z };
    for (let i = 0; i < count; i++) this.addProp('ice', { x: (i / count) * Math.PI * 2, z: 0 }, spot, hits);
  }

  private blowBubbles(boss: Boss): void {
    const { share, most, near, hurt, every, z } = TRICKS.bubble;
    if (boss.z < near && boss.hp > boss.maxHp * hurt) return;
    // Never the last one standing.
    const here = this.soldiers.flatMap((s, i) => (s.joining ? [] : [i]));
    const count = Math.min(most, here.length - 1, Math.max(1, Math.round(here.length * share)));
    if (count < 1) return;
    boss.trickWait = every;
    const picked = Array.from({ length: count }, () => here.splice(Math.floor(this.random() * here.length), 1)[0]).sort((a, b) => b - a);
    const spots = this.spread(count);
    picked.forEach((index, i) => {
      const { x, z: back } = this.takeOut(index);
      this.addProp('bubble', { x, z: back }, { x: spots[i], z });
    });
  }

  private moveTanks(dt: number): void {
    for (const queue of this.queues) {
      const front = queue[0];
      if (front && front.hp <= 0) {
        queue.shift();
        this.breakTank(front);
      }
      queue.forEach((t, i) => {
        const goal = TANKS.holdZ - i * TANKS.spacing;
        if (t.z < goal) t.z = Math.min(goal, t.z + TANKS.rollSpeed * dt);
      });
    }
  }

  private breakTank(t: Tank): void {
    const { reward, look } = t.data;
    this.events.push({ kind: 'break', x: t.x, z: t.z, reward, look });
    if (reward.kind === 'gun') this.gunLevel++;
    else {
      for (let i = 0; i < reward.count; i++) {
        if (this.soldiers.length >= SQUAD.maxSoldiers) this.pay(GUN.fullSquadCoins);
        this.addSoldier(t.x + ((i % 3) - 1) * 1.15, t.z - 1.6 - Math.floor(i / 3) * 1.1, true);
      }
    }
    for (const m of this.monsters) if (m.hug?.tank === t) this.hurtMonster(m, Infinity);
    const { enabled, radius, push, damage } = TANKS.burst;
    if (!enabled) return;
    for (const m of this.monsters) {
      if (Math.abs(m.z - t.z) > radius || m.hug) continue;
      if (m.type === 'toadstool') {
        // Too heavy to push, but his shield still feels it.
        if (m.shield > 0) this.blast(m, 0);
        continue;
      }
      m.z = Math.max(ROAD.spawnZ, m.z - push);
      this.blast(m, damage);
    }
  }

  /** Sends a Tank hugger to the closest tank that still has room. */
  private findTank(m: Monster): void {
    let best: Tank | null = null;
    let riders: number[] = [];
    for (const [front] of this.queues) {
      if (!front || front.hp <= 0) continue;
      const taken = this.monsters.filter((o) => o.hug?.tank === front).map((o) => o.hug!.side);
      if (taken.length >= HUGGER.room || (best && Math.abs(best.x - m.x) <= Math.abs(front.x - m.x))) continue;
      best = front;
      riders = taken;
    }
    if (!best) return;
    const side = [0, -1.15, 1.15].find((s) => !riders.includes(s)) ?? 0;
    m.hug = { tank: best, jump: 0, from: { x: m.x, z: m.z }, side, pump: HUGGER.pumpEvery };
  }

  private ride(m: Monster, hug: Hug, dt: number): void {
    const { tank, from } = hug;
    const landed = hug.jump >= 1;
    hug.jump = Math.min(1, hug.jump + dt / HUGGER.jumpTime);
    m.x = from.x + (tank.x + hug.side - from.x) * hug.jump;
    m.z = from.z + (tank.z + 0.8 - from.z) * hug.jump;
    if (hug.jump < 1) return;
    if (!landed) this.events.push({ kind: 'hug', x: m.x, z: m.z });
    hug.pump -= dt;
    if (hug.pump > 0) return;
    hug.pump += HUGGER.pumpEvery;
    const hp = Math.min(tank.data.hp * HUGGER.pump, tank.data.hp * HUGGER.most - tank.hp);
    if (hp <= 0) return;
    tank.hp += hp;
    this.events.push({ kind: 'pump', x: m.x, z: m.z, hp });
  }

  private moveMonsters(dt: number): void {
    const { tempo } = this;
    for (const m of this.monsters) {
      if (m.hp <= 0) continue;
      const base = MONSTERS[m.type];
      m.flash = Math.max(0, m.flash - dt);
      m.biteWait = Math.max(0, m.biteWait - dt);
      m.shieldFlash = Math.max(0, m.shieldFlash - dt);
      if (m.hop) {
        // Jumps sideways without slowing down.
        m.z += base.speed * tempo * dt;
        m.hop.wait -= dt;
        if (m.hop.wait > 0) continue;
        m.hop.done = Math.min(1, m.hop.done + dt / SWAP.hop);
        m.x = m.hop.from + (m.hop.to - m.hop.from) * m.hop.done;
        if (m.hop.done === 1) m.hop = undefined;
        continue;
      }
      if (m.type === 'hugger' && !m.hug && m.z > HUGGER.jumpZ) this.findTank(m);
      if (m.hug) {
        this.ride(m, m.hug, dt);
        continue;
      }

      let goalX = m.x;
      let goalZ = m.z + 10;
      const open = m.z > ROAD.dividerStartZ;
      if (open) {
        // Past the wall: go for the closest soldier.
        let best = Infinity;
        for (const s of this.soldiers) {
          const d = Math.hypot(s.x - m.x, s.z - m.z);
          if (d < best) {
            best = d;
            goalX = s.x;
            goalZ = s.z;
          }
        }
        if (best < base.radius + 0.4 && m.biteWait === 0) {
          this.bite(m);
          continue;
        }
      }
      const dx = goalX - m.x;
      const dz = goalZ - m.z;
      const d = Math.hypot(dx, dz) || 1;
      m.x += (dx / d) * base.speed * tempo * dt;
      m.z += (dz / d) * base.speed * tempo * dt;
      if (!open) {
        const [left, right] = this.laneLimits(m.lane, base.radius);
        m.x = Math.min(right, Math.max(left, m.x));
      }
    }
    // Keep them from standing inside each other.
    const list = this.monsters.filter((m) => !m.hug && !m.hop);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const min = (MONSTERS[a.type].radius + MONSTERS[b.type].radius) * 0.95;
        const dz = a.z - b.z;
        if (dz > min || dz < -min) continue;
        const dx = a.x - b.x;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = ((min - d) / d) * 0.2;
        a.x += dx * push;
        a.z += dz * push * 0.5;
        b.x -= dx * push;
        b.z -= dz * push * 0.5;
      }
    }
    this.monsters = this.monsters.filter((m) => m.hp > 0 && m.z < 16);
  }

  private bite(m: Monster): void {
    if (m.type === 'puffball') {
      for (let i = 0; i < m.bite; i++) this.takeClosest(m);
      m.hp = 0;
      this.blowUp(m);
      return;
    }
    if (!this.takeClosest(m)) return;
    m.biteWait = 0.45;
    if (--m.bite <= 0) {
      m.hp = 0;
      this.events.push({ kind: 'kill', type: m.type, x: m.x, z: m.z, coins: 0, tint: m.tint, outfit: m.outfit });
    }
  }

  private takeClosest(m: Monster): boolean {
    let best = -1;
    let bestD = Infinity;
    this.soldiers.forEach((s, i) => {
      const d = Math.hypot(s.x - m.x, s.z - m.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best < 0) return false;
    this.removeSoldier(best);
    return true;
  }

  private removeSoldier(index: number): void {
    const { x, z } = this.takeOut(index);
    this.events.push({ kind: 'lost', x, z });
  }

  private takeOut(index: number): Soldier {
    const s = this.soldiers[index];
    // The last soldier takes the empty place, so the whole squad does not reshuffle.
    const last = this.soldiers.pop()!;
    if (index < this.soldiers.length) this.soldiers[index] = last;
    return s;
  }

  private moveBoss(dt: number): void {
    const boss = this.boss;
    if (!boss) return;
    boss.flash = Math.max(0, boss.flash - dt);
    boss.timer -= dt;
    if (this.dig(boss, dt)) return;
    if (boss.state === 'walk') {
      boss.z += BOSS.walkSpeed * dt;
      if (boss.z >= BOSS.stopZ) {
        boss.z = BOSS.stopZ;
        // In front of everyone now, so he can be in any lane.
        boss.state = 'rest';
        boss.timer = FIRST_SWING_WAIT;
      }
      return;
    }
    if (boss.state === 'rest') {
      const limit = this.halfWidth - 1.4;
      const goal = Math.min(limit, Math.max(-limit, this.squadX));
      const step = BOSS.followSpeed * dt;
      boss.x += Math.min(step, Math.max(-step, goal - boss.x));
      if (boss.timer <= 0) {
        boss.state = 'windUp';
        boss.timer = BOSS.windUp;
        boss.targetX = boss.x;
        boss.move = this.pickMove(boss);
        this.events.push({ kind: 'windUp', move: boss.move });
      }
      return;
    }
    if (boss.timer > 0) return;
    boss.attacks++;
    boss.state = 'rest';
    const batteries = this.props.filter((p) => p.kind === 'battery').length;
    boss.timer = BOSS.rest / (boss.data.fury ?? 1) / (1 + batteries * TRICKS.battery.speed);
    if (boss.move === 'spikes') {
      for (const x of boss.lines) this.spikes.push({ id: this.nextId++, x, z: boss.z, left: SPIKES.most });
      this.events.push({ kind: 'spikes' });
      return;
    }
    if (boss.move === 'quake') {
      const here = this.soldiers.length;
      const count = Math.min(QUAKE.most, here - 1, Math.max(1, Math.round(here * QUAKE.share)));
      for (let i = 0; i < count; i++) this.removeSoldier(Math.floor(this.random() * this.soldiers.length));
      this.events.push({ kind: 'quake', x: boss.x, z: boss.z });
      return;
    }
    const hitZ = SQUAD.frontZ + 0.8;
    const near = this.soldiers
      .map((s, i) => ({ i, d: Math.hypot(s.x - boss.targetX, (s.z - hitZ) * 0.7) }))
      .filter((o) => o.d < BOSS.hitRadius && !this.soldiers[o.i].joining)
      .sort((a, b) => a.d - b.d)
      .slice(0, BOSS.soldiersPerHit)
      .map((o) => o.i)
      .sort((a, b) => b - a);
    for (const i of near) this.removeSoldier(i);
    this.events.push({ kind: 'bossHit', x: boss.targetX, z: hitZ, lost: near.length });
  }

  /** Sand Maw's trick. True while he is under the road. */
  private dig(boss: Boss, dt: number): boolean {
    if (boss.data.who !== 'worm' || boss.data.simple) return false;
    if (boss.state !== 'under') {
      boss.trickWait -= dt;
      if (boss.state === 'windUp' || boss.trickWait > 0 || boss.tricks >= DIG.heals.length || boss.hp > boss.maxHp * DIG.hurt) return false;
      boss.state = 'under';
      boss.timer = DIG.time;
      boss.tricks++;
      this.events.push({ kind: 'dig', x: boss.x, z: boss.z, down: true });
      return true;
    }
    const before = boss.timer + dt;
    const heal = (boss.maxHp * DIG.heals[boss.tricks - 1]) / DIG.time;
    boss.hp = Math.min(boss.maxHp, boss.hp + heal * dt);
    if (Math.floor(before * 2) !== Math.floor(boss.timer * 2)) this.events.push({ kind: 'heal', x: boss.x, z: boss.z, hp: heal * 0.5 });
    // Keeps coming if he was still on his way, and follows the squad if not.
    if (boss.z < BOSS.stopZ) boss.z = Math.min(BOSS.stopZ, boss.z + DIG.speed * dt);
    else {
      const limit = this.halfWidth - 1.4;
      const step = BOSS.followSpeed * 2 * dt;
      boss.x += Math.min(step, Math.max(-step, Math.min(limit, Math.max(-limit, this.squadX)) - boss.x));
    }
    if (boss.timer > 0) return true;
    boss.trickWait = DIG.every;
    boss.state = boss.z < BOSS.stopZ ? 'walk' : 'rest';
    boss.timer = FIRST_SWING_WAIT;
    this.events.push({ kind: 'dig', x: boss.x, z: boss.z, down: false });
    return true;
  }

  private pickMove(boss: Boss): Move {
    if (boss.data.simple) return 'slam';
    if (boss.data.who === 'cactus' && boss.attacks % 3 < 2) {
      const count = boss.data.final || boss.data.scale >= 1 ? 3 : 2;
      boss.lines = Array.from({ length: count }, (_, i) => boss.x + (i - (count - 1) / 2) * SPIKES.gap).filter((x) => Math.abs(x) < this.halfWidth);
      return 'spikes';
    }
    if (boss.data.who === 'yeti' && boss.attacks % 3 === 0) return 'quake';
    return 'slam';
  }

  private moveSpikes(dt: number): void {
    for (const s of this.spikes) {
      const from = s.z;
      s.z += SPIKES.speed * dt;
      // Front to back, until it has taken enough.
      const inWay = this.soldiers
        .map((o, i) => ({ i, z: o.z, hit: !o.joining && Math.abs(o.x - s.x) < SPIKES.half && o.z > from - 0.3 && o.z <= s.z }))
        .filter((o) => o.hit)
        .sort((a, b) => a.z - b.z)
        .slice(0, s.left)
        .map((o) => o.i)
        .sort((a, b) => b - a);
      for (const i of inWay) this.removeSoldier(i);
      s.left -= inWay.length;
    }
    this.spikes = this.spikes.filter((s) => s.left > 0 && s.z < 14);
  }
}
