// Bots play the game many times, so you can see how hard it is after changing a number.
//   npm run balance            level 1, with different kinds of players
//   npm run balance campaign   one casual player going through all 20 levels, buying upgrades
//   npm run balance endless    how far endless mode goes with different upgrades
import { LEVEL_COUNT, makeEndless, makeLevel, type Level } from '../src/levels.ts';
import { Sim } from '../src/sim.ts';
import { costOf, STARTING_GEAR, type Gear } from '../src/upgrades.ts';

const DT = 1 / 60;
interface Bot { name: string; delay: number; line: number; dodge: number; only?: 'horde' | 'tanks' }

const middle = (l: { left: number; right: number }) => (l.left + l.right) / 2;

/** Where this player wants to stand right now. */
function think(bot: Bot, sim: Sim, random: () => number): number {
  const lane = (kind: string) => middle(sim.lanes.find((l) => l.kind === kind)!);
  if (bot.only) return lane(bot.only);
  const boss = sim.boss;
  // Nobody to shoot at while he is under the road.
  if (boss && boss.state !== 'walk' && boss.state !== 'under') {
    if (boss.state === 'windUp' && boss.move !== 'quake') {
      if (random() > bot.dodge) return sim.targetX;
      // Spikes leave gaps, but the far side is just as safe.
      return boss.targetX > 0 ? -sim.halfWidth : sim.halfWidth;
    }
    if (!sim.guarded) return boss.x;
  }
  // Break what he put on the road first, closest one first.
  const thing = sim.props.filter((p) => p.kind !== 'ice').sort((a, b) => Math.abs(a.x - sim.squadX) - Math.abs(b.x - sim.squadX))[0];
  let near = -Infinity;
  let x = lane('horde');
  for (const m of sim.monsters) {
    // Not a threat. Shooting the tank hits it first.
    if (m.hug) continue;
    const reach = m.z + (m.type === 'runner' ? 5 : 0);
    if (reach > near) {
      near = reach;
      x = m.x;
    }
  }
  if (thing && near <= bot.line) return thing.x;
  const fronts = sim.queues.flatMap((q) => q.slice(0, 1));
  if (near <= bot.line && boss && boss.state !== 'under' && boss.z > -22) return boss.x;
  if (near > bot.line || fronts.length === 0) return x;
  // With two tank lanes, take the one with fewer HP left.
  return fronts.sort((a, b) => a.hp - b.hp)[0].x;
}

function play(level: Level, bot: Bot, seed: number, gear: Gear = STARTING_GEAR, limit = 260) {
  const sim = new Sim(level, seed, gear);
  let s = seed * 7919;
  const random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let most = 0;
  let wait = 0;
  while (!sim.over && sim.time < limit) {
    wait -= DT;
    if (wait <= 0) {
      sim.targetX = think(bot, sim, random);
      wait = bot.delay;
    }
    sim.step(DT);
    sim.events.length = 0;
    most = Math.max(most, sim.soldiers.length);
  }
  return { sim, most, won: sim.over === 'won' };
}

const CASUAL: Bot = { name: 'Casual player', line: -8, dodge: 0.12, delay: 0.5 };
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / (list.length || 1);

/** Buys whichever upgrade is cheaper until the coins run out. */
function shop(gear: Gear, coins: number): number {
  for (;;) {
    const d = costOf('damage', gear.damage) ?? Infinity;
    const f = costOf('fireRate', gear.fireRate) ?? Infinity;
    const price = Math.min(d, f);
    if (price > coins) return coins;
    coins -= price;
    if (d <= f) gear.damage++;
    else gear.fireRate++;
  }
}

const mode = process.argv[2] ?? 'level';
if (mode === 'level') {
  const bots: Bot[] = [
    { name: 'Only shoots monsters', only: 'horde', line: 0, dodge: 0, delay: 0 },
    { name: 'Only breaks tanks', only: 'tanks', line: 0, dodge: 0, delay: 0 },
    { name: 'Too careful', line: -13, dodge: 1, delay: 0.35 },
    { name: 'Beginner (slow, no dodging)', line: -8, dodge: 0, delay: 0.6 },
    { name: 'Decent player', line: -8, dodge: 1, delay: 0.35 },
    { name: 'Good player', line: -5, dodge: 1, delay: 0.15 },
  ];
  const level = makeLevel(Number(process.argv[3] ?? 1));
  const runs = 40;
  console.log(`${level.name}, ${runs} runs each, no upgrades\n`);
  for (const bot of bots) {
    const r = Array.from({ length: runs }, (_, i) => play(level, bot, i + 1));
    const n = (x: number) => x.toFixed(0).padStart(4);
    console.log(
      `${bot.name.padEnd(30)} wins${n(mean(r.map((x) => (x.won ? 100 : 0))))}%   progress${n(mean(r.map((x) => x.sim.progress * 100)))}%   ` +
        `time${n(mean(r.map((x) => x.sim.time)))}s   biggest squad${n(mean(r.map((x) => x.most)))}   coins${n(mean(r.map((x) => x.sim.coins)))}`,
    );
  }
} else if (mode === 'campaign') {
  const players = Number(process.argv[3] ?? 6);
  const tries: number[][] = Array.from({ length: LEVEL_COUNT }, () => []);
  const gears: Gear[][] = Array.from({ length: LEVEL_COUNT }, () => []);
  for (let p = 1; p <= players; p++) {
    const gear = { ...STARTING_GEAR };
    let coins = 0;
    for (let id = 1; id <= LEVEL_COUNT; id++) {
      const level = makeLevel(id);
      let n = 0;
      for (let won = false; !won && n < 25; ) {
        coins = shop(gear, coins);
        n++;
        if (n === 1) gears[id - 1].push({ ...gear });
        const run = play(level, CASUAL, p * 1000 + id * 50 + n, gear);
        coins += run.sim.coins;
        won = run.won;
      }
      tries[id - 1].push(n);
    }
  }
  console.log(`${CASUAL.name}, ${players} full playthroughs\n`);
  tries.forEach((t, i) => {
    const level = makeLevel(i + 1);
    const g = gears[i];
    console.log(
      `Level ${String(i + 1).padStart(2)}  ${level.layout.padEnd(18)} tries ${mean(t).toFixed(1).padStart(4)}  ${'#'.repeat(Math.round(mean(t)))}`.padEnd(62) +
        `arrives with damage ${mean(g.map((x) => x.damage)).toFixed(0)}, fire rate ${mean(g.map((x) => x.fireRate)).toFixed(0)}`,
    );
  });
  console.log(`\nRuns to finish the game: ${mean(Array.from({ length: players }, (_, p) => tries.reduce((a, t) => a + t[p], 0))).toFixed(0)}`);
} else {
  for (const n of [1, 5, 10, 15, 20]) {
    const gear = { damage: n, fireRate: n };
    const r = Array.from({ length: 8 }, (_, i) => play(makeEndless(), CASUAL, i + 1, gear, 1500));
    console.log(`Upgrades at ${String(n).padStart(2)}:  reaches wave ${mean(r.map((x) => x.sim.wave)).toFixed(1).padStart(4)}   time ${mean(r.map((x) => x.sim.time)).toFixed(0).padStart(4)}s   coins ${mean(r.map((x) => x.sim.coins)).toFixed(0)}`);
  }
}
