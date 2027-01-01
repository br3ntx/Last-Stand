// The rules of the game. Nothing in here draws anything, so bots can play it without a screen.
import { BOSS, GUN, MONSTERS, ROAD, SQUAD, TANKS, type MonsterType } from './config.ts';
import { LAYOUTS, type Barricade, type BossSpawn, type Lane, type Level, type Reward, type Wave } from './levels.ts';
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

export interface Boss {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  data: BossSpawn;
  state: 'walk' | 'rest' | 'windUp';
  timer: number;
  /** Where the hit will land. Locked in when the wind-up starts. */
  targetX: number;
  flash: number;
}

interface Stream {
  wave: Wave;
  start: number;
  sent: number;
}

export type GameEvent =
  | { kind: 'shot'; x: number; z: number }
  | { kind: 'kill'; type: MonsterType; x: number; z: number; coins: number; tint: number }
  | { kind: 'lost'; x: number; z: number }
  /** left: how much of the tank's HP is still there, 0 to 1. */
  | { kind: 'tankHit'; x: number; left: number }
  | { kind: 'monsterHit'; x: number }
  | { kind: 'bossArrives'; final: boolean }
  | { kind: 'windUp' }
  | { kind: 'wave'; wave: number }
  | { kind: 'bossHit'; x: number; z: number; lost: number }
  | { kind: 'break'; x: number; z: number; reward: Reward; look: Barricade['look'] }
  | { kind: 'bossDown'; x: number; z: number; final: boolean }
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
  readonly lanes: Lane[];
  /** Half the width of this level's road. */
  readonly halfWidth: number;
  /** Which wave endless mode is on. */
  wave = 0;
  time = 0;
  coins = 0;
  kills = 0;
  gunLevel = 0;
  over: null | 'won' | 'lost' = null;

  /** Middle of the squad, and where the player wants it to be. */
  squadX = 0;
  targetX = 0;

  soldiers: Soldier[] = [];
  monsters: Monster[] = [];
  bullets: Bullet[] = [];
  /** One queue of barricades for each tank lane. The first in each is the one you can hit. */
  queues: Tank[][] = [];
  boss: Boss | null = null;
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

  constructor(level: Level, seed = 1, gear: Gear = STARTING_GEAR) {
    this.level = level;
    this.lanes = LAYOUTS[level.layout];
    this.halfWidth = this.lanes[this.lanes.length - 1].right;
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
    this.moveSquad(dt);
    this.shoot(dt);
    this.moveBullets(dt);
    this.moveTanks(dt);
    this.moveMonsters(dt);
    this.moveBoss(dt);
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

  private addMonster(type: MonsterType, hpScale: number, z = ROAD.spawnZ): void {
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
      const { from, to, count, type, hp } = s.wave;
      const part = Math.min(1, Math.max(0, (this.time - s.start - from) / (to - from)));
      for (const due = Math.floor(part * count); s.sent < due; s.sent++) this.addMonster(type, hp ?? 1);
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
      };
      this.events.push({ kind: 'bossArrives', final: !!next.final });
    }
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
      if (this.boss) consider(this.boss.x, this.boss.z, 1.6 * this.boss.data.scale);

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
      const boss = this.boss;
      if (boss && boss.z > hitZ) {
        const r = 1.6 * boss.data.scale;
        if (boss.z - r < fromZ && boss.z + r > b.z && Math.abs(boss.x - b.x) < r) {
          this.hurtBoss(this.damage);
          return false;
        }
      }
      if (hit) {
        this.hurtMonster(hit, this.damage);
        return false;
      }
      for (const t of fronts) {
        if (Math.abs(b.x - t.x) < RACK_HALF && b.z < t.z + 0.6 && fromZ > t.z - 1) {
          t.hp -= this.damage;
          this.events.push({ kind: 'tankHit', x: t.x, left: Math.max(0, t.hp / t.data.hp) });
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
    this.events.push({ kind: 'kill', type: m.type, x: m.x, z: m.z, coins, tint: m.tint });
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
    if (final) this.end(true);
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
    const { enabled, radius, push, damage } = TANKS.burst;
    if (!enabled) return;
    for (const m of this.monsters) {
      if (Math.abs(m.z - t.z) > radius || m.type === 'toadstool') continue;
      m.z = Math.max(ROAD.spawnZ, m.z - push);
      this.hurtMonster(m, damage);
    }
  }

  private moveMonsters(dt: number): void {
    for (const m of this.monsters) {
      if (m.hp <= 0) continue;
      const base = MONSTERS[m.type];
      m.flash = Math.max(0, m.flash - dt);
      m.biteWait = Math.max(0, m.biteWait - dt);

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
      m.x += (dx / d) * base.speed * dt;
      m.z += (dz / d) * base.speed * dt;
      if (!open) {
        const [left, right] = this.laneLimits(m.lane, base.radius);
        m.x = Math.min(right, Math.max(left, m.x));
      }
    }
    // Keep them from standing inside each other.
    const list = this.monsters;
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
    this.monsters = list.filter((m) => m.hp > 0 && m.z < 16);
  }

  private bite(m: Monster): void {
    let best = -1;
    let bestD = Infinity;
    this.soldiers.forEach((s, i) => {
      const d = Math.hypot(s.x - m.x, s.z - m.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best < 0) return;
    this.removeSoldier(best);
    m.biteWait = 0.45;
    if (--m.bite <= 0) {
      m.hp = 0;
      this.events.push({ kind: 'kill', type: m.type, x: m.x, z: m.z, coins: 0, tint: m.tint });
    }
  }

  private removeSoldier(index: number): void {
    const s = this.soldiers[index];
    this.events.push({ kind: 'lost', x: s.x, z: s.z });
    // The last soldier takes the empty place, so the whole squad does not reshuffle.
    const last = this.soldiers.pop()!;
    if (index < this.soldiers.length) this.soldiers[index] = last;
  }

  private moveBoss(dt: number): void {
    const boss = this.boss;
    if (!boss) return;
    boss.flash = Math.max(0, boss.flash - dt);
    boss.timer -= dt;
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
        this.events.push({ kind: 'windUp' });
        boss.targetX = boss.x;
      }
      return;
    }
    if (boss.timer > 0) return;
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
    boss.state = 'rest';
    boss.timer = BOSS.rest / (boss.data.fury ?? 1);
  }
}
