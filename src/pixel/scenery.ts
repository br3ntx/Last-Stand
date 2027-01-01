// The parts of the picture that move by themselves: the ground beside the road, water, weather, fog and the title scenes.
import type { World } from '../levels.ts';
import farUrl from './assets/city-far.png';
import nearUrl from './assets/city-near.png';
import { loadImage, makeCanvas, sprite, type Ctx } from './sprites.ts';
import { LOOKS } from './worlds.ts';

export const TAU = Math.PI * 2;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);
/** An ordered pattern, used to blend two colors without adding new ones. */
export const dither = (x: number, y: number): number => BAYER[(y & 3) * 4 + (x & 3)];

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** A color as the single number that fits in an image buffer. */
const packed = (c: string): number => {
  const [r, g, b] = hex(c);
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
};
/** Random numbers that come out the same every time. */
export function dice(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Soft noise that repeats every 64 by 128 pixels. */
const NOISE = (() => {
  const layer = (across: number, down: number, seed: number) => {
    const random = dice(seed);
    const grid = Array.from({ length: across * down }, random);
    const at = (i: number, j: number) => grid[(j % down) * across + (i % across)];
    const ease = (t: number) => t * t * (3 - 2 * t);
    return (x: number, y: number) => {
      const fx = (x / 64) * across;
      const fy = (y / 128) * down;
      const [i, j] = [Math.floor(fx), Math.floor(fy)];
      const [u, v] = [ease(fx - i), ease(fy - j)];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  };
  const a = layer(7, 9, 31);
  const b = layer(15, 19, 47);
  return Float32Array.from({ length: 64 * 128 }, (_, i) => a(i & 63, i >> 6) * 0.6 + b(i & 63, i >> 6) * 0.4);
})();
const noise = (x: number, y: number): number => NOISE[((y & 127) << 6) | (x & 63)];
/** Thin bright lines that wander, like light on water. 0 to 1. */
function ripple(x: number, y: number, shift: number): number {
  const v = Math.max(0, 1 - Math.abs(noise(x, y - shift) - noise(x + 23, y + shift + 40)) * 3.4);
  return v * v;
}

const SEA = ['#0f4fa8', '#1566c4', '#1c84dc', '#33a8ee', '#7fd6fb', '#dff8ff'].map(packed);
const DUSK = ['#3a1f78', '#54288c', '#7f3a9c', '#c4559a', '#ff9a80', '#ffe7a8'].map(packed);

export class Scenery {
  readonly roads: Record<World, CanvasImageSource & { height: number }>;
  private scenes: Record<World, HTMLImageElement>;
  private grounds: Partial<Record<World, HTMLImageElement>>;
  private far: HTMLImageElement;
  private near: HTMLImageElement;
  private water: HTMLCanvasElement;
  private waterCtx: Ctx;
  private pixels: ImageData | null = null;
  private waterStep = -1;
  private mists = new Map<string, HTMLCanvasElement[]>();
  private glows = new Map<string, HTMLCanvasElement>();
  private shadows = new Map<string, HTMLCanvasElement>();

  private constructor(roads: Record<World, HTMLImageElement>, scenes: Record<World, HTMLImageElement>, grounds: Partial<Record<World, HTMLImageElement>>, far: HTMLImageElement, near: HTMLImageElement) {
    this.scenes = scenes;
    this.grounds = grounds;
    this.far = far;
    this.near = near;
    [this.water, this.waterCtx] = makeCanvas(1, 1);
    const { bridge } = roads;
    const [canvas, ctx] = makeCanvas(bridge.width, bridge.height);
    ctx.drawImage(bridge, 0, 0);
    // Shadows of the cables above.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgb(40 24 90 / .2)';
    for (let y = 0; y < bridge.height; y++) {
      for (let x = -((y * 1.8) % 240); x < bridge.width; x += 240) {
        ctx.fillRect(Math.round(x), y, 9, 1);
        ctx.fillRect(Math.round(x) + 20, y, 3, 1);
      }
    }
    this.roads = { ...roads, bridge: canvas };
  }
  static async load(): Promise<Scenery> {
    const names = Object.keys(LOOKS) as World[];
    const all = async (pick: (w: World) => string | undefined) => {
      const list = await Promise.all(names.map(async (w) => [w, pick(w) ? await loadImage(pick(w)!) : undefined] as const));
      return Object.fromEntries(list) as Record<World, HTMLImageElement>;
    };
    const [roads, scenes, grounds, far, near] = await Promise.all([all((w) => LOOKS[w].road), all((w) => LOOKS[w].scene), all((w) => LOOKS[w].ground), loadImage(farUrl), loadImage(nearUrl)]);
    return new Scenery(roads, scenes, grounds, far, near);
  }

  /** Sixteen frames of drifting fog in one color. */
  private mist(color: string): HTMLCanvasElement[] {
    let frames = this.mists.get(color);
    if (frames) return frames;
    const [r, g, b] = hex(color);
    frames = Array.from({ length: 16 }, (_, f) => {
      const [c, m] = makeCanvas(64, 76);
      const image = m.createImageData(64, 76);
      for (let y = 0; y < 76; y++) {
        for (let x = 0; x < 64; x++) {
          const v = (1 - y / 76) * 1.15 + (noise(x, y + f * 8) - 0.5) * 0.9 - 0.42;
          image.data.set([r, g, b, Math.max(0, Math.min(0.75, Math.floor(v * 4 + dither(x, y)) / 4)) * 255], (y * 64 + x) * 4);
        }
      }
      m.putImageData(image, 0, 0);
      return c;
    });
    this.mists.set(color, frames);
    return frames;
  }

  private tile(ctx: Ctx, image: HTMLImageElement, w: number, h: number, shift: number): void {
    for (let y = (Math.round(shift) % image.height) - image.height; y < h; y += image.height) {
      for (let x = 0; x < w; x += image.width) ctx.drawImage(image, x, y);
    }
  }

  /** Everything under and beside the road. */
  ground(ctx: Ctx, world: World, w: number, h: number, middle: number, time: number): void {
    const image = this.grounds[world];
    if (image) this.tile(ctx, image, w, h, 0);
    else if (world === 'bridge') this.sea(ctx, w, h, middle, time);
    else {
      // A glass road high above the city, which slides by below.
      ctx.fillStyle = '#0d0728';
      ctx.fillRect(0, 0, w, h);
      this.tile(ctx, this.far, w, h, time * 14);
      this.tile(ctx, this.near, w, h, time * 30);
    }
  }

  private paintWater(w: number, h: number, step: number, color: (x: number, y: number) => number): HTMLCanvasElement {
    if (this.water.width !== w || this.water.height !== h || !this.pixels) {
      this.water.width = w;
      this.water.height = h;
      this.pixels = this.waterCtx.createImageData(w, h);
      this.waterStep = -1;
    }
    if (step !== this.waterStep) {
      this.waterStep = step;
      const out = new Uint32Array(this.pixels.data.buffer);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = color(x, y);
      this.waterCtx.putImageData(this.pixels, 0, 0);
    }
    return this.water;
  }

  /** The sea on both sides of the bridge. `middle` is where the road is. */
  private sea(ctx: Ctx, w: number, h: number, middle: number, time: number): void {
    const step = Math.floor(time * 14);
    const [left, right] = [middle - 91, middle + 91];
    const water = this.paintWater(w, h, step, (x, y) => (x > left && x < right ? 0 : SEA[Math.min(5, Math.floor(ripple(x, y, step) * (x > left - 12 && x < right + 12 ? 5.4 : 4.1)))]));
    ctx.drawImage(water, 0, 0);
  }

  /** Fog at the far end, where the zombies come from. */
  fog(ctx: Ctx, color: string, w: number, top: number, time: number): void {
    const frames = this.mist(color);
    const frame = frames[Math.floor(time * 9) % frames.length];
    for (let x = 0; x < w; x += 64) ctx.drawImage(frame, x, top);
  }

  spores(ctx: Ctx, w: number, h: number, time: number, colors = ['#ffe7ff', '#d9a8ff', '#b4ff6a'], count = 34): void {
    const random = dice(77);
    for (let i = 0; i < count; i++) {
      const [x, y, p, speed] = [random() * w, random() * h, random() * TAU, 6 + random() * 16];
      if (Math.sin(time * 1.7 + p * 3) < -0.5) continue;
      ctx.fillStyle = colors[i % colors.length];
      const size = i % 7 ? 1 : 2;
      ctx.fillRect(Math.round(x + Math.sin(time * 0.9 + p) * 6), Math.round((((y + (i % 3 ? -1 : 0.6) * time * speed) % h) + h) % h), size, size);
    }
  }

  /** Blowing sand, falling snow, or sparks racing up. */
  weather(ctx: Ctx, world: World, w: number, h: number, time: number): void {
    const random = dice(41);
    const count = Math.round((w * h) / (world === 'snow' ? 1100 : 4200));
    if (world === 'bridge') return;
    for (let i = 0; i < count; i++) {
      const [a, b, c] = [random(), random(), random()];
      if (world === 'snow') {
        const size = c > 0.82 ? 2 : 1;
        const y = (b * (h + 20) + time * (26 + c * 34)) % (h + 20);
        const x = (a * w + Math.sin(time * 1.1 + c * 20) * 7 + time * 9) % w;
        ctx.fillStyle = c > 0.35 ? '#ffffff' : '#c8dcf8';
        ctx.fillRect(Math.round(x), Math.round(y) - 10, size, size);
      } else if (world === 'desert') {
        const x = (a * (w + 60) + time * (70 + c * 90)) % (w + 60);
        ctx.fillStyle = c > 0.5 ? 'rgb(255 232 180 / .55)' : 'rgb(255 205 140 / .4)';
        ctx.fillRect(Math.round(x) - 50, Math.round(b * h + Math.sin(time * 2 + c * 9) * 3), 6 + Math.floor(c * 16), 1);
      } else {
        const y = h - ((b * (h + 40) + time * (60 + c * 130)) % (h + 40));
        ctx.fillStyle = ['#3df0e0', '#ff5fb8', '#8f5bff'][i % 3];
        ctx.fillRect(Math.round(a * w), Math.round(y), 1, 2 + Math.floor(c * 6));
      }
    }
  }

  /** A round patch of light, in steps instead of a smooth fade. */
  glow(ctx: Ctx, x: number, y: number, size: number, color: string, strength: number): void {
    const r = Math.round(size);
    const key = `${r}${color}`;
    let canvas = this.glows.get(key);
    if (!canvas) {
      let c: Ctx;
      [canvas, c] = makeCanvas(r * 2, r * 2);
      const image = c.createImageData(r * 2, r * 2);
      const [red, green, blue] = hex(color);
      for (let j = 0; j < r * 2; j++) {
        for (let i = 0; i < r * 2; i++) {
          const near = 1 - Math.hypot(i - r + 0.5, j - r + 0.5) / r;
          image.data.set([red, green, blue, Math.max(0, Math.min(1, Math.floor(near * 4 + dither(i, j) * 0.9) / 4)) * 255], (j * r * 2 + i) * 4);
        }
      }
      c.putImageData(image, 0, 0);
      this.glows.set(key, canvas);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, Math.min(1, strength));
    ctx.drawImage(canvas, Math.round(x) - r, Math.round(y) - r);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
    const key = `${rx},${ry}`;
    let canvas = this.shadows.get(key);
    if (!canvas) {
      let c: Ctx;
      [canvas, c] = makeCanvas(rx * 2 + 1, ry * 2 + 1);
      c.fillStyle = 'rgb(30 14 70 / .4)';
      for (let j = -ry; j <= ry; j++) {
        const half = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2));
        c.fillRect(rx - half, j + ry, half * 2 + 1, 1);
      }
      this.shadows.set(key, canvas);
    }
    ctx.drawImage(canvas, Math.round(x) - rx, Math.round(y) - ry);
  }

  /** Behind the crew on the title screen. `middle` is where the sun is, `floor` is the line they stand on. */
  backdrop(ctx: Ctx, world: World, w: number, h: number, middle: number, floor: number, time: number): void {
    const top = floor - 500;
    const scene = this.scenes[world];
    ctx.fillStyle = { bridge: '#20124f', desert: '#3a1450', snow: '#0b1440', neon: '#0d0728' }[world];
    ctx.fillRect(0, 0, w, h);
    for (let x = middle - 450 - 900; x < w; x += 900) if (x > -900) ctx.drawImage(scene, x, top);
    const random = dice(5);
    for (let i = 0; i < w / 4; i++) {
      const [x, y, p] = [random() * w, random() * (top + 290), random() * TAU];
      const light = Math.sin(time * 1.6 + p);
      if (light < -0.6) continue;
      ctx.fillStyle = light > 0.2 ? '#fff6d8' : '#b78bd8';
      ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
    if (world === 'snow') {
      this.weather(ctx, world, w, h, time);
      return;
    }
    if (world === 'neon') {
      // Windows going on and off.
      for (let i = 0; i < w / 5; i++) {
        const [x, y, p] = [random() * w, random() * 60, random() * 9];
        if (Math.floor(time * 0.7 + p) % 3) continue;
        ctx.fillStyle = ['#3df0e0', '#ff5fb8', '#fff27a'][i % 3];
        ctx.fillRect(Math.floor(x), Math.floor(top + 322 + y), 2, 2);
      }
      return;
    }
    for (let i = 0; i < Math.ceil(w / 90); i++) {
      const x = ((i * 97 + time * (2 + (i % 3))) % (w + 120)) - 100;
      sprite(ctx, `cloud${i % 4}`, 0, x, top + 296 + ((i * 37) % 58) - (world === 'desert' ? 50 : 0));
    }
    if (world !== 'bridge') return;
    const step = Math.floor(time * 10);
    const water = this.paintWater(w, 40, step, (x, y) => {
      const sun = Math.max(0, 1 - Math.abs(x - middle) / (20 + y * 0.9));
      return DUSK[Math.min(5, Math.floor(ripple(x, y * 3, step) * 3.1 + sun * 2.6))];
    });
    ctx.drawImage(water, 0, top + 390);
    // The railing and road cover the bottom of the sea.
    for (let x = middle - 450 - 900; x < w; x += 900) if (x > -900) ctx.drawImage(scene, 0, 416, 900, 254, x, top + 416, 900, 254);
  }
}
