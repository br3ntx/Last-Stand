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

export type MonsterType = 'walker' | 'runner' | 'toadstool';

export const MONSTERS: Record<
  MonsterType,
  { hp: number; speed: number; radius: number; coins: number; bite: number; scale: number }
> = {
  /** bite: how many soldiers it can take before it is spent. */
  walker: { hp: 5, speed: 2.6, radius: 0.55, coins: 4, bite: 1, scale: 1 },
  runner: { hp: 3, speed: 5.4, radius: 0.5, coins: 5, bite: 1, scale: 1 },
  toadstool: { hp: 130, speed: 1.55, radius: 1.35, coins: 60, bite: 6, scale: 0.95 },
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
