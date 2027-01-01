// The parts of the picture that move by themselves: water, mist, spores and the title screen's sunset.
import deckUrl from './assets/deck.png';
import sunsetUrl from './assets/sunset.png';
import { loadImage, makeCanvas, sprite, type Ctx } from './sprites.ts';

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
  readonly deck: HTMLCanvasElement;
  private sunset: HTMLImageElement;
  private water: HTMLCanvasElement;
  private waterCtx: Ctx;
  private pixels: ImageData | null = null;
  private waterStep = -1;
  private mist: HTMLCanvasElement[];
  private glows = new Map<string, HTMLCanvasElement>();
  private shadows = new Map<string, HTMLCanvasElement>();

  private constructor(deck: HTMLImageElement, sunset: HTMLImageElement) {
    this.sunset = sunset;
    [this.water, this.waterCtx] = makeCanvas(1, 1);
    const [canvas, ctx] = makeCanvas(deck.width, deck.height);
    ctx.drawImage(deck, 0, 0);
    // Shadows of the cables above.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgb(40 24 90 / .2)';
    for (let y = 0; y < deck.height; y++) {
      for (let x = -((y * 1.8) % 240); x < deck.width; x += 240) {
        ctx.fillRect(Math.round(x), y, 9, 1);
        ctx.fillRect(Math.round(x) + 20, y, 3, 1);
      }
    }
    this.deck = canvas;
    this.mist = Array.from({ length: 16 }, (_, f) => {
      const [c, m] = makeCanvas(64, 76);
      const image = m.createImageData(64, 76);
      const [r, g, b] = hex('#8a4be0');
      for (let y = 0; y < 76; y++) {
        for (let x = 0; x < 64; x++) {
          const v = (1 - y / 76) * 1.15 + (noise(x, y + f * 8) - 0.5) * 0.9 - 0.42;
          image.data.set([r, g, b, Math.max(0, Math.min(0.75, Math.floor(v * 4 + dither(x, y)) / 4)) * 255], (y * 64 + x) * 4);
        }
      }
      m.putImageData(image, 0, 0);
      return c;
    });
  }
  static async load(): Promise<Scenery> {
    const [deck, sunset] = await Promise.all([loadImage(deckUrl), loadImage(sunsetUrl)]);
    return new Scenery(deck, sunset);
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
  sea(ctx: Ctx, w: number, h: number, middle: number, time: number): void {
    const step = Math.floor(time * 14);
    const [left, right] = [middle - 91, middle + 91];
    const water = this.paintWater(w, h, step, (x, y) => (x > left && x < right ? 0 : SEA[Math.min(5, Math.floor(ripple(x, y, step) * (x > left - 12 && x < right + 12 ? 5.4 : 4.1)))]));
    ctx.drawImage(water, 0, 0);
  }

  /** Purple fog at the far end, where the zombies come from. */
  fog(ctx: Ctx, w: number, top: number, time: number): void {
    const frame = this.mist[Math.floor(time * 9) % this.mist.length];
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

  /** A round patch of light, in steps instead of a smooth fade. */
  glow(ctx: Ctx, x: number, y: number, r: number, color: string, strength: number): void {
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

  /** The bridge at sunset. `middle` is where the sun is, `floor` is the line the crew stands on. */
  dusk(ctx: Ctx, w: number, h: number, middle: number, floor: number, time: number): void {
    const top = floor - 500;
    const seaAt = top + 390;
    const step = Math.floor(time * 10);
    const water = this.paintWater(w, 40, step, (x, y) => {
      const sun = Math.max(0, 1 - Math.abs(x - middle) / (20 + y * 0.9));
      return DUSK[Math.min(5, Math.floor(ripple(x, y * 3, step) * 3.1 + sun * 2.6))];
    });
    ctx.fillStyle = '#20124f';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(this.sunset, middle - 450, top);
    const random = dice(5);
    for (let i = 0; i < w / 4; i++) {
      const [x, y, p] = [random() * w, random() * (top + 290), random() * TAU];
      const light = Math.sin(time * 1.6 + p);
      if (light < -0.6) continue;
      ctx.fillStyle = light > 0.2 ? '#fff6d8' : '#b78bd8';
      ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
    for (let i = 0; i < Math.ceil(w / 90); i++) {
      const x = ((i * 97 + time * (2 + (i % 3))) % (w + 120)) - 100;
      sprite(ctx, `cloud${i % 4}`, 0, x, top + 296 + ((i * 37) % 58));
    }
    ctx.drawImage(water, 0, seaAt);
    // The railing and road cover the bottom of the sea.
    ctx.drawImage(this.sunset, 0, 416, 900, 254, middle - 450, top + 416, 900, 254);
  }
}
