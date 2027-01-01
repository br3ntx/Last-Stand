// The sprite sheet: loads it, draws from it, and writes with its letters.
import atlasUrl from './assets/atlas.png';
import atlas from './assets/atlas.json';

/** x, y, width, height on the sheet, then the point that gets placed: between the feet. */
type Frame = [number, number, number, number, number, number];
const frames = atlas.frames as unknown as Record<string, Frame[]>;
const fonts = atlas.fonts as unknown as Record<'big' | 'small', Record<string, number>>;
export type FontName = keyof typeof fonts;
export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  return [canvas, canvas.getContext('2d', { willReadFrequently: false })!];
}
export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

let sheet: CanvasImageSource;
/** The same sheet, washed out. Drawn for a moment when something gets hit. */
let hitSheet: CanvasImageSource;

export async function loadSprites(): Promise<void> {
  const image = await loadImage(atlasUrl);
  const [plain, a] = makeCanvas(image.width, image.height);
  a.drawImage(image, 0, 0);
  const [washed, b] = makeCanvas(image.width, image.height);
  const pixels = a.getImageData(0, 0, image.width, image.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    // Outlines stay dark, so the shape still reads.
    if (!d[i + 3] || d[i] + d[i + 1] + d[i + 2] < 150) continue;
    d[i] = d[i] * 0.25 + 191;
    d[i + 1] = d[i + 1] * 0.25 + 187;
    d[i + 2] = d[i + 2] * 0.25 + 176;
  }
  b.putImageData(pixels, 0, 0);
  sheet = plain;
  hitSheet = washed;
}

export const spriteSize = (name: string): { w: number; h: number; up: number } => {
  const [, , w, h, , up] = frames[name][0];
  return { w, h, up };
};

/** Draws a sprite with its feet at x, y. */
export function sprite(ctx: Ctx, name: string, frame: number, x: number, y: number, hit = false, flip = false): void {
  const list = frames[name];
  const [sx, sy, w, h, ox, oy] = list[((Math.floor(frame) % list.length) + list.length) % list.length];
  const from = hit ? hitSheet : sheet;
  const left = Math.round(x);
  const top = Math.round(y) - oy;
  if (!flip) {
    ctx.drawImage(from, sx, sy, w, h, left - ox, top, w, h);
    return;
  }
  ctx.save();
  ctx.translate(left, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(from, sx, sy, w, h, -ox, top, w, h);
  ctx.restore();
}

const words = new Map<string, HTMLCanvasElement>();

/** Writes pixel letters. `line` adds an outline in that color. Only capitals, numbers and + - . , % ! exist. */
export function write(ctx: Ctx, text: string, x: number, y: number, color: string, { font = 'big' as FontName, align = 'center', line = '' } = {}): void {
  const key = `${font}|${text}|${color}|${line}`;
  let word = words.get(key);
  if (!word) {
    if (words.size > 400) words.clear();
    const widths = fonts[font];
    const width = [...text].reduce((sum, ch) => sum + (widths[ch] ?? 0), 0);
    const [mask, m] = makeCanvas(width + 2, 14);
    let at = 1;
    for (const ch of text) {
      const f = frames[`${font}:${ch}`]?.[0];
      if (f && ch !== ' ') m.drawImage(sheet, f[0], f[1], f[2], f[3], at - f[4] + 1, 1 - f[5], f[2], f[3]);
      at += widths[ch] ?? 0;
    }
    const paint = (fill: string): HTMLCanvasElement => {
      const [c, p] = makeCanvas(mask.width, mask.height);
      p.drawImage(mask, 0, 0);
      p.globalCompositeOperation = 'source-in';
      p.fillStyle = fill;
      p.fillRect(0, 0, c.width, c.height);
      return c;
    };
    const [canvas, c] = makeCanvas(width + 4, 17);
    if (line) {
      const dark = paint(line);
      for (let dx = 0; dx < 3; dx++) for (let dy = 0; dy < 4; dy++) c.drawImage(dark, dx, dy);
    }
    c.drawImage(paint(color), 1, 1);
    word = canvas;
    words.set(key, word);
  }
  const left = align === 'center' ? x - word.width / 2 : align === 'right' ? x - word.width : x;
  ctx.drawImage(word, Math.round(left), Math.round(y) - 4);
}
