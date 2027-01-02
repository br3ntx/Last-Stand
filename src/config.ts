// Every number you would tweak to change how the game feels lives here or in levels.ts.
// After a change, run `npm run balance` to see how bots do with it.

export const ROAD = {
  /** The walls between lanes start here. Closer to the player than this, the lanes are open.
   *  Where the lanes themselves are is set per level, in levels.ts. */
  dividerStartZ: -1.8,
  /** Monsters appear here, hidden by the fog. Smaller z is further away. */
  spawnZ: -44,
};

export const SQUAD = {
  startSoldiers: 1,
  maxSoldiers: 60,
  /** The front row of the squad stands on this line. */
  frontZ: 3.4,
  /** How fast the squad slides sideways, in units per second. */
  moveSpeed: 15,
  /** Space between the outermost soldier and the side of the road. */
  margin: 0.55,
  /** The squad never gets wider than this, so it always has to pick a lane. */
  maxWidth: 4.6,
};

export const GUN = {
  /** Damage and fire rate before any upgrades. See upgrades.ts for how they grow. */
  damage: 2,
  /** Shots per second for each soldier. */
  fireRate: 2.5,
  bulletSpeed: 36,
  range: 34,
  /** Soldiers turn slightly toward monsters this far to either side. */
  aimAssist: 1.0,
  /** Damage multiplier when a barricade gives you a better gun. */
  upgradeMultiplier: 1.6,
  /** Coins for each freed soldier who no longer fits in a full squad. */
  fullSquadCoins: 15,
};

export type MonsterType = 'walker' | 'runner' | 'toadstool' | 'puffball' | 'hugger';

export const MONSTERS: Record<
  MonsterType,
  { hp: number; speed: number; radius: number; coins: number; bite: number; scale: number }
> = {
  /** bite: how many soldiers it can take before it is spent. */
  walker: { hp: 5, speed: 2.6, radius: 0.55, coins: 4, bite: 1, scale: 1 },
  runner: { hp: 3, speed: 5.4, radius: 0.5, coins: 5, bite: 1, scale: 1 },
  toadstool: { hp: 130, speed: 1.55, radius: 1.35, coins: 60, bite: 6, scale: 0.95 },
  /** Blows up when it dies. Slower than the walkers, so a crowd gathers around it. */
  puffball: { hp: 10, speed: 2.1, radius: 0.8, coins: 10, bite: 2, scale: 1 },
  /** Jumps over to the tanks and pumps them up. */
  hugger: { hp: 16, speed: 3.6, radius: 0.8, coins: 15, bite: 1, scale: 1 },
};

/** A shield shows a number. Every bullet takes 1 off, however strong your guns are. */
export const SHIELDS = {
  /** What a bursting tank or a Puffball takes off at once: this many, or this share if that is more. */
  blast: 5,
  blastShare: 0.5,
  /** Toadstools carry a bigger one. */
  toadstool: 3,
};

export const PUFFBALL = {
  /** How far the blast reaches. */
  radius: 3.1,
  /** Kills walkers and runners. Grows with the level, like their HP. */
  damage: 30,
};

export const HUGGER = {
  /** Jumps to the nearest tank once it gets this close. */
  jumpZ: -15,
  jumpTime: 0.55,
  /** Seconds between pumps, and how much HP each adds, as a share of what the tank started with. */
  pumpEvery: 0.5,
  pump: 0.03,
  /** A tank never gets past this many times its starting HP. */
  most: 1.5,
  /** This many fit on one tank. */
  room: 3,
};

/** The zombies and the tanks trade places. Which levels do it is in levels.ts. */
export const SWAP = {
  /** Arrows flash for this long first. */
  warn: 3,
  /** Then the wall is down while everyone crosses. */
  cross: 1.1,
  /** The wall comes back up. */
  rise: 0.4,
  /** How long one zombie is in the air. They do not all jump at once. */
  hop: 0.7,
  /** No swap this close to a boss, in seconds. You only ever have one of them to worry about. */
  bossGap: 5.5,
  /** Endless mode: the first one, and the time between them. About every 3 waves. */
  endlessFirst: 29,
  endlessEvery: 37.5,
};

export const TANKS = {
  /** The first barricade waits here until you break it. */
  holdZ: -6.5,
  /** Distance between barricades in the queue. */
  spacing: 13.5,
  /** How fast the next one rolls forward. */
  rollSpeed: 11,
  /** A bursting barricade shoves monsters in the other lane backward. */
  burst: { enabled: true, radius: 6, push: 3, damage: 4 },
};

/** What bosses put on the road for you to break. HP, healing and so on are shares of the boss's full HP. */
export const TRICKS = {
  /** While something is up, he only takes this share of the damage. Breaking a thing costs him as much HP as it had. */
  guard: 0.1,
  /** King Cap: they heal him until you break them. */
  mushroom: {
    hp: 0.05,
    radius: 0.85,
    /** Per second, each. */
    heal: 0.012,
    grow: 0.45,
    z: 0.1,
    /** He calls the first ones at this much HP, or once he is this close, and a big King Cap calls again later. */
    calls: [0.75, 0.4],
    near: -12,
  },
  /** Captain Jelly: each one floats off with a soldier inside. */
  bubble: {
    hp: 0.02,
    radius: 0.9,
    fly: 0.7,
    z: 0.2,
    /** How much of the squad he catches at once. */
    share: 0.12,
    most: 3,
    /** Seconds before it drifts away with the soldier. */
    life: 10,
    /** Seconds of peace after the last bubble. */
    every: 12,
    /** He starts once he is this close, or down to this much HP. */
    near: -20,
    hurt: 0.7,
  },
  /** DJ Spore: while they play, zombies hurry and runners keep coming. */
  speaker: {
    hp: 0.035,
    radius: 0.85,
    grow: 0.35,
    z: 0.1,
    calls: [0.75, 0.4],
    near: -12,
    tempo: 1.25,
    /** Seconds between two runners. */
    runner: 2,
  },
  /** Mecha Cap: each one makes him rest less between swings. */
  battery: {
    hp: 0.035,
    radius: 0.85,
    grow: 0.35,
    z: 0.1,
    calls: [0.75, 0.4],
    near: -12,
    speed: 0.3,
  },
  /** Frost Queen: blocks that circle her and stop bullets. Like a shield, every bullet takes 1 off. They do not guard her otherwise. */
  ice: {
    radius: 0.85,
    count: 4,
    /** Hits for each block, as seconds of fire from the whole squad, and the fewest it can have. */
    seconds: 0.8,
    least: 10,
    /** The circle: how wide, how deep, and how fast it turns. */
    wide: 2.7,
    deep: 1.5,
    turn: 1.3,
    times: 3,
    every: 8,
    near: -22,
    hurt: 0.85,
  },
};

/** Prickles shoots spikes along lines you can see coming. Every third attack is a normal swing. */
export const SPIKES = {
  /** Space between two lines. */
  gap: 2.5,
  /** Half the width of a line. */
  half: 0.55,
  speed: 34,
  /** How many soldiers one spike takes at most. */
  most: 2,
};

/** Sand Maw digs in from time to time. Nothing can hit him down there, and he heals. */
export const DIG = {
  time: 2.5,
  /** How much of his HP comes back each time. Less and less. */
  heals: [0.1, 0.07, 0.04, 0.02],
  /** The first time he is down to this much HP. */
  hurt: 0.75,
  /** Seconds above ground before the next one. */
  every: 9,
  /** He tunnels this fast while he is still on his way. */
  speed: 5,
};

/** His first attack and every third one after it, Big Frost shakes the whole road. There is nowhere to dodge to. */
export const QUAKE = {
  /** How much of the squad it takes, and the most it ever takes. Never the last soldier. */
  share: 0.1,
  most: 5,
};

export const BOSS = {
  walkSpeed: 3.2,
  /** He stops this far in front of the squad and starts swinging. */
  stopZ: -1.4,
  /** How fast he follows you sideways. Slower than the squad, so you can dodge. */
  followSpeed: 1.7,
  /** The red circle shows for this long before the hit lands. */
  windUp: 1.05,
  /** Rest between swings. */
  rest: 1.5,
  hitRadius: 2.3,
  soldiersPerHit: 4,
  coins: 500,
};
