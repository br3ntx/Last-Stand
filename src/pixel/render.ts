// Draws the game as pixel art, looking straight down the road. The rules in sim.ts do not know or care.
import { BOSS, DIG, PUFFBALL, SPIKES, SWAP, TRICKS, type MonsterType } from '../config.ts';
import { shortNumber, type FloatStyle } from '../format.ts';
import type { View } from '../game.ts';
import { LAYOUTS, type BossId, type Lane, type Level, type World } from '../levels.ts';
import type { Boss, GameEvent, Monster, Prop, Sim, Swap, Tank } from '../sim.ts';
import { dice, Scenery, TAU } from './scenery.ts';
import { dressFor, hasSprite, loadSprites, sprite, spriteSize, write, type Ctx } from './sprites.ts';
import { blast, LOOKS, SHARDS } from './worlds.ts';

const INK = '#1b1036';
/** Half the width of the road in pixels, and the whole bridge with its cables. */
const ROAD_HALF = 79;
const DECK_WIDTH = 195;
/** Height of the bar at the top. */
const BAR = 27;
const FRONT_Z = 3.4;
const SPAWN_Z = -44;

const RED = ['#ffffff', '#ffd0d8', '#ff5c7a', '#a01a50'];
const AIR = ['#ffffff', '#e8ffb0', '#9dff3a', '#5a8fb0'];
const PUFF = ['#ffffff', '#fff6a8', '#ffb52e', '#ff6a1c'];
const HUGGER = ['#ffffff', '#c8fff0', '#4fd08a', '#12805e'];
const HEAL = ['#ffffff', '#d8ffb0', '#7ae83a', '#2f8a2a'];
const BEAT = ['#ffffff', '#ff9ad0', '#ff5fb8', '#3df0e0'];
const POWER = ['#ffffff', '#fff6a8', '#ffe04a', '#ff8a2a'];
const BUBBLE = ['#ffffff', '#c8f4ff', '#7fd8ff', '#ff9ad0'];
/** What a boss shouts when he does his trick. */
/** The light of each thing, white to dark. */
const GLOWS: Record<Prop['kind'], string[]> = { mushroom: HEAL, bubble: BUBBLE, ice: BUBBLE, speaker: BEAT, battery: POWER };
const CALLS: Record<Prop['kind'], string> = { mushroom: 'HEAL ME!', bubble: 'BUBBLES!', ice: 'ICE GUARD!', speaker: 'DROP THE BEAT!', battery: 'POWER UP!' };
const SUIT = ['#ffffff', '#ffd0a0', '#ff7a1c', '#a03a10'];
/** Bullets change color with each new gun: tip, middle, tail. */
const SHOTS = [['#ffffff', '#ffd23d', '#ff8a1c'], ['#ffffff', '#c8ff5a', '#4fc81c'], ['#ffffff', '#7ff0ff', '#2a9af0'], ['#ffffff', '#ffb0f0', '#f03dc0']];

interface Bit {
  kind: 'chunk' | 'coin' | 'tank' | 'spark' | 'shard' | 'plus';
  x: number;
  y: number;
  /** How high above the road. */
  up: number;
  vx: number;
  vy: number;
  vup: number;
  pull: number;
  size: number;
  age: number;
  life: number;
  colors: string[];
}
interface Words {
  text: string;
  x: number;
  y: number;
  age: number;
  life: number;
  color: string;
  font: 'big' | 'small';
}
interface Mark {
  x: number;
  y: number;
  age: number;
  life: number;
  seed: number;
  kind: 'goo' | 'crack';
  color: string;
}
interface Ring {
  x: number;
  y: number;
  age: number;
  color: string;
  speed: number;
}

export class PixelView implements View {
  onFloat: (text: string, style: FloatStyle, x: number, y: number) => void = () => {};

  private canvas: HTMLCanvasElement;
  private ctx: Ctx;
  private scenery: Scenery;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Size of the picture in its own pixels, and how big one of them is on the screen. */
  private w = 195;
  private h = 422;
  private scale = 2;
  private middle = 97;

  // How the road maps to the screen.
  private world: World = 'bridge';
  private lanes: Lane[] = LAYOUTS['horde-tanks'];
  private wide = ROAD_HALF / 5.2;
  private frontY = 310;
  private near = 12;
  private bend = 16;

  private time = 0;
  private shake = 0;
  private flash = 0;
  private bits: Bit[] = [];
  private words: Words[] = [];
  private marks: Mark[] = [];
  private rings: Ring[] = [];
  /** Light from exploding Puffballs. */
  private blasts: { x: number; y: number; age: number }[] = [];
  private muzzles: { x: number; y: number; age: number }[] = [];
  private hits = new Map<number, number>();
  private shownHp = new Map<number, number>();
  private order: { y: number; draw: () => void }[] = [];

  private bossShown: { name: string; x: number; y: number } | null = null;
  private swing = 0;
  /** Counts down after he shoots something. */
  private throwing = 0;
  /** And while he climbs out of the road. */
  private rising = 0;
  private swingTo = 0;
  private dying: { name: string; x: number; y: number; age: number; final: boolean } | null = null;
  private homeBoss: BossId = 'king';

  private constructor(canvas: HTMLCanvasElement, scenery: Scenery) {
    this.canvas = canvas;
    this.scenery = scenery;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
  }
  static async create(canvas: HTMLCanvasElement): Promise<PixelView> {
    const [scenery] = await Promise.all([Scenery.load(), loadSprites()]);
    return new PixelView(canvas, scenery);
  }

  // ------------------------------------------------------------ size and position

  resize(): void {
    const sharp = window.devicePixelRatio || 1;
    const [width, height] = [window.innerWidth, window.innerHeight];
    // Every game pixel covers a whole number of screen pixels, or the art gets uneven.
    const tall = width > height * 1.1 ? 264 : 380;
    const whole = Math.max(1, Math.floor(Math.min((width * sharp) / DECK_WIDTH, (height * sharp) / tall)));
    this.scale = whole / sharp;
    this.w = Math.ceil(width / this.scale);
    this.h = Math.ceil(height / this.scale);
    this.middle = Math.floor(this.w / 2);
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.canvas.style.width = `${this.w * this.scale}px`;
    this.canvas.style.height = `${this.h * this.scale}px`;
    document.documentElement.style.setProperty('--px', `${this.scale}px`);
    this.ctx.imageSmoothingEnabled = false;

    const room = Math.max(64, Math.min(112, this.h * 0.27));
    this.frontY = Math.round(this.h - room);
    this.near = Math.min(12.6, (room - 8) / 8.2);
    // Steps get shorter with distance, so the whole road fits. Find how much.
    const span = this.frontY - BAR + 4;
    const far = FRONT_Z - SPAWN_Z;
    if (this.near * far <= span) {
      this.near = span / far;
      this.bend = 1e6;
    } else {
      let [low, high] = [0.5, 2000];
      for (let i = 0; i < 40; i++) {
        const mid = (low + high) / 2;
        if (this.near * mid * Math.log(1 + far / mid) < span) low = mid;
        else high = mid;
      }
      this.bend = low;
    }
  }

  private sx(x: number): number {
    return this.middle + x * this.wide;
  }
  private sy(z: number): number {
    const away = FRONT_Z - z;
    return away <= 0 ? this.frontY - away * this.near : this.frontY - this.near * this.bend * Math.log(1 + away / this.bend);
  }
  roadXAt(clientX: number): number {
    return (clientX / this.scale - this.middle) / this.wide;
  }
  toScreen(x: number, _y: number, z: number): { x: number; y: number } {
    return { x: this.sx(x) * this.scale, y: this.sy(z) * this.scale };
  }

  prepare(level: Level): void {
    this.world = level.world;
    dressFor(level.world);
    this.lanes = LAYOUTS[level.layout];
    this.wide = ROAD_HALF / this.lanes[this.lanes.length - 1].right;
    this.homeBoss = level.bosses.at(-1)?.who ?? 'king';
  }
  private get look() {
    return LOOKS[this.world];
  }
  private get narrow(): boolean {
    return this.lanes.length > 2;
  }
  /** The set of boss sprites that fits how big he is this time. Three-lane roads are drawn smaller. */
  private bossSprite(who: BossId, scale: number): string {
    const size = scale * (this.narrow ? 0.83 : 1);
    const best = size < 0.8 ? 's' : size < 1 ? 'm' : size > 1.3 ? 'x' : 'l';
    return hasSprite(`${who}_${best}`) ? `${who}_${best}` : `${who}_l`;
  }
  /** The colors that fly out of a zombie. */
  private spores(type: MonsterType, tint: number, outfit: World = this.world): string[] {
    if (type === 'toadstool') return RED;
    if (type === 'puffball') return PUFF;
    if (type === 'hugger') return HUGGER;
    return blast((type === 'walker' ? LOOKS[outfit].walkers : LOOKS[outfit].runners)[tint % 3]);
  }
  /** There is no bridge shield. In endless mode the bridge crowd carries the one that fits the road. */
  private shieldOf(outfit: World): Exclude<World, 'bridge'> {
    if (outfit !== 'bridge') return outfit;
    return this.world === 'bridge' ? 'desert' : this.world;
  }

  reset(): void {
    this.bits = [];
    this.words = [];
    this.marks = [];
    this.rings = [];
    this.blasts = [];
    this.muzzles = [];
    this.hits.clear();
    this.shownHp.clear();
    this.bossShown = null;
    this.dying = null;
    this.shake = this.flash = this.swing = this.throwing = this.rising = 0;
  }

  // ------------------------------------------------------------ effects

  private puff(x: number, y: number, up: number, colors: string[], count: number, speed: number, size: number, life = 0.45): void {
    if (this.bits.length > 420) return;
    for (let i = 0; i < count; i++) {
      const turn = ((i + Math.random() * 0.8) / count) * TAU;
      const v = speed * (0.35 + Math.random() * 0.75);
      this.bits.push({
        kind: 'chunk', x, y, up, vx: Math.cos(turn) * v, vy: Math.sin(turn) * v * 0.6, vup: speed * (0.2 + Math.random() * 0.6), pull: speed * 2.2,
        size: size * (0.6 + Math.random() * 0.7), age: 0, life: life * (0.7 + Math.random() * 0.6), colors,
      });
    }
  }
  private sparks(x: number, y: number, count: number): void {
    if (this.bits.length > 420) return;
    for (let i = 0; i < count; i++) {
      this.bits.push({
        kind: 'spark', x, y, up: 0, vx: (Math.random() - 0.5) * 90, vy: 20 + Math.random() * 60, vup: 0, pull: 0,
        size: 1, age: 0, life: 0.12 + Math.random() * 0.14, colors: ['#ffffff', '#fff6a8', '#ffd23d', '#ff8a2a'],
      });
    }
  }
  private shards(x: number, y: number, up: number, colors: string[], count: number, speed: number): void {
    if (this.bits.length > 420) return;
    for (let i = 0; i < count; i++) {
      this.bits.push({
        kind: 'shard', x: x + (Math.random() - 0.5) * 14, y, up: up + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * speed * 2, vy: Math.random() * speed * 0.3, vup: speed * (0.4 + Math.random()), pull: speed * 6,
        size: 2 + Math.floor(Math.random() * 3), age: 0, life: 0.45 + Math.random() * 0.25, colors: [colors[i % colors.length]],
      });
    }
  }
  private coins(x: number, y: number, count: number, spread: number): void {
    for (let i = 0; i < count; i++) {
      this.bits.push({
        kind: 'coin', x, y, up: 12, vx: (Math.random() - 0.5) * spread, vy: (Math.random() - 0.5) * spread * 0.5, vup: 90 + Math.random() * 50, pull: 330,
        size: 1, age: Math.random() * -0.1, life: 0.85 + Math.random() * 0.2, colors: [],
      });
    }
  }
  private say(text: string, x: number, y: number, color: string, font: Words['font'] = 'big', life = 0.9): void {
    if (this.words.length > 16) this.words.shift();
    this.words.push({ text, x, y, age: 0, life, color, font });
  }
  private mark(kind: Mark['kind'], x: number, y: number, color: string, life: number): void {
    if (this.marks.length > 50) this.marks.shift();
    this.marks.push({ kind, x, y, color, life, age: 0, seed: 1 + Math.floor(Math.random() * 1e6) });
  }

  private play(event: GameEvent, sim: Sim): void {
    switch (event.kind) {
      case 'shot':
        // Only the front rows flash, or you could not see your own squad.
        if (event.z < FRONT_Z + 0.4) this.muzzles.push({ x: this.sx(event.x) + 4, y: this.sy(event.z + 1) - 34, age: 0 });
        break;
      case 'kill': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        if (event.type === 'toadstool') {
          this.puff(x, y, 26, RED, 26, 95, 5, 0.6);
          this.rings.push({ x, y, age: 0, color: '#ffd0d8', speed: 150 });
          this.coins(x, y, event.coins ? 7 : 0, 90);
          this.mark('goo', x, y, '#a01a50', 9);
          this.shake = Math.max(this.shake, 0.4);
          break;
        }
        const colors = this.spores(event.type, event.tint, event.outfit);
        // Its blast does the rest.
        if (event.type === 'puffball') {
          this.coins(x, y, event.coins ? 2 : 0, 40);
          break;
        }
        this.puff(x, y, 13, colors, event.type === 'hugger' ? 14 : 8, 52, 3);
        if (Math.random() < 0.5) this.mark('goo', x, y, colors[3], 5);
        if (event.coins) this.coins(x, y, 1, 20);
        break;
      }
      case 'shieldHit': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        if (event.hits > 1) this.say(`-${event.hits}`, x, y - (event.big ? 58 : 32), '#ffe06b', 'big', 0.7);
        else if (Math.random() < 0.5) this.sparks(x, y - (event.big ? 22 : 12), 1);
        break;
      }
      case 'shieldBreak': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        this.shards(x, y, event.big ? 24 : 13, SHARDS[this.shieldOf(event.outfit)], event.big ? 18 : 8, event.big ? 90 : 62);
        break;
      }
      case 'puffballBlast': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        const far = PUFFBALL.radius * this.wide;
        this.blasts.push({ x, y, age: 0 });
        for (let i = 0; i < 3; i++) this.rings.push({ x, y, age: i * -0.03, color: ['#ffffff', '#ffd23d', '#ff8a2a'][i], speed: far * 3.6 });
        this.puff(x, y, 14, PUFF, 20, far * 3.4, 6, 0.5);
        this.mark('crack', x, y, this.look.crack, 4);
        this.shake = Math.max(this.shake, 0.55);
        break;
      }
      case 'quake': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        this.swing = 1;
        this.swingTo = y + 20;
        this.shake = 1.5;
        this.flash = 0.06;
        for (let i = 0; i < 4; i++) this.rings.push({ x, y, age: i * -0.05, color: ['#ffffff', '#bfe9ff', '#8fc8ff', '#ffffff'][i], speed: 620 });
        for (let i = 0; i < 9; i++) {
          const cx = this.middle + (i % 3 - 1) * 50 + (Math.random() - 0.5) * 24;
          const cy = y + 24 + Math.floor(i / 3) * 42 + Math.random() * 20;
          this.mark('crack', cx, cy, this.look.crack, 6);
          this.puff(cx, cy, 2, this.look.dust, 8, 90, 5, 0.6);
          this.shards(cx, cy, 4, ['#ffffff', '#bfe9ff', '#8fa9d8'], 4, 80);
        }
        break;
      }
      case 'windUp':
        if (event.move === 'quake' && sim.boss) this.say('EARTHQUAKE!', this.middle, this.sy(sim.boss.z) + 34, '#ffffff', 'big', 1);
        break;
      case 'spikes': {
        const { boss } = sim;
        if (!boss) break;
        const [x, y] = [this.sx(boss.x), this.sy(boss.z)];
        this.throwing = 0.35;
        this.puff(x, y, 30, ['#ffffff', '#c8f0a0', '#5fae4a', '#2a6b4a'], 16, 110, 3);
        this.shake = Math.max(this.shake, 0.35);
        break;
      }
      case 'beat':
        for (const p of sim.props) if (p.kind === 'speaker') this.rings.push({ x: this.sx(p.x), y: this.sy(p.z) - 14, age: 0, color: Math.random() < 0.5 ? '#ff5fb8' : '#3df0e0', speed: 150 });
        break;
      case 'dig': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        if (event.down) this.say('DIGGING IN!', x, y - 70, '#ffdfa2', 'big', 1.2);
        else this.rising = 0.35;
        this.puff(x, y, 6, this.look.dust, 26, 130, 6, 0.6);
        this.shards(x, y, 10, [this.look.dust[2], this.look.dust[3], this.look.crack], 14, 90);
        this.mark('crack', x, y, this.look.crack, 7);
        this.rings.push({ x, y, age: 0, color: this.look.dust[1], speed: 210 });
        this.shake = Math.max(this.shake, 0.7);
        break;
      }
      case 'trick': {
        const { boss } = sim;
        if (!boss) break;
        const [x, y] = [this.sx(boss.x), this.sy(boss.z)];
        this.say(CALLS[event.prop], x, y - spriteSize(this.bossSprite(boss.data.who, boss.data.scale)).h * 0.8, GLOWS[event.prop][1], 'big', 1.3);
        if (event.prop !== 'bubble') this.shake = Math.max(this.shake, 0.4);
        if (event.prop === 'ice') {
          this.puff(x, y, 30, ['#ffffff', '#dff8ff', '#8fe0ff'], 24, 120, 4, 0.6);
          break;
        }
        for (const p of sim.props) this.puff(this.sx(p.x), this.sy(p.z), event.prop === 'bubble' ? 14 : 2, event.prop === 'bubble' ? BUBBLE : this.look.dust, 9, 55, 3);
        break;
      }
      case 'heal': {
        // Little crosses fly over to him.
        const { boss } = sim;
        if (!boss) break;
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        const size = spriteSize(this.bossSprite(boss.data.who, boss.data.scale));
        const [toX, toY] = [this.sx(boss.x), this.sy(boss.z) - size.h * 0.45];
        if (boss.state === 'under') {
          this.bits.push({ kind: 'plus', x: x + (Math.random() - 0.5) * 50, y: y - 12, up: 0, vx: 0, vy: -34, vup: 0, pull: 0, size: 1, age: 0, life: 0.8, colors: HEAL });
          this.say(`+${shortNumber(event.hp)}`, x, y - 30, '#7ae83a', 'small', 0.7);
          break;
        }
        for (let i = 0; i < 2; i++) {
          const life = 0.6 + i * 0.12;
          this.bits.push({ kind: 'plus', x: x + i * 8 - 4, y: y - 24, up: 0, vx: (toX - x) / life, vy: (toY - y + 24) / life, vup: 0, pull: 0, size: 1, age: i * -0.14, life, colors: HEAL });
        }
        if (Math.random() < 0.34) this.say(`+${shortNumber(event.hp)}`, toX + (Math.random() - 0.5) * 40, toY - size.h * 0.3, '#7ae83a', 'small', 0.7);
        break;
      }
      case 'propBreak': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        const bubble = event.prop === 'bubble';
        if (event.prop === 'ice') {
          this.shards(x, y, 22, SHARDS.snow, 18, 90);
          this.rings.push({ x, y: y - 16, age: 0, color: '#dff8ff', speed: 120 });
          break;
        }
        this.puff(x, y, bubble ? 20 : 18, GLOWS[event.prop], 18, bubble ? 90 : 75, bubble ? 3 : 4.5, 0.5);
        this.rings.push({ x, y: y - (bubble ? 18 : 6), age: 0, color: GLOWS[event.prop][1], speed: 130 });
        if (event.prop === 'speaker') this.shards(x, y, 16, ['#2a2160', '#7f6ad8', '#3df0e0', '#ff5fb8'], 16, 90);
        if (event.prop === 'battery') this.shards(x, y, 16, ['#3b4470', '#b4bfdc', '#ffc21a', '#fff27a'], 16, 90);
        if (!bubble) this.shake = Math.max(this.shake, 0.4);
        if (sim.boss && event.last) this.say('HIT HIM!', this.sx(sim.boss.x), this.sy(sim.boss.z) - 40, '#ffe06b', 'big', 0.9);
        break;
      }
      case 'swap':
        this.shake = Math.max(this.shake, 0.45);
        break;
      case 'swapDone':
        for (let y = this.sy(-1.8); sim.swap && y > BAR; y -= 30) this.puff(this.sx(sim.lanes[sim.swap.a].right), y, 2, this.look.dust, 4, 40, 2.5, 0.35);
        break;
      case 'hug':
        this.puff(this.sx(event.x), this.sy(event.z), 10, HUGGER, 7, 45, 2.5);
        break;
      case 'pump':
        this.say(`+${shortNumber(event.hp)}`, this.sx(event.x) + (Math.random() - 0.5) * 26, this.sy(event.z) - 34, '#6dffb0', 'small', 0.7);
        break;
      case 'lost': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        this.puff(x, y, 14, SUIT, 10, 60, 3);
        this.say('-1', x, y - 34, '#ff8f9a');
        break;
      }
      case 'bossHit': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        this.swing = 1;
        this.swingTo = y;
        this.shake = 1;
        this.flash = 0.05;
        this.rings.push({ x, y, age: 0, color: '#ffffff', speed: 190 }, { x, y, age: -0.05, color: '#ffd23d', speed: 190 });
        this.puff(x, y, 2, this.look.dust, 22, 120, 5, 0.6);
        this.mark('crack', x, y, this.look.crack, 6);
        break;
      }
      case 'break': {
        const [x, y] = [this.sx(event.x), this.sy(event.z)];
        this.shake = Math.max(this.shake, 0.6);
        const tanks = event.look === 'row' ? 4 : event.look === 'rack' ? 7 : 5;
        for (let i = 0; i < tanks; i++) {
          this.bits.push({ kind: 'tank', x: x + (i / tanks - 0.4) * 46, y, up: 10, vx: (Math.random() - 0.5) * 150, vy: (Math.random() - 0.3) * 40, vup: 130 + Math.random() * 80, pull: 420, size: 1, age: 0, life: 0.9, colors: [] });
        }
        this.puff(x - 12, y, 14, AIR, 14, 85, 5, 0.6);
        this.puff(x + 12, y, 14, AIR, 14, 85, 5, 0.6);
        this.rings.push({ x, y, age: 0, color: '#e8ffb0', speed: 170 }, { x, y, age: -0.05, color: '#9dff3a', speed: 170 });
        if (event.reward.kind === 'soldiers') this.say(`+${event.reward.count} CREW`, x, y - 50, '#b4ff3a', 'big', 1.1);
        else this.say('NEW GUN!', x, y - 50, SHOTS[Math.min(3, sim.gunLevel)][1], 'big', 1.6);
        break;
      }
      case 'bossDown': {
        const shown = this.bossShown;
        if (shown) this.dying = { ...shown, age: 0, final: event.final };
        this.bossShown = null;
        this.shake = 1;
        break;
      }
      case 'end':
        // Whoever is left falls apart when the big boss does.
        if (event.won) for (const m of sim.monsters) this.puff(this.sx(m.x), this.sy(m.z), 13, this.spores(m.type, m.tint, m.outfit), 7, 60, 3.5);
        break;
      case 'bossArrives':
        this.say(event.final ? 'BOSS!' : 'WATCH OUT!', this.middle, this.h * 0.32, '#ff8a9a', 'big', 1.5);
        break;
      default:
        break;
    }
  }

  private moveEffects(dt: number): void {
    const age = <T extends { age: number; life?: number }>(list: T[], life: number): T[] =>
      list.filter((e) => {
        e.age += dt;
        return e.age < (e.life ?? life);
      });
    this.bits = age(this.bits, 1);
    this.words = age(this.words, 1);
    this.marks = age(this.marks, 1);
    this.rings = age(this.rings, 0.3);
    this.blasts = age(this.blasts, 0.28);
    this.muzzles = age(this.muzzles, 0.05);
    for (const b of this.bits) {
      if (b.age < 0) continue;
      if (b.kind === 'coin' && b.age > 0.42) {
        // Off to the counter at the top.
        const k = Math.min(1, dt * 11);
        const [tx, ty] = [Math.min(this.w - 50, this.middle + 150), 12];
        b.x += (tx - b.x) * k;
        b.y += (ty - (b.y - b.up)) * k;
        if (Math.hypot(tx - b.x, ty - b.y + b.up) < 6) b.age = b.life;
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.up += b.vup * dt;
      b.vup -= b.pull * dt;
      if (b.up < 0) {
        b.up = 0;
        b.vup *= -0.45;
        b.vx *= 0.6;
      }
      if (b.kind === 'chunk') {
        b.vx *= 1 - dt * 3;
        b.vy *= 1 - dt * 3;
      }
    }
    for (const w of this.words) w.y -= dt * 22 * (1 - w.age / w.life);
    this.shake = Math.max(0, this.shake - dt * 2.8);
    this.flash = Math.max(0, this.flash - dt);
    this.swing = Math.max(0, this.swing - dt * 2.1);
    this.throwing = Math.max(0, this.throwing - dt);
    this.rising = Math.max(0, this.rising - dt);
    for (const [id, left] of this.hits) this.hits.set(id, left - dt);

    const d = this.dying;
    if (!d) return;
    const before = d.age;
    d.age += dt;
    // A string of small blasts, then one big one.
    if (Math.floor(before * 15) !== Math.floor(d.age * 15) && d.age < 0.6) {
      const { w, h } = spriteSize(d.name);
      this.puff(d.x + (Math.random() - 0.5) * w * 0.7, d.y, Math.random() * h * 0.7, ['#ffffff', '#fff6a8', '#ffd23d', '#ff8a2a'], 9, 60, 4, 0.35);
    }
    if (d.age > 0.6) {
      this.puff(d.x, d.y, 34, AIR, 26, 190, 7, 0.8);
      this.puff(d.x, d.y, 34, this.spores('walker', 1), 26, 130, 7, 0.9);
      for (let i = 0; i < 3; i++) this.rings.push({ x: d.x, y: d.y, age: i * -0.06, color: ['#ffffff', '#9dff3a', '#8f5bff'][i], speed: 330 });
      this.coins(d.x, d.y, d.final ? 26 : 9, 190);
      this.mark('goo', d.x, d.y, '#4fa81c', 12);
      this.shake = 1;
      this.flash = 0.07;
      this.dying = null;
    }
  }

  // ------------------------------------------------------------ drawing

  private box(x: number, y: number, w: number, h: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  private blob(x: number, y: number, r: number, color: string): void {
    this.ctx.fillStyle = color;
    if (r < 0.8) {
      this.ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      return;
    }
    const rows = Math.floor(r);
    for (let j = -rows; j <= rows; j++) {
      const half = Math.round(Math.sqrt(Math.max(0, r * r - j * j)));
      this.ctx.fillRect(Math.round(x) - half, Math.round(y) + j, half * 2 + 1, 1);
    }
  }
  private oval(x: number, y: number, rx: number, ry: number, color: string): void {
    this.ctx.fillStyle = color;
    const count = Math.ceil(rx * 7);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      this.ctx.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), 1, 1);
    }
  }

  private drawRoad(sim: Sim): void {
    const { ctx, scenery, middle, h, time } = this;
    const { world, look } = this;
    scenery.ground(ctx, world, this.w, h, middle, time);
    if (world === 'bridge') this.drawIslands();
    else if (world === 'neon') this.drawRoofs();
    else this.drawProps();
    const road = scenery.roads[world];
    ctx.drawImage(road, middle - 97, h - road.height);
    if (world === 'neon') {
      // The tubes on both sides pulse, and the glow runs along them.
      for (let y = h - 12; y > 0; y -= 44) {
        const light = 0.3 + 0.3 * Math.sin(time * 5 + y * 0.03);
        scenery.glow(ctx, middle - 86, y, 17, '#ff3d9a', light);
        scenery.glow(ctx, middle + 86, y, 17, '#ff3d9a', light);
      }
    }
    // Lane lines near the squad, and a low wall further up that keeps the lanes apart.
    const wallEnd = Math.round(this.sy(-1.8));
    const { swap } = sim;
    for (let i = 0; i < this.lanes.length - 1; i++) {
      const x = Math.round(this.sx(this.lanes[i].right));
      for (let y = h - 15; y > wallEnd + 12; y -= 26) {
        this.box(x - 2, y, 4, 15, look.line[0]);
        this.box(x + 1, y, 1, 15, look.line[1]);
      }
      const moves = swap?.a === i;
      for (let y = wallEnd - 22, n = 0; y > -22; y -= 22, n++) {
        const up = moves ? this.wallUp(swap, n) : 1;
        // The slot it sinks into.
        if (up < 1) this.box(x - 1, y + 1, 4, 20, 'rgb(27 16 54 / .55)');
        if (up <= 0) continue;
        ctx.fillStyle = 'rgb(27 16 54 / .35)';
        ctx.fillRect(x + 4, y, Math.ceil(3 * up), 22);
        if (up === 1) sprite(ctx, 'divider', 0, x, y);
        else {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x - 10, y, 20, 22);
          ctx.clip();
          sprite(ctx, 'divider', 0, x, y + Math.round(22 * (1 - up)));
          ctx.restore();
        }
      }
      if (moves && this.wallUp(swap, 0) < 0.5) continue;
      sprite(ctx, 'lamp', 0, x, wallEnd);
      if (moves) {
        // Flashes red while the arrows do.
        if (Math.floor(time * 8) % 2) scenery.glow(ctx, x, wallEnd, 22, '#ff4a5d', 0.9);
      } else if (Math.sin(time * 5) > -0.3) scenery.glow(ctx, x, wallEnd, 14, '#ffd23d', 0.5);
    }
  }

  /** How much of piece n of the moving wall sticks out, 0 to 1. It drops and rises from the squad's end first. */
  private wallUp(swap: Swap, n: number): number {
    const part = (from: number, length: number) => Math.min(1, Math.max(0, (swap.time - from - n * 0.018) / length));
    if (swap.phase === 'warn') return 1 - part(SWAP.warn - 0.38, 0.12);
    return part(SWAP.warn + SWAP.cross - 0.05, 0.14);
  }

  /** Arrows on the road that show who goes where. */
  private drawArrows({ a, b, phase, time }: Swap): void {
    if (phase !== 'warn') return;
    const bright = time % 0.5 < 0.33;
    const slide = Math.floor((time % 0.5) * 12);
    for (const [lane, way] of [[a, 1], [b, -1]]) {
      const { left, right } = this.lanes[lane];
      const middle = Math.round(this.sx((left + right) / 2));
      // A little apart, so they pass each other.
      const y = Math.round(this.sy(-3.5)) + way * 3;
      for (let k = -1; k <= 1; k++) {
        const x = middle + way * (k * 13 + slide - 3);
        for (let j = -9; j <= 9; j++) this.box(x - Math.round(Math.abs(j) * 0.7) * way - 4, y + j, 8, 1, INK);
        for (let j = -7; j <= 7; j++) this.box(x - Math.round(Math.abs(j) * 0.7) * way - 2, y + j, 4, 1, bright ? '#ffe06b' : '#ff8a2a');
      }
    }
  }

  /** The sign with the countdown, between the two lanes. */
  private drawSwapSign({ a, phase, time }: Swap): void {
    if (phase !== 'warn') return;
    const { ctx } = this;
    const x = Math.round(Math.max(52, Math.min(this.w - 52, this.sx(this.lanes[a].right))));
    const y = Math.round(this.sy(-0.4));
    this.box(x - 46, y - 13, 92, 26, INK);
    this.box(x - 45, y - 12, 90, 24, Math.floor(time * 8) % 2 ? '#ffe06b' : '#ff8a2a');
    this.box(x - 43, y - 10, 86, 20, INK);
    write(ctx, 'LANES SWAP', x, y - 7, '#ffe06b');
    write(ctx, String(Math.ceil(SWAP.warn - time)), x, y + 2, '#ffffff');
  }

  /** Little sandbanks, when the screen is wide enough to see the sea. */
  private drawIslands(): void {
    const side = this.middle - 104;
    if (side < 50) return;
    const random = dice(11);
    for (let y = 10; y < this.h + 30; y += 62) {
      for (const way of [-1, 1]) {
        const [a, b, c, d] = [random(), random(), random(), random()];
        if (a < 0.28) continue;
        const x = this.middle + way * (104 + 34 + b * Math.max(0, side - 62));
        const at = y + c * 34;
        sprite(this.ctx, `isle${Math.floor(d * 3)}`, 0, x, at + Math.sin(this.time * 1.3 + a * 9) * 0.8);
        const kind = 'abcd'[Math.floor(a * 4)];
        this.scenery.shadow(this.ctx, x + 4, at + 3, 9, 2);
        sprite(this.ctx, d > 0.5 ? `shroom_${kind}` : `sprout_${kind}`, this.time * 5 + a * 8, x - 4, at + 3);
        if (b > 0.4) sprite(this.ctx, `sprout_${'cabd'[Math.floor(b * 4)]}`, this.time * 5 + b * 8, x + 11, at + 8, false, true);
      }
    }
  }

  /** Cactuses, pines and so on beside the road, back to front. */
  private drawProps(): void {
    const side = this.middle - 104;
    if (side < 22) return;
    const random = dice(this.world === 'snow' ? 19 : 31);
    const { props } = this.look;
    for (let y = BAR + 20; y < this.h + 40; y += 34) {
      for (const way of [-1, 1]) {
        for (let x = 18 + random() * 12; x < side + 10; x += 46) {
          const [a, b, c] = [random(), random(), random()];
          if (a < 0.36) continue;
          const name = props[Math.floor(b * props.length)];
          const px = this.middle + way * (104 + x + c * 20);
          const py = y + a * 22;
          const small = name.startsWith('sprout');
          this.scenery.shadow(this.ctx, px + 5, py + 1, small ? 7 : 15, small ? 2 : 4);
          sprite(this.ctx, name, this.time * 5 + a * 8, px, py, false, c > 0.5);
        }
      }
    }
  }

  /** Rooftops sliding by under the glass road. */
  private drawRoofs(): void {
    const side = this.middle - 96;
    if (side < 40) return;
    const random = dice(13);
    const loop = this.h + 150;
    const roofs = Array.from({ length: Math.ceil(side / 26) * 2 }, (_, i) => {
      const [a, b, c] = [random(), random(), random()];
      return { x: this.middle + (i % 2 ? 1 : -1) * (120 + a * Math.max(0, side - 44)), y: ((i * 83 + b * 40 + this.time * 30) % loop) - 20, kind: Math.floor(c * 3), c };
    }).sort((a, b) => a.y - b.y);
    for (const r of roofs) {
      sprite(this.ctx, `roof${r.kind}`, 0, r.x, r.y);
      if (r.c > 0.45) continue;
      this.scenery.glow(this.ctx, r.x - 6, r.y - 30, 18, '#8f5bff', 0.5);
      sprite(this.ctx, `sprout_${'abcd'[Math.floor(r.c * 8.8)]}`, this.time * 5 + r.c * 9, r.x - 6, r.y - 18);
    }
  }

  private drawMarks(): void {
    for (const m of this.marks) {
      const random = dice(m.seed);
      const left = 1 - m.age / m.life;
      if (m.kind === 'goo') {
        for (let i = 0; i < 9; i++) {
          const [a, r, keep] = [random() * TAU, random() * 9, random()];
          if (keep < left * 1.3) this.box(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r * 0.5, 1 + Math.floor(random() * 3), 1, m.color);
        }
        continue;
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + random();
        let [x, y] = [m.x, m.y];
        for (let k = 0; k < 13 * Math.min(1, left * 2); k++) {
          x += Math.cos(a) * 2.6 + (random() - 0.5) * 2;
          y += Math.sin(a) * 1.5 + (random() - 0.5) * 1.2;
          this.box(x, y, k < 6 ? 2 : 1, 1, m.color);
        }
      }
    }
  }

  private add(y: number, draw: () => void): void {
    this.order.push({ y, draw });
  }

  /** Dust behind a tank that slides to its new lane. */
  private skid(tank: Tank, way: number): void {
    const y = this.sy(tank.z);
    if (y > BAR && Math.random() < 0.6) this.puff(this.sx(tank.x) - way * 24, y, 1, this.look.dust, 2, 26, 3, 0.4);
  }

  private addTank(tank: Tank, front: boolean, hugged: boolean): void {
    const { ctx, scenery, time } = this;
    const { look, reward } = tank.data;
    const slim = this.narrow;
    const x = Math.round(this.sx(tank.x));
    let y = Math.round(this.sy(tank.z));
    const before = this.shownHp.get(tank.id) ?? tank.hp;
    if (tank.hp < before - 0.01) this.hits.set(tank.id, 0.07);
    this.shownHp.set(tank.id, tank.hp);
    const hit = (this.hits.get(tank.id) ?? 0) > 0;
    if (hit) y += Math.floor(time * 40) % 2;
    this.add(y, () => {
      const tall = look === 'row' ? (slim ? 20 : 24) : slim ? 37 : 44;
      if (reward.kind === 'soldiers') {
        // The ones waiting to be freed jump up and down behind it.
        const shown = Math.min(6, reward.count);
        for (let i = 0; i < shown; i++) {
          const row = Math.floor(i / 3);
          const inRow = Math.min(3, shown - row * 3);
          const cx = x + ((i % 3) - (inRow - 1) / 2) * (slim ? 15 : 18);
          const jump = Math.max(0, Math.sin(time * 7 + i * 1.9)) * 4;
          sprite(ctx, 'captive', time * 8 + i * 3, cx, y - tall + (look === 'row' ? 2 : 4) - (shown > 3 ? (1 - row) * 9 : 0) - jump);
        }
      } else {
        const gy = y - tall - 15 + Math.sin(time * 3) * 2;
        scenery.glow(ctx, x, gy, 24, '#ffd23d', 0.55);
        sprite(ctx, 'gun', time * 9, x, gy + 5);
      }
      scenery.shadow(ctx, x + 3, y, slim ? 24 : 29, 5);
      sprite(ctx, `rack_${look}${slim ? '_3' : ''}`, 0, x, y, hit && Math.floor(time * 30) % 2 === 0);
      const plate = (look === 'rack' ? 14 : 12) - (slim ? 2 : 0);
      // Huggers sit in front of the plate, so the number moves under them and shows that it is going up.
      if (!hugged) write(ctx, shortNumber(tank.hp), x, y - plate, hit ? '#ffffff' : '#b4ff3a');
      if (reward.kind === 'soldiers') {
        const label = `+${reward.count}`;
        const half = label.length * 4 + 3;
        const ly = y - tall - (look === 'bulk' ? 12 : 9);
        this.box(x - half, ly - 2, half * 2, 11, INK);
        this.box(x - half + 1, ly - 1, half * 2 - 2, 9, '#2f6b1a');
        write(ctx, label, x, ly, '#c8ff5a');
      }
      if (!front || hugged || tank.hp >= tank.data.hp) return;
      const long = slim ? 35 : 43;
      const left = x - (long >> 1);
      const fill = Math.max(0, Math.round((long * tank.hp) / tank.data.hp));
      this.box(left - 2, y + 6, long + 4, 6, INK);
      this.box(left, y + 8, long, 2, '#5a1a3a');
      this.box(left, y + 8, fill, 2, '#ff4a5d');
      this.box(left, y + 7, fill, 1, '#ffb0a8');
    });
  }

  private addBoss(sim: Sim): void {
    const { boss } = sim;
    const { ctx, time } = this;
    if (boss) {
      const name = this.bossSprite(boss.data.who, boss.data.scale);
      const x = this.sx(boss.x);
      const base = this.sy(boss.z);
      let y = base;
      let frame = time * (boss.state === 'walk' ? 11 : 7);
      let sheet = name;
      if (this.swing > 0.02) {
        // Comes down hard, stays a moment, then steps back.
        const reach = Math.max(0, this.swingTo - base - 20);
        y += reach * Math.min(1, this.swing * 2);
        sheet = `${name}_hit`;
        frame = this.swing > 0.9 ? 4 : this.swing > 0.35 ? 5 : 7;
      } else if (this.throwing > 0) {
        // Leans into the shot, on the spot.
        sheet = `${name}_hit`;
        frame = this.throwing > 0.2 ? 4 : 7;
        y += 3;
      } else if (boss.cast > 0 && boss.state !== 'windUp') {
        // Throws his arm up while he does his trick.
        sheet = `${name}_hit`;
        frame = Math.min(3, (0.7 - boss.cast) * 9);
        y -= 5;
      } else if (boss.state === 'windUp') {
        const k = 1 - boss.timer / BOSS.windUp;
        sheet = `${name}_hit`;
        frame = Math.min(3, k * 6);
        y -= Math.min(1, k * 2) * 8;
      } else if (boss.state === 'walk') {
        y -= Math.abs(Math.sin(time * 6)) * 3;
        if (Math.random() < 0.2) this.puff(x + (Math.random() - 0.5) * 50, base, 0, this.look.dust, 1, 16, 2.5);
      }
      const { w, h } = spriteSize(name);
      if (this.addDigging(boss, name, x, base)) return;
      // Hits do next to nothing while his things are up, so he does not flinch.
      const { guarded } = sim;
      const flash = !guarded && boss.flash > 0 && Math.floor(time * 16) % 4 === 0;
      if (boss.flash > 0 && Math.random() < (guarded ? 0.1 : 0.35)) this.sparks(x + (Math.random() - 0.5) * w * 0.5, base - h * (0.15 + Math.random() * 0.35), 3);
      this.bossShown = { name, x, y: base };
      this.add(y, () => {
        this.scenery.shadow(ctx, x + 4, y + 1, Math.round(w * 0.42), 9);
        sprite(ctx, sheet, frame, x, y, flash);
      });
      if (guarded) this.addGuard(x, base, w, h, sim.props[0].kind);
      if (sim.props[0]?.kind === 'battery') this.add(this.h * 2, () => sim.props.forEach((p) => this.zap(this.sx(p.x), this.sy(p.z) - 30, x, base - h * 0.45)));
    }
    const d = this.dying;
    if (!d) return;
    this.add(d.y, () => {
      this.scenery.shadow(ctx, d.x + 4, d.y + 1, Math.round(spriteSize(d.name).w * 0.42), 9);
      sprite(ctx, `${d.name}_hit`, 0, d.x + Math.sin(d.age * 70) * 3, d.y, Math.floor(d.age * 18) % 2 === 0);
    });
  }

  /** Sand Maw on his way down, under the road or on his way up. True while he is not standing there. */
  private addDigging({ state, timer }: Boss, name: string, x: number, y: number): boolean {
    const under = state === 'under';
    if (!under && this.rising <= 0) return false;
    const { ctx, time } = this;
    const since = DIG.time - timer;
    // 0 is all the way down, 1 is standing.
    const out = under ? Math.max(0, 1 - since / 0.4) : 1 - this.rising / 0.35;
    const { h } = spriteSize(name);
    const shiver = under && timer < 0.7 ? Math.round(Math.sin(time * 50) * 2) : 0;
    if (Math.random() < 0.7) this.puff(x + (Math.random() - 0.5) * 60, y, 4, this.look.dust, 1, 30, 3, 0.4);
    this.bossShown = { name, x, y };
    this.add(y, () => {
      if (out > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 120, y - h - 40, 240, h + 40);
        ctx.clip();
        sprite(ctx, name, time * 12, x + Math.round(Math.sin(time * 40)), y + Math.round((1 - out) * h));
        ctx.restore();
      }
      sprite(ctx, 'mound', time * 9, x + shiver, y + 6 + (under && Math.floor(time * 9) % 2 ? 1 : 0));
    });
    return true;
  }

  /** A ring of light around a boss who hardly takes damage right now. */
  private addGuard(x: number, y: number, w: number, h: number, kind: Prop['kind']): void {
    const colors = GLOWS[kind];
    const { ctx, scenery, time } = this;
    const [rx, ry] = [w * 0.5, 12];
    const dots = 22;
    const ring = (front: boolean) => {
      for (let i = 0; i < dots; i++) {
        const a = (i / dots) * TAU + time * 1.6;
        if (Math.sin(a) > 0 !== front) continue;
        for (const up of [0.1, 0.42]) {
          const px = x + Math.cos(a + up * 4) * rx;
          const py = y - h * up + Math.sin(a + up * 4) * ry * (Math.sin(a + up * 4) > 0 === front ? 1 : 0.9);
          this.box(px - 1, py - 1, 3, 2, colors[i % 3]);
        }
      }
    };
    this.add(y - 1, () => {
      scenery.glow(ctx, x, y - h * 0.3, w * 0.55, colors[2], 0.3 + 0.1 * Math.sin(time * 6));
      ring(false);
    });
    this.add(y + 1, () => ring(true));
  }

  /** Lightning from a battery to him. */
  private zap(x: number, y: number, toX: number, toY: number): void {
    const steps = 9;
    const wild = Math.floor(this.time * 20);
    let [px, py] = [x, y];
    for (let i = 1; i <= steps; i++) {
      const off = i < steps ? Math.sin(wild * 7.3 + i * 5.1 + x) * 6 : 0;
      const [nx, ny] = [x + ((toX - x) * i) / steps + off, y + ((toY - y) * i) / steps + off * 0.5];
      const count = Math.max(1, Math.ceil(Math.hypot(nx - px, ny - py) / 2));
      for (let k = 0; k < count; k++) this.box(px + ((nx - px) * k) / count, py + ((ny - py) * k) / count, 2, 2, (i + wild) % 3 ? '#fff27a' : '#ffffff');
      [px, py] = [nx, ny];
    }
  }

  private addProp(p: Prop): void {
    const { ctx, scenery, time } = this;
    const [x, ground] = [Math.round(this.sx(p.x)), this.sy(p.z)];
    const hit = p.flash > 0.03;
    const bar = (top: number) => {
      if (p.hp >= p.maxHp) return;
      this.box(x - 13, top, 27, 5, INK);
      this.box(x - 12, top + 1, Math.ceil((25 * p.hp) / p.maxHp), 3, '#ff4a5d');
    };
    if (p.kind === 'ice') {
      const y = ground + Math.round(Math.sin(time * 4 + p.id) * 2);
      scenery.shadow(ctx, x + 2, ground + 2, 11, 3);
      this.add(ground, () => {
        sprite(ctx, 'ice', time * 6 + p.id, x, y, hit);
        write(ctx, shortNumber(p.hp), x, y - 23, '#ffffff', { line: INK });
      });
      return;
    }
    if (p.kind !== 'bubble') {
      const grown = Math.min(1, p.age / TRICKS[p.kind].grow);
      const name = p.kind === 'mushroom' ? 'healer' : p.kind;
      // Speakers jump on the beat.
      const beat = p.kind === 'speaker' ? Math.round(Math.max(0, Math.sin(time * 14 + p.id)) * 3) : 0;
      scenery.shadow(ctx, x + 2, ground, 15, 4);
      if (grown === 1) scenery.glow(ctx, x, ground - 18, 26, GLOWS[p.kind][2], 0.4 + 0.2 * Math.sin(time * 7 + p.id));
      this.add(ground, () => {
        // Pushes up out of the road.
        const { h } = spriteSize(name);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 40, ground - h - 20, 80, h + 22);
        ctx.clip();
        sprite(ctx, name, time * 9 + p.id, x, ground - beat + Math.round((1 - grown) * h), hit);
        ctx.restore();
        bar(ground - h - 5);
      });
      return;
    }
    const left = TRICKS.bubble.life - p.age;
    const y = ground - 4 + Math.sin(time * 3 + p.id) * 2 - Math.sin(Math.min(1, p.age / TRICKS.bubble.fly) * Math.PI) * 26 - Math.max(0, 0.6 - left) * 50;
    scenery.shadow(ctx, x + 2, ground + 2, 12, 3);
    this.add(ground, () => {
      // Shakes when it is about to drift away.
      const shiver = left < 3 ? Math.round(Math.sin(time * 40)) : 0;
      sprite(ctx, 'captive', time * 11 + p.id, x + shiver, y - 4);
      sprite(ctx, 'bubble', time * 9 + p.id, x + shiver, y, hit || (left < 3 && Math.floor(time * 8) % 2 === 0));
      bar(y - 46);
    });
  }

  /** Red lines that show where the spikes will fly. They fill up from his end. */
  private drawLines(lines: number[], top: number, k: number): void {
    const half = Math.round(SPIKES.half * this.wide);
    const from = Math.round(top);
    const long = this.h - from;
    const bright = Math.floor(this.time * 12) % 2 === 0;
    for (const line of lines) {
      const x = Math.round(this.sx(line));
      this.box(x - half, from, half * 2, long, 'rgb(255 40 60 / .26)');
      this.box(x - half, from, half * 2, Math.round(long * k), 'rgb(255 40 60 / .4)');
      for (const edge of [x - half - 1, x + half]) for (let y = from + (Math.floor(this.time * 40) % 8); y < this.h; y += 8) this.box(edge, y, 1, 5, bright ? '#ffffff' : '#ff4a5d');
      // Arrowheads run down the line.
      for (let y = from + ((this.time * 70) % 26); y < this.h; y += 26) for (let j = 0; j < 4; j++) this.box(x - 3 + j, y + j, 7 - j * 2, 1, '#ffb0a8');
    }
  }

  private drawSpikes(sim: Sim): void {
    for (const s of sim.spikes) {
      const [x, y] = [this.sx(s.x), this.sy(s.z)];
      for (let i = 1; i < 4; i++) this.box(x - 1, y - 16 - i * 7, 3, 5, `rgb(143 224 122 / ${0.6 - i * 0.15})`);
      this.scenery.shadow(this.ctx, x + 2, y, 4, 2);
      sprite(this.ctx, 'spike', 0, x, y - 6);
    }
  }

  /** The red circle that shows where a hit will land. */
  private drawWarning(sim: Sim): void {
    const { boss } = sim;
    if (!boss || sim.over || boss.state !== 'windUp') return;
    const { ctx } = this;
    const k = 1 - boss.timer / BOSS.windUp;
    if (boss.move === 'quake') {
      // The whole road, filling up from him to the bottom.
      const from = Math.round(this.sy(boss.z));
      const pulse = Math.floor(this.time * 12) % 2 === 0;
      this.box(this.middle - ROAD_HALF, from, ROAD_HALF * 2, this.h - from, 'rgb(255 40 60 / .2)');
      this.box(this.middle - ROAD_HALF, from, ROAD_HALF * 2, Math.round((this.h - from) * k), 'rgb(255 40 60 / .3)');
      for (let y = from + 10; y < this.h; y += 26) {
        for (let x = this.middle - ROAD_HALF + 4; x < this.middle + ROAD_HALF - 4; x += 8) this.box(x, y + (Math.floor(x / 8) % 2 ? 2 : 0) + Math.round(Math.sin(this.time * 40 + x) * k * 2), 5, 1, pulse ? '#ffffff' : '#ff8a9a');
      }
      return;
    }
    if (boss.move === 'spikes') {
      this.drawLines(boss.lines, this.sy(boss.z), k);
      return;
    }
    const x = Math.round(this.sx(boss.targetX));
    const y = Math.round(this.sy(FRONT_Z + 0.8));
    const rx = Math.round(BOSS.hitRadius * this.wide);
    const ry = Math.round(rx * 0.62);
    for (let j = -ry; j <= ry; j++) {
      const half = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2));
      ctx.fillStyle = 'rgb(255 40 60 / .34)';
      ctx.fillRect(x - half, y + j, half * 2, 1);
      if (Math.abs(j) > ry * k) continue;
      const inner = Math.round(rx * k * Math.sqrt(Math.max(0, 1 - (j / (ry * k + 0.5)) ** 2)));
      ctx.fillStyle = 'rgb(255 40 60 / .5)';
      ctx.fillRect(x - inner, y + j, inner * 2, 1);
    }
    const color = Math.floor(this.time * 12) % 2 ? '#ffffff' : '#ff4a5d';
    this.oval(x, y, rx, ry, color);
    this.oval(x, y, rx - 1, ry - 1, color);
  }

  private drawCrowd(sim: Sim, cheering: boolean): void {
    const { ctx, scenery, time } = this;
    this.order.length = 0;
    for (const m of sim.over === 'won' ? [] : sim.monsters) {
      const ground = this.sy(m.z);
      let x = this.sx(m.x);
      // High enough to clear the tanks coming the other way.
      const y = ground - (m.hop ? Math.sin(m.hop.done * Math.PI) * (26 + (m.id % 3) * 6) : 0);
      if (m.type === 'toadstool') {
        scenery.shadow(ctx, x + 3, ground, 22, 6);
        const name = `${m.outfit}:toad`;
        this.add(ground, () => {
          sprite(ctx, name, time * 7 + m.id, x, y, m.flash > 0.03);
          this.drawShield(m, x, y);
          if (m.hp >= m.maxHp) return;
          const top = y - spriteSize(name).h - 2;
          this.box(x - 15, top, 31, 5, INK);
          this.box(x - 14, top + 1, Math.round((29 * m.hp) / m.maxHp), 3, '#ff4a5d');
        });
        continue;
      }
      if (m.type === 'puffball') {
        // Gets restless as it comes closer, or once you hit it.
        const wild = m.z > -14 || m.hp < m.maxHp;
        scenery.shadow(ctx, x + 2, ground, 12, 4);
        if (wild) scenery.glow(ctx, x, y - 14, 20, '#ff8a2a', 0.35 + 0.25 * Math.sin(time * 18));
        this.add(ground, () => sprite(ctx, `${m.outfit}:puffball`, time * (wild ? 17 : 9) + m.id, x, y, m.flash > 0.03 || (wild && Math.floor(time * 9) % 3 === 0)));
        continue;
      }
      if (m.type === 'hugger') {
        const jump = m.hug?.jump ?? 0;
        const up = Math.sin(jump * Math.PI) * 26;
        // On the tank it bounces with every pump.
        const pump = jump === 1 && m.hug!.pump > 0.38 ? 2 : 0;
        if (jump < 1) scenery.shadow(ctx, x + 2, ground, up > 12 ? 12 : 17, 4);
        this.add(ground, () => sprite(ctx, `${m.outfit}:hugger`, time * (jump && jump < 1 ? 20 : 10) + m.id, x, y - up - pump, m.flash > 0.03));
        continue;
      }
      const runner = m.type === 'runner';
      if (runner) {
        // Runners weave, and leave a trail.
        x += Math.sin(time * 6 + m.id) * 2.5;
        const trail = LOOKS[m.outfit].runners[m.tint % 3];
        for (let i = 1; i < 4; i++) this.blob(x + Math.sin(time * 6 + m.id - i * 0.7) * 3, y - 12 - i * 6, 2 - i * 0.5, trail);
      }
      scenery.shadow(ctx, x + 2, ground, 8, 3);
      const hit = m.flash > 0.03;
      if (m.flash > 0.075) this.sparks(x, y - 12, 2);
      this.add(ground, () => {
        sprite(ctx, `${m.outfit}:${m.type}${m.tint % 3}`, time * (runner ? 15 : 9) + m.id * 3, x, y, hit);
        this.drawShield(m, x, y);
      });
    }
    const { sliding } = sim.swap ?? {};
    if (sliding) for (const tank of sliding.queue) this.skid(tank, Math.sign(sliding.to - sliding.from));
    for (const queue of sim.queues) {
      queue.forEach((tank, i) => {
        if (this.sy(tank.z) <= -10) return;
        const hugged = sim.monsters.some((m) => m.hug?.tank === tank && m.hug.jump === 1);
        this.addTank(tank, i === 0, hugged);
        if (!hugged) return;
        const [x, y] = [this.sx(tank.x), this.sy(tank.z)];
        this.add(this.h * 2, () => write(ctx, shortNumber(tank.hp), x, y + 9, '#ffe06b', { line: INK }));
      });
    }
    this.addBoss(sim);
    for (const p of sim.over ? [] : sim.props) this.addProp(p);
    for (const s of sim.soldiers) {
      const [x, y] = [this.sx(s.x), this.sy(s.z)];
      scenery.shadow(ctx, x + 2, y, 7, 3);
      const moving = s.pace > 0.25;
      if (s.joining) this.add(y, () => sprite(ctx, 'joiner', time * 16 + s.id, x, y - Math.abs(Math.sin(time * 14 + s.id)) * 3));
      else if (cheering) this.add(y, () => sprite(ctx, 'captive', time * 9 + s.id, x, y - Math.max(0, Math.sin(time * 9 + s.id * 1.7)) * 7));
      else this.add(y, () => sprite(ctx, 'soldier', moving ? time * 15 + s.id : 0, x, y + (Math.sin(time * 6 + s.id * 2.1) > 0.2 ? 1 : 0)));
    }
    this.order.sort((a, b) => a.y - b.y);
    for (const o of this.order) o.draw();
  }

  /** The shield in front of a zombie, with the hits it has left. */
  private drawShield(m: Monster, x: number, y: number): void {
    if (m.shield <= 0) return;
    const big = m.type === 'toadstool';
    const hit = m.shieldFlash > 0.03;
    const bob = Math.round(Math.sin(this.time * 9 + m.id * 3) * 0.7) - (hit ? 1 : 0);
    sprite(this.ctx, `${this.shieldOf(m.outfit)}:${big ? 'shield_big' : 'shield'}`, 0, x, y + bob, hit);
    write(this.ctx, shortNumber(m.shield), x, y + bob - (big ? 18 : 11), '#ffffff', { line: INK });
  }

  private drawShots(sim: Sim): void {
    const [tip, body, tail] = SHOTS[Math.min(3, sim.gunLevel)];
    for (const b of sim.over ? [] : sim.bullets) {
      const x = Math.round(this.sx(b.x)) + 3;
      const y = Math.round(this.sy(b.z)) - 20;
      // Shots from the back rows show up once they clear the front row.
      if (b.z > FRONT_Z - 1) continue;
      const long = y > this.h * 0.4 ? 8 : 6;
      this.box(x - 1, y, 3, long, tail);
      this.box(x - 1, y, 3, long - 3, body);
      this.box(x, y - 1, 1, 4, tip);
    }
    const lit = this.muzzles.slice(-14);
    for (const m of this.muzzles) {
      this.box(m.x - 2, m.y, 5, 4, tip);
      this.box(m.x - 1, m.y - 4, 3, 10, '#fff6a8');
      this.box(m.x - 4, m.y + 1, 9, 2, body);
    }
    for (const m of lit) this.scenery.glow(this.ctx, m.x, m.y + 2, 11, body, 0.5);
  }

  private drawEffects(): void {
    const { ctx, scenery, time } = this;
    for (const b of this.blasts) scenery.glow(ctx, b.x, b.y - 8, PUFFBALL.radius * this.wide * 1.25, '#ffb03d', 0.9 * (1 - b.age / 0.28));
    for (const r of this.rings) if (r.age > 0) this.oval(r.x, r.y, 8 + r.age * r.speed, (8 + r.age * r.speed) * 0.5, r.color);
    for (const b of this.bits) {
      if (b.age < 0) continue;
      const k = b.age / b.life;
      const y = b.y - b.up;
      if (b.kind === 'coin') sprite(ctx, 'coin', time * 16 + b.vx, b.x, y + 5);
      else if (b.kind === 'tank') sprite(ctx, 'tank', time * 18 + b.vx, b.x, y + 8);
      else if (b.kind === 'shard') {
        // Tumbles, and blinks away at the end.
        const flat = Math.floor(b.age * 22 + b.size) % 2 === 0;
        if (k < 0.75 || Math.floor(b.age * 30) % 2) this.box(b.x, y, flat ? b.size + 1 : b.size - 1, flat ? b.size - 1 : b.size + 1, b.colors[0]);
      } else if (b.kind === 'plus') {
        const color = b.colors[Math.min(2, Math.floor(k * 3))];
        this.box(b.x - 3, y - 1, 7, 3, color);
        this.box(b.x - 1, y - 3, 3, 7, color);
      } else if (b.kind === 'spark') this.box(b.x, y, 1, k < 0.5 ? 2 : 1, b.colors[Math.min(3, Math.floor(k * 4))]);
      else this.blob(b.x, y, b.size * (1 - k) + 0.3, b.colors[Math.min(b.colors.length - 1, Math.floor(k * b.colors.length))]);
    }
  }

  private drawSprouts(): void {
    const random = dice(23);
    let side = 1;
    for (let y = this.h - 24 - random() * 30; y > BAR + 24; y -= 34 + random() * 30) {
      side = -side;
      const kind = 'abcd'[Math.floor(random() * 4)];
      sprite(this.ctx, `sprout_${kind}`, this.time * 5 + y, this.middle + side * (89 + random() * 5), y, false, side < 0);
    }
  }

  draw(sim: Sim, events: GameEvent[], dt: number, cheering: boolean): void {
    this.time += dt;
    for (const e of events) this.play(e, sim);
    this.moveEffects(dt);
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.shake > 0.02 && !this.calm) {
      const far = this.shake * this.shake * 5;
      ctx.translate(Math.round(Math.sin(this.time * 91) * far), Math.round(Math.cos(this.time * 77) * far));
    }
    this.lanes = sim.lanes;
    this.drawRoad(sim);
    this.drawMarks();
    if (sim.swap && !sim.over) this.drawArrows(sim.swap);
    this.drawWarning(sim);
    this.drawCrowd(sim, cheering);
    this.drawSpikes(sim);
    this.drawShots(sim);
    this.drawSprouts();
    this.drawEffects();
    this.scenery.weather(ctx, this.world, this.w, this.h, this.time);
    this.scenery.spores(ctx, this.w, this.h, this.time, this.look.spores, this.world === 'bridge' ? 34 : 20);
    if (sim.swap && !sim.over) this.drawSwapSign(sim.swap);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.scenery.fog(ctx, this.look.fog, this.w, BAR - 4, this.time);
    for (const w of this.words) {
      if (w.age > w.life * 0.8 && Math.floor(w.age * 30) % 2) continue;
      write(ctx, w.text, Math.max(24, Math.min(this.w - 24, w.x)), w.y, w.color, { font: w.font, line: INK });
    }
    if (this.flash > 0 && !this.calm) {
      ctx.fillStyle = 'rgb(255 244 210 / .4)';
      ctx.fillRect(0, 0, this.w, this.h);
    }
  }

  /** The title screen: the crew facing you, with the next level's world and boss behind them. */
  drawHome(dt: number): void {
    this.time += dt;
    const { ctx, scenery, time: t, w, h } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const lying = w > h * 1.1;
    const x = lying ? Math.round(w * 0.31) : this.middle;
    const floor = lying ? h - 12 : h - 128;
    scenery.backdrop(ctx, this.world, w, h, x, floor, t);
    // The logo goes behind the boss, so his crown pokes into it on short screens.
    sprite(ctx, 'logo', 0, x, (lying ? Math.max(0, Math.min(18, (h - 300) / 2)) : Math.max(20, Math.min(46, (h - 400) * 0.6 + 20))) + Math.round(Math.sin(t * 1.6) * 1.4));
    sprite(ctx, 'shroom_a', t * 5, x - 84, floor - 68);
    sprite(ctx, 'shroom_b', t * 5 + 3, x + 84, floor - 68);
    sprite(ctx, 'sprout_c', t * 5 + 1, x - 52, floor - 71);
    sprite(ctx, 'sprout_d', t * 5 + 5, x + 54, floor - 71);
    for (const [i, dx, dy] of [[0, -64, 62], [1, 66, 60], [2, -45, 57], [0, 47, 56], [1, -84, 56], [2, 88, 55]]) {
      scenery.shadow(ctx, x + dx + 2, floor - dy, 8, 3);
      sprite(ctx, `walker${i}`, t * 6 + dx, x + dx, floor - dy);
    }
    scenery.shadow(ctx, x + 3, floor - 48, 48, 9);
    sprite(ctx, `${this.homeBoss}_l`, t * (this.homeBoss === 'queen' ? 7 : 4), x, floor - 48);
    for (const [i, dx, dy, flip] of [[0, -70, 16, 0], [1, 71, 16, 1], [2, -37, 9, 0], [3, 38, 9, 1], [4, 0, 0, 0]]) {
      scenery.shadow(ctx, x + dx + 3, floor - dy, 14, 4);
      sprite(ctx, 'hero', t * 5 + i * 3, x + dx, floor - dy, false, flip === 1);
    }
    scenery.spores(ctx, w, h, t, this.world === 'bridge' ? ['#ffe7c0', '#ffb0d8', '#b4ff6a'] : this.look.spores);
  }
}
