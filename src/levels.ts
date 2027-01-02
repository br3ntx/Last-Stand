import { SHIELDS, type MonsterType } from './config.ts';

export type World = 'bridge' | 'desert' | 'snow' | 'neon';

/** Bosses in the order you meet them. Each world has two. */
export type BossId = 'king' | 'jelly' | 'cactus' | 'worm' | 'yeti' | 'queen' | 'dj' | 'mecha';
export const BOSS_NAMES: Record<BossId, string> = {
  king: 'King Cap',
  jelly: 'Captain Jelly',
  cactus: 'Prickles',
  worm: 'Sand Maw',
  yeti: 'Big Frost',
  queen: 'Frost Queen',
  dj: 'DJ Spore',
  mecha: 'Mecha Cap',
};
const BOSS_ORDER = Object.keys(BOSS_NAMES) as BossId[];

/** One strip of road. Lanes are listed from left to right. */
export interface Lane {
  kind: 'horde' | 'tanks';
  left: number;
  right: number;
}
export type LayoutName = 'horde-tanks' | 'tanks-horde' | 'horde-tanks-horde' | 'tanks-horde-tanks';

export const LAYOUTS: Record<LayoutName, Lane[]> = {
  'horde-tanks': [
    { kind: 'horde', left: -5.2, right: 0.72 },
    { kind: 'tanks', left: 0.72, right: 5.2 },
  ],
  'tanks-horde': [
    { kind: 'tanks', left: -5.2, right: -0.72 },
    { kind: 'horde', left: -0.72, right: 5.2 },
  ],
  'horde-tanks-horde': [
    { kind: 'horde', left: -6.9, right: -2.25 },
    { kind: 'tanks', left: -2.25, right: 2.25 },
    { kind: 'horde', left: 2.25, right: 6.9 },
  ],
  'tanks-horde-tanks': [
    { kind: 'tanks', left: -7.05, right: -2.6 },
    { kind: 'horde', left: -2.6, right: 2.6 },
    { kind: 'tanks', left: 2.6, right: 7.05 },
  ],
};

/** The lanes after number a and b trade places. Two-lane roads flip, so the zombies always get the wide side. */
export function swapLanes(lanes: Lane[], a: number, b: number): Lane[] {
  if (lanes.length === 2) return LAYOUTS[lanes[0].kind === 'horde' ? 'tanks-horde' : 'horde-tanks'].map((l) => ({ ...l }));
  return lanes.map((l, i) => (i === a ? { ...l, kind: lanes[b].kind } : i === b ? { ...l, kind: lanes[a].kind } : l));
}

/** A stream of monsters: `count` of them, spread evenly from `from` to `to` seconds. */
export interface Wave {
  from: number;
  to: number;
  type: MonsterType;
  count: number;
  /** Multiplies the monster's HP, so later waves can be tougher. */
  hp?: number;
  /** Some of them carry a shield: how many (0 to 1), and how many hits it takes. */
  shield?: { share: number; hits: number };
}

export type Reward = { kind: 'soldiers'; count: number } | { kind: 'gun' };

export interface Barricade {
  hp: number;
  reward: Reward;
  /** Which tank model to use. */
  look: 'row' | 'rack' | 'bulk';
}

export interface BossSpawn {
  who: BossId;
  at: number;
  hp: number;
  scale: number;
  final?: boolean;
  /** Multiplies the HP of zombies he calls himself. */
  crew?: number;
  /** Only walks and swings. Level 1 has it, so the first fight stays easy to read. */
  simple?: boolean;
  /** 1 is normal. Higher means less time between his swings. */
  fury?: number;
}

export interface Level {
  /** 1 to 20, or 0 for endless mode. */
  id: number;
  name: string;
  world: World;
  layout: LayoutName;
  /** Seconds until the final boss shows up. */
  length: number;
  waves: Wave[];
  /** Shared out between the tank lanes, in order. */
  barricades: Barricade[];
  bosses: BossSpawn[];
  /** When the lanes trade places, in seconds. Waits if there is a boss on the road. */
  swaps: number[];
  /** Multiplies every coin you earn. */
  coinRate: number;
  /** Endless mode asks for one more wave each time the last one runs out. */
  endless?: {
    wave: (n: number) => { length: number; waves: Wave[]; boss?: BossSpawn };
    /** The nth barricade. There is always another one coming. */
    barricade: (n: number) => Barricade;
    /** After every boss, the zombies change clothes and the music moves on. */
    outfits: World[];
  };
}

const soldiers = (count: number): Reward => ({ kind: 'soldiers', count });
const gun: Reward = { kind: 'gun' };

export const WORLDS: { id: World; name: string }[] = [
  { id: 'bridge', name: 'Big Bridge' },
  { id: 'desert', name: 'Dust Road' },
  { id: 'snow', name: 'Snow Pass' },
  { id: 'neon', name: 'Neon City' },
];
export const LEVELS_PER_WORLD = 5;
export const LEVEL_COUNT = WORLDS.length * LEVELS_PER_WORLD;

/** Level 1, tuned by hand. Every other level is a twist on this one. */
const LEVEL_1: Level = {
  id: 1,
  name: 'Level 1',
  world: 'bridge',
  layout: 'horde-tanks',
  length: 72,
  coinRate: 1,
  waves: [
    { from: 0, to: 9, type: 'walker', count: 7 },
    { from: 9, to: 20, type: 'walker', count: 18 },
    { from: 16, to: 22, type: 'runner', count: 5, hp: 1.2 },
    { from: 20, to: 34, type: 'walker', count: 38, hp: 1.6 },
    { from: 28, to: 34, type: 'runner', count: 10, hp: 1.6 },
    { from: 36, to: 50, type: 'walker', count: 48, hp: 2.6 },
    { from: 42, to: 52, type: 'runner', count: 16, hp: 2.2 },
    { from: 44, to: 45, type: 'toadstool', count: 1, hp: 1.5 },
    { from: 50, to: 66, type: 'walker', count: 66, hp: 3.8 },
    { from: 54, to: 66, type: 'runner', count: 22, hp: 2.8 },
    { from: 56, to: 64, type: 'toadstool', count: 2, hp: 2.4 },
  ],
  barricades: [
    { hp: 25, reward: soldiers(2), look: 'row' },
    { hp: 60, reward: soldiers(3), look: 'row' },
    { hp: 150, reward: soldiers(5), look: 'row' },
    { hp: 320, reward: soldiers(6), look: 'rack' },
    { hp: 520, reward: gun, look: 'bulk' },
    { hp: 850, reward: soldiers(8), look: 'rack' },
    { hp: 1400, reward: soldiers(10), look: 'bulk' },
    { hp: 2100, reward: soldiers(12), look: 'bulk' },
    // Only strong squads get this far.
    { hp: 3400, reward: soldiers(6), look: 'rack' },
    { hp: 5200, reward: soldiers(7), look: 'bulk' },
  ],
  bosses: [
    { who: 'king', at: 33, hp: 700, scale: 0.72, simple: true },
    { who: 'king', at: 72, hp: 3800, scale: 1.2, final: true, simple: true },
  ],
  swaps: [],
};

/** What makes a level different from the others. */
type Twist = 'normal' | 'runners' | 'swarm' | 'toadstools' | 'bosses';
const PLAN: [LayoutName, Twist][] = [
  // Big Bridge
  ['horde-tanks', 'normal'],
  ['horde-tanks', 'runners'],
  ['tanks-horde', 'normal'],
  ['horde-tanks', 'swarm'],
  ['tanks-horde', 'bosses'],
  // Dust Road
  ['tanks-horde-tanks', 'normal'],
  ['horde-tanks', 'toadstools'],
  ['horde-tanks-horde', 'normal'],
  ['tanks-horde', 'runners'],
  ['tanks-horde-tanks', 'bosses'],
  // Snow Pass
  ['horde-tanks', 'swarm'],
  ['horde-tanks-horde', 'runners'],
  ['tanks-horde', 'toadstools'],
  ['tanks-horde-tanks', 'swarm'],
  ['horde-tanks-horde', 'bosses'],
  // Neon City
  ['tanks-horde', 'swarm'],
  ['tanks-horde-tanks', 'runners'],
  ['horde-tanks-horde', 'toadstools'],
  ['horde-tanks', 'runners'],
  ['tanks-horde-tanks', 'bosses'],
];

/** The first level each new trick shows up in. */
export const SPECIALS = { puffballs: 3, huggers: 4, shields: 6 };

export const TUNING = {
  /** How much tougher everything gets with each level. */
  hpGrowth: 1.25,
  /** An extra bump over the first few levels, while upgrades are still cheap. */
  earlyBump: 0.1,
  earlyBumpMax: 1.4,
  /** How much more each level pays. */
  coinGrowth: 1.19,
  /** The same idea for each wave of endless mode. */
  endlessGrowth: 1.28,
  endlessTankGrowth: 1.42,
};

function twistWave(w: Wave, twist: Twist): Wave[] {
  const change = (count: number, hp = 1): Wave => ({ ...w, count: Math.max(1, Math.round(w.count * count)), hp: (w.hp ?? 1) * hp });
  if (twist === 'runners') return [w.type === 'runner' ? change(2.2) : change(0.75)];
  if (twist === 'swarm') return [w.type === 'walker' ? change(1.45, 0.72) : change(0.9)];
  if (twist === 'toadstools') return [w.type === 'toadstool' ? change(3, 0.8) : change(0.72)];
  if (twist === 'bosses') return [change(0.82)];
  return [w];
}

/** Levels where the lanes swap, and when. The early ones come before the first boss does. */
const SWAPS: Record<number, number[]> = {
  7: [20],
  9: [44],
  10: [20],
  12: [44],
  13: [18, 58],
  15: [20],
  16: [18, 46],
  18: [20, 58],
  19: [18, 46],
  20: [20],
};

/** Level 6 is the first with shields, so there are none on the Big Bridge. They grow over the level, and with each level. */
function shieldFor(id: number, { type, from }: Wave): Wave['shield'] {
  if (id < SPECIALS.shields || from < 16) return undefined;
  const late = Math.min(1, (from - 16) / 40);
  const share = (0.3 + 0.025 * (id - SPECIALS.shields)) * (0.6 + late * 0.8);
  const hits = Math.max(2, Math.round((3 + 0.5 * (id - SPECIALS.shields)) * (0.5 + late)));
  return { share, hits: type === 'toadstool' ? hits * SHIELDS.toadstool : hits };
}

/** Puffballs and Tank huggers, a few more each time. */
function specials(id: number): Wave[] {
  const waves: Wave[] = [];
  if (id >= SPECIALS.puffballs) waves.push({ from: 21, to: 33, type: 'puffball', count: 2, hp: 1.6 }, { from: 40, to: 65, type: 'puffball', count: 3 + Math.floor(id / 5), hp: 3.2 });
  if (id >= SPECIALS.huggers) waves.push({ from: 24, to: 60, type: 'hugger', count: 2 + Math.floor(id / 5), hp: 2.4 });
  return waves;
}

export function makeLevel(id: number): Level {
  if (id <= 1) return LEVEL_1;
  const [layout, twist] = PLAN[id - 1];
  const power = TUNING.hpGrowth ** (id - 1) * Math.min(TUNING.earlyBumpMax, 1 + TUNING.earlyBump * (id - 1));
  const last = id % LEVELS_PER_WORLD === 0;
  // Two hordes at once are harder to hold, and two tank lanes are easier to pick from.
  const crowd = layout === 'horde-tanks-horde' ? 0.86 : layout === 'tanks-horde-tanks' ? 1.08 : 1;
  const waves = LEVEL_1.waves
    .flatMap((w) => twistWave(w, twist))
    .map((w) => ({ ...w, count: Math.max(1, Math.round(w.count * crowd)), hp: (w.hp ?? 1) * power }));
  if (twist === 'toadstools') waves.push({ from: 25, to: 26, type: 'toadstool', count: 1, hp: 0.7 * power });
  for (const w of waves) w.shield = shieldFor(id, w);
  waves.push(...specials(id).map((w) => ({ ...w, hp: (w.hp ?? 1) * power })));

  const world = Math.floor((id - 1) / LEVELS_PER_WORLD);
  // The world's second boss takes over as the finale for its last two levels.
  const first = BOSS_ORDER[world * 2];
  const second = BOSS_ORDER[world * 2 + 1];
  const late = (id - 1) % LEVELS_PER_WORLD >= LEVELS_PER_WORLD - 2;
  const bosses = LEVEL_1.bosses.map((b): BossSpawn => ({ ...b, simple: false, who: b.final && late ? second : first, hp: b.hp * power, crew: (b.final ? 2.8 : 1.6) * power, fury: 1 + Math.min(0.35, id * 0.018) }));
  const final = bosses[bosses.length - 1];
  if (last) {
    final.scale = 1.42;
    final.hp *= 1.2;
  }
  if (twist === 'bosses') bosses.splice(1, 0, { who: first, crew: 2.4 * power, at: 54, hp: 1300 * power, scale: 0.85, fury: 1 });

  return {
    id,
    name: `Level ${id}`,
    world: WORLDS[world].id,
    layout,
    length: LEVEL_1.length,
    waves,
    barricades: LEVEL_1.barricades.map((b) => ({ ...b, hp: Math.round((b.hp * power) / 5) * 5 })),
    bosses,
    swaps: SWAPS[id] ?? [],
    coinRate: TUNING.coinGrowth ** (id - 1),
  };
}

export function makeEndless(): Level {
  const start = LEVEL_1.barricades.slice(0, 4);
  return {
    id: 0,
    name: 'Endless',
    world: 'neon',
    layout: 'horde-tanks',
    length: Infinity,
    waves: [],
    barricades: start,
    bosses: [],
    swaps: [],
    coinRate: 1,
    endless: {
      outfits: ['neon', 'desert', 'snow', 'bridge'],
      wave: (n) => {
        const hp = TUNING.endlessGrowth ** (n - 1);
        const waves: Wave[] = [{ from: 0, to: 11, type: 'walker', count: Math.min(46, 6 + n * 5), hp }];
        if (n >= 2) waves.push({ from: 4, to: 11, type: 'runner', count: Math.min(20, n * 2), hp });
        if (n >= 4 && n % 3 === 1) waves.push({ from: 5, to: 9, type: 'toadstool', count: Math.min(4, 1 + Math.floor(n / 7)), hp: hp * 0.8 });
        // From wave 6 a quarter of them have shields, and by wave 20 everyone does.
        if (n >= 6) {
          const hits = 3 + Math.floor((n - 6) / 2);
          for (const w of waves) w.shield = { share: Math.min(1, 0.25 + ((n - 6) / 14) * 0.75), hits: w.type === 'toadstool' ? hits * SHIELDS.toadstool : hits };
        }
        if (n >= 3) waves.push({ from: 2, to: 11, type: 'puffball', count: Math.min(4, 1 + Math.floor(n / 6)), hp });
        if (n >= 4) waves.push({ from: 3, to: 10, type: 'hugger', count: Math.min(3, 1 + Math.floor(n / 12)), hp });
        const who = BOSS_ORDER[(n / 5 - 1) % BOSS_ORDER.length] ?? 'king';
        const boss = { who, crew: hp, at: 0, hp: 620 * hp, scale: Math.min(1.35, 0.7 + n * 0.04), fury: 1 + Math.min(0.5, n * 0.02) };
        return { length: 12.5, waves, boss: n % 5 === 0 ? boss : undefined };
      },
      barricade: (n) => {
        const extra = n - start.length;
        const hp = Math.round((520 * TUNING.endlessTankGrowth ** (extra - 1)) / 5) * 5;
        if (extra % 5 === 1) return { hp, reward: gun, look: 'bulk' };
        return { hp, reward: soldiers(Math.min(12, 6 + extra)), look: extra % 2 ? 'bulk' : 'rack' };
      },
    },
  };
}
