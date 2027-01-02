// The recipes for every sound effect. Each one is drawn as a wave the first time it is needed, then replayed.
import type { BossId } from './levels.ts';

const RATE = 32000;

/** A pitched layer. `from` and `to` are in hertz, times in seconds. */
interface Tone {
  wave: 'sine' | 'triangle' | 'saw' | 'pulse';
  from: number;
  to?: number;
  length: number;
  volume: number;
  at?: number;
  /** Time to reach full volume. */
  attack?: number;
  /** Part of the length that stays at full volume before fading, 0 to 1. */
  hold?: number;
  /** For pulse: how much of the wave is "on". */
  duty?: number;
  /** Wobble: [times per second, depth as a share of the pitch]. */
  wobble?: [number, number];
  /** Growl: [times per second, depth 0 to 1] of the volume. */
  growl?: [number, number];
  /** Rings like metal or a robot: [pitch times the note, depth]. */
  ring?: [number, number];
}
/** A hissing layer. */
interface Hiss {
  wave: 'noise';
  type: 'low' | 'band' | 'high';
  from: number;
  to?: number;
  length: number;
  volume: number;
  at?: number;
  attack?: number;
  hold?: number;
  /** Narrower when higher. */
  focus?: number;
  /** Holds each bit of noise for this many samples, for a crunchy old console sound. */
  crunch?: number;
  growl?: [number, number];
}
export type Layer = Tone | Hiss;

/** Mixes the layers into one short recording. */
export function render(layers: Layer[], drive = 1): AudioBuffer {
  const seconds = Math.max(...layers.map((l) => (l.at ?? 0) + l.length));
  const buffer = new AudioBuffer({ length: Math.ceil(seconds * RATE), sampleRate: RATE });
  const data = buffer.getChannelData(0);
  for (const l of layers) {
    const first = Math.floor((l.at ?? 0) * RATE);
    const count = Math.floor(l.length * RATE);
    const attack = Math.max(0.001, l.attack ?? 0.002);
    const hold = (l.hold ?? 0) * l.length;
    const slide = Math.log((l.to ?? l.from) / l.from);
    let phase = 0;
    let low = 0;
    let band = 0;
    let grain = 0;
    for (let i = 0; i < count; i++) {
      const t = i / RATE;
      const part = t / l.length;
      let f = l.from * Math.exp(slide * part);
      let v: number;
      if (l.wave === 'noise') {
        if (i % (l.crunch ?? 1) === 0) grain = Math.random() * 2 - 1;
        const cut = 2 * Math.sin(Math.PI * Math.min(0.16, f / RATE));
        const high = grain - low - (1 / (l.focus ?? 1)) * band;
        band += cut * high;
        low += cut * band;
        v = l.type === 'low' ? low : l.type === 'band' ? band : high;
      } else {
        if (l.wobble) f *= 1 + Math.sin(2 * Math.PI * l.wobble[0] * t) * l.wobble[1];
        phase += f / RATE;
        const p = phase % 1;
        if (l.wave === 'sine') v = Math.sin(2 * Math.PI * p);
        else if (l.wave === 'triangle') v = 1 - 4 * Math.abs(p - 0.5);
        else {
          // Rounds off the sharp corners, which would whistle otherwise.
          const soft = f / RATE;
          const edge = (q: number) => (q < soft ? 2 * (q / soft) - (q / soft) ** 2 - 1 : q > 1 - soft ? ((q - 1) / soft) ** 2 + 2 * ((q - 1) / soft) + 1 : 0);
          const duty = l.duty ?? 0.5;
          v = l.wave === 'saw' ? 2 * p - 1 - edge(p) : (p < duty ? 1 : -1) + edge(p) - edge((p + 1 - duty) % 1);
        }
        if (l.ring) v *= 1 - l.ring[1] + l.ring[1] * Math.sin(2 * Math.PI * phase * l.ring[0]);
      }
      if (l.growl) v *= 1 - l.growl[1] * (0.5 + 0.5 * Math.sin(2 * Math.PI * l.growl[0] * t));
      const fade = t < hold ? 1 : Math.exp((-5 * (t - hold)) / (l.length - hold));
      const end = Math.min(1, (l.length - t) / 0.006);
      if (first + i < data.length) data[first + i] += v * l.volume * Math.min(1, t / attack) * fade * end;
    }
  }
  if (drive > 1) for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i] * drive) / Math.tanh(drive);
  return buffer;
}

const notes = (wave: 'pulse' | 'triangle', list: number[], gap: number, length: number, volume: number, duty = 0.25): Layer[] =>
  list.map((from, i) => ({ wave, from, at: i * gap, length, volume, duty, hold: 0.15 }));

/** Small differences, so a sound that plays a lot never repeats exactly. */
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** What each boss sounds like when he shows up. */
const ROARS: Record<BossId, Layer[]> = {
  // A fat, proud toad.
  king: [
    { wave: 'saw', from: 92, to: 52, length: 1.2, volume: 0.5, attack: 0.05, hold: 0.45, growl: [31, 0.7] },
    { wave: 'noise', type: 'band', from: 520, to: 260, length: 1.2, volume: 0.5, attack: 0.05, hold: 0.4, focus: 2, growl: [31, 0.6] },
  ],
  // A wobbling bubble.
  jelly: [
    { wave: 'triangle', from: 150, to: 84, length: 1.25, volume: 0.7, attack: 0.04, hold: 0.5, wobble: [9, 0.22] },
    { wave: 'pulse', duty: 0.3, from: 301, to: 168, length: 1.1, volume: 0.13, attack: 0.04, hold: 0.4, wobble: [9, 0.22] },
    { wave: 'sine', from: 420, to: 1100, at: 0.9, length: 0.14, volume: 0.25 },
  ],
  // Dry spines shaking.
  cactus: [
    { wave: 'saw', from: 128, to: 88, length: 1, volume: 0.36, attack: 0.03, hold: 0.45, growl: [44, 0.85] },
    { wave: 'noise', type: 'high', from: 4200, length: 1.3, volume: 0.24, attack: 0.02, hold: 0.6, growl: [19, 1] },
  ],
  // Something huge under the sand.
  worm: [
    { wave: 'sine', from: 62, to: 38, length: 1.6, volume: 0.9, attack: 0.15, hold: 0.5, wobble: [6, 0.08] },
    { wave: 'saw', from: 74, to: 130, length: 1.3, volume: 0.3, attack: 0.3, hold: 0.5, growl: [22, 0.8] },
    { wave: 'noise', type: 'low', from: 380, to: 1500, length: 1.5, volume: 0.4, attack: 0.25, hold: 0.5, crunch: 3 },
  ],
  // A mountain roar.
  yeti: [
    { wave: 'saw', from: 110, to: 66, length: 1.4, volume: 0.42, attack: 0.08, hold: 0.5, wobble: [5, 0.05], growl: [38, 0.6] },
    { wave: 'noise', type: 'band', from: 900, to: 420, length: 1.4, volume: 0.65, attack: 0.08, hold: 0.45, focus: 1.6 },
  ],
  // Ice ringing, then a cold breath.
  queen: [
    { wave: 'sine', from: 1480, length: 1.3, volume: 0.2, ring: [2.76, 0.4] },
    { wave: 'sine', from: 1109, length: 1.3, volume: 0.2, at: 0.1, ring: [2.76, 0.4] },
    { wave: 'sine', from: 740, length: 1.4, volume: 0.22, at: 0.2, ring: [2.76, 0.4] },
    { wave: 'triangle', from: 185, to: 92, length: 1.3, volume: 0.5, at: 0.1, attack: 0.1, hold: 0.4 },
    { wave: 'noise', type: 'band', from: 2600, to: 900, length: 1.5, volume: 0.3, attack: 0.3, hold: 0.3, focus: 2 },
  ],
  // A bass drop.
  dj: [
    { wave: 'pulse', duty: 0.5, from: 55, length: 1.3, volume: 0.45, attack: 0.02, hold: 0.75, growl: [7, 0.95] },
    { wave: 'saw', from: 110, to: 55, length: 1.3, volume: 0.3, attack: 0.02, hold: 0.7, growl: [14, 0.9] },
    { wave: 'noise', type: 'band', from: 700, to: 2400, length: 0.5, volume: 0.35, focus: 4, attack: 0.05, growl: [22, 0.7] },
  ],
  // Gears, then a siren.
  mecha: [
    { wave: 'pulse', duty: 0.25, from: 70, to: 58, length: 1.5, volume: 0.4, attack: 0.03, hold: 0.6, ring: [3.41, 0.8] },
    { wave: 'pulse', duty: 0.5, from: 440, length: 0.34, volume: 0.13, at: 0.25, hold: 0.8 },
    { wave: 'pulse', duty: 0.5, from: 330, length: 0.34, volume: 0.13, at: 0.6, hold: 0.8 },
    { wave: 'pulse', duty: 0.5, from: 440, length: 0.34, volume: 0.13, at: 0.95, hold: 0.8 },
    { wave: 'noise', type: 'band', from: 2200, to: 300, length: 0.5, volume: 0.5, crunch: 5 },
  ],
};
const RUMBLE: Layer[] = [
  { wave: 'sine', from: 72, to: 36, length: 1.3, volume: 0.6, hold: 0.2 },
  { wave: 'noise', type: 'low', from: 500, to: 90, length: 1.2, volume: 0.5, crunch: 4 },
];

/** Each recipe is [how many versions to make, how to make one]. */
const RECIPES = {
  // ---- menus
  click: [1, () => render([{ wave: 'pulse', duty: 0.25, from: 660, length: 0.03, volume: 0.4 }, { wave: 'pulse', duty: 0.25, from: 990, at: 0.03, length: 0.06, volume: 0.4 }])],
  back: [1, () => render([{ wave: 'pulse', duty: 0.25, from: 740, length: 0.03, volume: 0.4 }, { wave: 'pulse', duty: 0.25, from: 494, at: 0.03, length: 0.06, volume: 0.4 }])],
  start: [1, () => render([...notes('pulse', [392, 523, 659, 784], 0.055, 0.1, 0.3), { wave: 'pulse', duty: 0.25, from: 1047, at: 0.22, length: 0.3, volume: 0.32, hold: 0.3, wobble: [7, 0.01] }])],
  buy: [1, () => render([
    { wave: 'noise', type: 'high', from: 5000, length: 0.05, volume: 0.25 },
    ...notes('pulse', [523, 659, 784, 1047, 1319], 0.045, 0.09, 0.28),
    { wave: 'triangle', from: 1568, at: 0.225, length: 0.35, volume: 0.4, hold: 0.2 },
    { wave: 'pulse', duty: 0.125, from: 262, to: 1047, length: 0.25, volume: 0.1 },
  ])],
  denied: [1, () => render([{ wave: 'pulse', duty: 0.5, from: 156, length: 0.09, volume: 0.35, hold: 0.5 }, { wave: 'pulse', duty: 0.5, from: 117, at: 0.11, length: 0.16, volume: 0.35, hold: 0.5 }])],

  // ---- shooting. Plays all the time, so it is short and soft.
  shot: [4, () => render([
    { wave: 'pulse', duty: 0.25, from: 900 * vary(0.06), to: 210, length: 0.065, volume: 0.3 },
    { wave: 'noise', type: 'band', from: 3200, to: 900, length: 0.04, volume: 0.28 },
    { wave: 'sine', from: 210, to: 80, length: 0.06, volume: 0.4 },
  ])],
  bigShot: [4, () => render([
    { wave: 'pulse', duty: 0.4, from: 620 * vary(0.06), to: 110, length: 0.09, volume: 0.3 },
    { wave: 'noise', type: 'band', from: 2400, to: 500, length: 0.06, volume: 0.4, crunch: 2 },
    { wave: 'sine', from: 190, to: 55, length: 0.1, volume: 0.6 },
  ], 1.5)],
  plasma: [4, () => render([
    { wave: 'saw', from: 1250 * vary(0.06), to: 130, length: 0.11, volume: 0.22, ring: [1.5, 0.5] },
    { wave: 'noise', type: 'band', from: 4200, to: 700, length: 0.06, volume: 0.3 },
    { wave: 'sine', from: 230, to: 48, length: 0.12, volume: 0.65 },
  ], 1.6)],

  // ---- hitting things
  tank: [3, () => {
    const f = 1150 * vary(0.03);
    return render([
      { wave: 'sine', from: f, length: 0.13, volume: 0.32 },
      { wave: 'sine', from: f * 2.41, length: 0.07, volume: 0.2 },
      { wave: 'sine', from: f * 3.9, length: 0.035, volume: 0.14 },
      { wave: 'noise', type: 'high', from: 4500, length: 0.012, volume: 0.3 },
    ]);
  }],
  hit: [4, () => render([
    { wave: 'noise', type: 'band', from: 1500 * vary(0.2), to: 420, length: 0.055, volume: 0.8, focus: 1.5, crunch: 2 },
    { wave: 'sine', from: 240 * vary(0.1), to: 120, length: 0.05, volume: 0.35 },
  ])],
  walker: [4, () => render([
    // A wet pop.
    { wave: 'sine', from: 210 * vary(0.12), to: 620, length: 0.055, volume: 0.6 },
    { wave: 'noise', type: 'low', from: 2400, to: 300, at: 0.03, length: 0.15, volume: 0.6, crunch: 3 },
    { wave: 'sine', from: 320, to: 70, at: 0.03, length: 0.14, volume: 0.6 },
  ], 1.3)],
  runner: [3, () => render([
    { wave: 'pulse', duty: 0.3, from: 520 * vary(0.1), to: 1250, length: 0.06, volume: 0.2 },
    { wave: 'noise', type: 'band', from: 3000, to: 800, at: 0.03, length: 0.11, volume: 0.7, crunch: 2 },
    { wave: 'sine', from: 480, to: 130, at: 0.03, length: 0.1, volume: 0.5 },
  ])],
  toadstool: [2, () => render([
    { wave: 'saw', from: 190 * vary(0.08), to: 55, length: 0.45, volume: 0.35, growl: [27, 0.6] },
    { wave: 'noise', type: 'low', from: 1800, to: 120, length: 0.55, volume: 0.9, crunch: 4 },
    { wave: 'sine', from: 140, to: 34, length: 0.5, volume: 0.9 },
  ], 1.6)],
  puffball: [3, () => render([
    // A squeak, then a dusty bang.
    { wave: 'pulse', duty: 0.3, from: 700 * vary(0.08), to: 1500, length: 0.05, volume: 0.22 },
    { wave: 'noise', type: 'low', from: 3400, to: 200, at: 0.03, length: 0.42, volume: 1, crunch: 3 },
    { wave: 'sine', from: 230 * vary(0.08), to: 44, at: 0.03, length: 0.36, volume: 1 },
    { wave: 'noise', type: 'high', from: 4200, at: 0.06, length: 0.4, volume: 0.2, hold: 0.2 },
  ], 1.6)],
  hugger: [2, () => render([
    // Suction cups letting go.
    { wave: 'sine', from: 380 * vary(0.1), to: 1100, length: 0.05, volume: 0.5 },
    { wave: 'sine', from: 300, to: 900, at: 0.06, length: 0.05, volume: 0.5 },
    { wave: 'noise', type: 'low', from: 2200, to: 260, at: 0.1, length: 0.2, volume: 0.7, crunch: 3 },
    { wave: 'sine', from: 420, to: 90, at: 0.1, length: 0.18, volume: 0.6 },
  ], 1.3)],
  shieldHit: [3, () => render([
    { wave: 'triangle', from: 720 * vary(0.04), to: 640, length: 0.07, volume: 0.5 },
    { wave: 'noise', type: 'band', from: 2600, length: 0.025, volume: 0.5, focus: 2 },
  ])],
  shieldBreak: [3, () => render([
    { wave: 'noise', type: 'high', from: 3000, length: 0.2, volume: 0.5, crunch: 2 },
    { wave: 'sine', from: 1900 * vary(0.1), length: 0.16, volume: 0.22, ring: [1.73, 0.5] },
    { wave: 'sine', from: 2700 * vary(0.1), length: 0.12, volume: 0.16, at: 0.03 },
    { wave: 'sine', from: 260, to: 90, length: 0.12, volume: 0.6 },
  ], 1.3)],
  spikes: [2, () => render([
    ...[0, 0.05, 0.1].map((at, i): Layer => ({ wave: 'noise', type: 'band', from: 4200 - i * 500, to: 900, at, length: 0.16, volume: 0.6, focus: 2 })),
    { wave: 'pulse', duty: 0.25, from: 1300 * vary(0.05), to: 260, length: 0.14, volume: 0.25 },
    { wave: 'sine', from: 240, to: 70, length: 0.16, volume: 0.7 },
  ], 1.3)],
  dig: [1, () => render([
    { wave: 'noise', type: 'low', from: 1600, to: 180, length: 0.9, volume: 1, crunch: 5, growl: [23, 0.7] },
    { wave: 'sine', from: 95, to: 38, length: 0.9, volume: 0.9, wobble: [11, 0.1] },
    { wave: 'noise', type: 'band', from: 2400, to: 700, length: 0.7, volume: 0.3, crunch: 3 },
  ], 1.4)],
  quake: [1, () => render([
    { wave: 'sine', from: 120, to: 24, length: 1.3, volume: 1.2, hold: 0.2 },
    { wave: 'noise', type: 'low', from: 1900, to: 70, length: 1.4, volume: 1.1, crunch: 5, growl: [17, 0.6] },
    { wave: 'noise', type: 'band', from: 3200, to: 900, at: 0.15, length: 0.8, volume: 0.35, crunch: 4, growl: [29, 0.9] },
  ], 1.8)],
  freeze: [1, () => render([
    ...[1480, 1976, 2637, 2960].map((from, i): Layer => ({ wave: 'sine', from, at: i * 0.06, length: 0.5, volume: 0.2, ring: [2.76, 0.4] })),
    { wave: 'noise', type: 'high', from: 5200, to: 2600, length: 0.6, volume: 0.25, attack: 0.1, hold: 0.2 },
  ])],
  beat: [1, () => render([
    { wave: 'sine', from: 150, to: 42, length: 0.22, volume: 1 },
    { wave: 'noise', type: 'high', from: 6000, at: 0.16, length: 0.06, volume: 0.3 },
  ], 1.3)],
  speakers: [1, () => render([
    ...[0, 0.12, 0.24].map((at): Layer => ({ wave: 'sine', from: 170, to: 45, at, length: 0.16, volume: 1 })),
    { wave: 'saw', from: 110, to: 440, at: 0.3, length: 0.35, volume: 0.25, hold: 0.5, growl: [18, 0.8] },
  ], 1.4)],
  powerUp: [1, () => render([
    { wave: 'saw', from: 90, to: 900, length: 0.6, volume: 0.22, hold: 0.6, wobble: [30, 0.06] },
    { wave: 'noise', type: 'high', from: 3800, length: 0.55, volume: 0.35, crunch: 3, growl: [41, 1] },
    { wave: 'pulse', duty: 0.25, from: 1175, at: 0.5, length: 0.2, volume: 0.25 },
  ], 1.3)],
  sprout: [1, () => render([
    // Three pops out of the ground, each higher.
    ...[0, 0.1, 0.2].flatMap((at, i): Layer[] => [
      { wave: 'sine', from: 170 + i * 60, to: 480 + i * 120, at, length: 0.12, volume: 0.6 },
      { wave: 'noise', type: 'low', from: 1300, to: 300, at, length: 0.14, volume: 0.6, crunch: 3 },
    ]),
  ], 1.2)],
  heal: [1, () => render([
    { wave: 'triangle', from: 880, length: 0.14, volume: 0.35, hold: 0.2 },
    { wave: 'triangle', from: 1319, at: 0.08, length: 0.2, volume: 0.35, hold: 0.2 },
  ])],
  squash: [2, () => render([
    { wave: 'sine', from: 420 * vary(0.08), to: 75, length: 0.26, volume: 0.9 },
    { wave: 'noise', type: 'low', from: 2600, to: 220, length: 0.3, volume: 0.9, crunch: 4 },
    { wave: 'pulse', duty: 0.25, from: 1319, to: 440, length: 0.2, volume: 0.14 },
  ], 1.4)],
  bubbles: [1, () => render([0, 0.07, 0.15, 0.22, 0.3].map((at, i): Layer => ({ wave: 'sine', from: 260 + ((i * 137) % 220), to: 900 + ((i * 211) % 400), at, length: 0.11, volume: 0.5 })))],
  pop: [3, () => render([
    { wave: 'sine', from: 520 * vary(0.1), to: 1900, length: 0.05, volume: 0.7 },
    { wave: 'noise', type: 'high', from: 2600, at: 0.03, length: 0.09, volume: 0.45 },
    { wave: 'triangle', from: 1568, at: 0.07, length: 0.16, volume: 0.3 },
  ])],
  swapWarning: [1, () => render([
    // Two notes, like a level crossing.
    { wave: 'pulse', duty: 0.25, from: 784, length: 0.13, volume: 0.3, hold: 0.6 },
    { wave: 'pulse', duty: 0.25, from: 587, at: 0.15, length: 0.18, volume: 0.3, hold: 0.5 },
  ])],
  swap: [1, () => render([
    // The wall sinking, then wheels and a rush of air.
    { wave: 'noise', type: 'low', from: 700, to: 160, length: 0.3, volume: 0.9, crunch: 4 },
    { wave: 'saw', from: 95, to: 55, length: 0.25, volume: 0.3 },
    { wave: 'noise', type: 'band', from: 500, to: 2600, at: 0.1, length: 1, volume: 0.6, attack: 0.35, hold: 0.45, focus: 2 },
    { wave: 'sine', from: 180, to: 520, at: 0.1, length: 0.9, volume: 0.25, attack: 0.2, hold: 0.5 },
  ], 1.3)],
  swapDone: [1, () => render([
    { wave: 'sine', from: 170, to: 62, length: 0.2, volume: 1 },
    { wave: 'noise', type: 'low', from: 1900, to: 240, length: 0.14, volume: 0.8, crunch: 3 },
    { wave: 'sine', from: 940, length: 0.12, volume: 0.16, ring: [2.41, 0.5] },
  ], 1.4)],
  hug: [1, () => render([
    { wave: 'noise', type: 'low', from: 900, to: 300, length: 0.1, volume: 0.8 },
    { wave: 'sine', from: 180, to: 420, length: 0.12, volume: 0.6, wobble: [26, 0.12] },
    { wave: 'sine', from: 240, to: 560, at: 0.1, length: 0.12, volume: 0.5, wobble: [26, 0.12] },
  ])],
  pump: [2, () => render([
    { wave: 'noise', type: 'band', from: 900, to: 2200, length: 0.16, volume: 0.45, attack: 0.05, hold: 0.4, focus: 2 },
    { wave: 'sine', from: 240 * vary(0.03), to: 380, length: 0.15, volume: 0.45, hold: 0.4 },
  ])],
  coin: [1, () => render([
    // Tuned to C. sound.ts shifts it to fit the song.
    { wave: 'pulse', duty: 0.25, from: 1046.5, length: 0.05, volume: 0.24, hold: 0.5 },
    { wave: 'pulse', duty: 0.25, from: 1568, at: 0.05, length: 0.2, volume: 0.24 },
    { wave: 'sine', from: 3136, at: 0.05, length: 0.12, volume: 0.1 },
  ])],
  lost: [3, () => render([
    // A little yelp and a cracked visor.
    { wave: 'pulse', duty: 0.3, from: 760 * vary(0.08), to: 190, length: 0.24, volume: 0.3, hold: 0.25, wobble: [24, 0.07] },
    { wave: 'noise', type: 'high', from: 3600, length: 0.09, volume: 0.45, crunch: 2 },
    { wave: 'sine', from: 2900 * vary(0.1), length: 0.07, volume: 0.16, at: 0.015 },
  ])],

  // ---- tanks bursting
  burst: [3, () => render([
    { wave: 'sine', from: 165, to: 34, length: 0.55, volume: 1 },
    { wave: 'noise', type: 'low', from: 3800, to: 160, length: 0.5, volume: 0.8, crunch: 3 },
    { wave: 'sine', from: 620 * vary(0.06), length: 0.4, volume: 0.2, ring: [2.41, 0.6] },
    { wave: 'sine', from: 1490 * vary(0.06), length: 0.25, volume: 0.12 },
    // The air rushing out.
    { wave: 'noise', type: 'band', from: 6400, to: 2400, at: 0.05, length: 0.75, volume: 0.28, attack: 0.03, hold: 0.25, focus: 1.4 },
  ], 1.5)],
  rescue: [1, () => render([
    ...notes('pulse', [784, 1047, 1319], 0.07, 0.13, 0.26),
    { wave: 'triangle', from: 1568, at: 0.21, length: 0.26, volume: 0.4, hold: 0.2 },
  ])],
  gun: [1, () => render([
    { wave: 'saw', from: 130, to: 1046, length: 0.36, volume: 0.16, hold: 0.7 },
    ...notes('pulse', [523, 659, 784, 1047, 784, 1047, 1319, 1568], 0.06, 0.12, 0.24),
    { wave: 'triangle', from: 2093, at: 0.48, length: 0.4, volume: 0.35, hold: 0.2, wobble: [8, 0.012] },
  ])],
  wave: [1, () => render([
    { wave: 'pulse', duty: 0.5, from: 440, length: 0.2, volume: 0.2, hold: 0.7 },
    { wave: 'pulse', duty: 0.5, from: 587, at: 0.2, length: 0.42, volume: 0.22, hold: 0.55 },
    { wave: 'saw', from: 293, at: 0.2, length: 0.42, volume: 0.15, hold: 0.55 },
  ])],

  // ---- bosses
  windUp: [1, () => render([
    // Rises for exactly as long as the red circle shows.
    { wave: 'pulse', duty: 0.3, from: 170, to: 760, length: 1.02, volume: 0.28, attack: 0.05, hold: 0.95, wobble: [15, 0.05] },
    { wave: 'noise', type: 'band', from: 500, to: 3600, length: 1.02, volume: 0.35, attack: 0.5, hold: 0.95, focus: 3 },
  ])],
  slam: [3, () => render([
    { wave: 'sine', from: 150, to: 28, length: 0.6, volume: 1.1 },
    { wave: 'noise', type: 'low', from: 2600, to: 90, length: 0.5, volume: 1, crunch: 4 },
    { wave: 'noise', type: 'band', from: 1800, to: 500, at: 0.08, length: 0.5, volume: 0.25, crunch: 6, growl: [26, 0.9] },
  ], 1.8)],
  explode: [1, () => render([
    ...[0, 0.16, 0.31, 0.5, 0.72].flatMap((at, i): Layer[] => [
      { wave: 'noise', type: 'low', from: 2600 - i * 300, to: 130, at, length: 0.4 + i * 0.13, volume: 0.65 + i * 0.1, crunch: 3 + i },
      { wave: 'sine', from: 170 - i * 14, to: 32, at, length: 0.35 + i * 0.13, volume: 0.6 + i * 0.1 },
    ]),
    { wave: 'saw', from: 320, to: 30, length: 1.3, volume: 0.26, hold: 0.3, growl: [33, 0.6], wobble: [8, 0.06] },
    ...notes('pulse', [1047, 1319, 1568, 2093], 0.07, 0.14, 0.13).map((l) => ({ ...l, at: l.at! + 0.85 })),
  ], 1.5)],
  ...(Object.fromEntries(
    Object.entries(ROARS).map(([who, layers]) => [`roar-${who}`, [1, () => render([...layers, ...RUMBLE], 1.5)]]),
  ) as Record<`roar-${BossId}`, [number, () => AudioBuffer]>),
} satisfies Record<string, unknown>;

export type EffectName = keyof typeof RECIPES;
export const EFFECTS = Object.keys(RECIPES) as EffectName[];

const made = new Map<EffectName, AudioBuffer[]>();
/** One version of an effect, making them all the first time. */
export function effect(name: EffectName): AudioBuffer {
  let list = made.get(name);
  if (!list) {
    const [count, make] = RECIPES[name] as [number, () => AudioBuffer];
    made.set(name, (list = Array.from({ length: count }, make)));
  }
  return list[Math.floor(Math.random() * list.length)];
}
