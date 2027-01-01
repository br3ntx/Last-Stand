// Plays the songs in songs.ts with the browser's synthesizer, so there are no music files.
import { ARPS, BASSES, BEATS, SONGS, type LeadSound, type Song, type SongName } from './songs.ts';

// ------------------------------------------------------------ reading the notes

const STEPS = 16;
const LETTERS: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const CHORDS: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6] };

/** "a#" or "bb" to semitones above C. */
function pitchClass(name: string): number {
  return (LETTERS[name[0].toLowerCase()] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + 12) % 12;
}
/** "a4" to 69. */
function noteNumber(name: string): number {
  return pitchClass(name) + (Number(name.at(-1)) + 1) * 12;
}
const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** The chord's three notes, as semitones above C. */
function readChord(name: string): number[] {
  const [, root, kind] = /^([A-G][#b]?)(.*)$/.exec(name)!;
  return CHORDS[kind].map((n) => pitchClass(root) + n);
}

export type Drum = 'k' | 's' | 'h' | 'o' | 't' | 'crash';
type Voice = 'lead' | 'harmony' | 'arp' | 'bass' | 'pad';
export interface Note {
  /** Seconds from the start of the song. */
  at: number;
  voice: Voice | 'drum';
  /** MIDI note number. */
  note: number;
  length: number;
  drum?: Drum;
  /** 0 to 1, how hard it is played. */
  force: number;
}

/** Turns a written song into a list of timed notes. */
export function arrange(song: Song): { notes: Note[]; length: number } {
  const step = 60 / song.bpm / 4;
  const notes: Note[] = [];
  let bar = 0;
  song.order.forEach((section, index) => {
    const part = song.parts[section.part];
    const chords = part.chords.split(' ');
    const bars = section.bars ?? chords.length;
    for (let b = 0; b < bars; b++, bar++) {
      const start = bar * STEPS;
      const add = (at: number, voice: Note['voice'], note: number, length: number, force = 1, drum?: Drum) =>
        notes.push({ at: (start + at) * step, voice, note, length: length * step, force, drum });
      const halves = chords[b].split('+').map(readChord);
      const chordAt = (s: number) => halves[halves.length > 1 && s >= 8 ? 1 : 0];

      if (!section.quiet) {
        let at = 0;
        for (const word of part.tune[b].split(' ')) {
          const [name, held] = word.split(':');
          const length = Number(held);
          if (name !== '-') {
            const note = noteNumber(name) + 12 * (song.octave ?? 0);
            add(at, 'lead', note, length, at % 4 === 0 ? 1 : 0.88);
            if (section.harmony && length > 1) {
              // The closest note of the chord that sits a comfortable step below the tune.
              let under = note - 3;
              while (!chordAt(at).some((c) => c % 12 === under % 12)) under--;
              add(at, 'harmony', under, length, 0.9);
            }
          }
          at += length;
        }
        if (at !== STEPS) throw new Error(`Bar ${b + 1} of part ${section.part} has ${at} steps`);
      }
      if (section.arp) {
        [...ARPS[section.arp]].forEach((c, s) => {
          if (c === '.') return;
          const chord = chordAt(s);
          const low = chord[0] > 6 ? 48 : 60;
          add(s, 'arp', low + chord[Number(c) % 3] + 12 * Math.floor(Number(c) / 3), 1, s % 4 === 0 ? 1 : 0.75);
        });
      }
      if (section.bass) {
        const line = BASSES[section.bass];
        for (let s = 0; s < STEPS; s++) {
          const c = line[s];
          if (c === '-' || c === '.') continue;
          let length = 1;
          while (line[s + length] === '-') length++;
          const root = (chordAt(s)[0] > 7 ? 24 : 36) + chordAt(s)[0];
          add(s, 'bass', root + (c === '5' ? 7 : c === '8' ? 12 : 0), length, s % 8 === 0 ? 1 : 0.85);
        }
      }
      if (section.pad) {
        const size = STEPS / halves.length;
        halves.forEach((chord, h) => chord.forEach((n) => add(h * size, 'pad', (n > 8 ? 48 : 60) + n, size)));
      }
      if (section.beat) {
        const last = b === bars - 1 && !song.once;
        const beat: Partial<Record<Drum, string>> = { ...BEATS[section.beat] };
        // Roll into the next section.
        if (last) Object.assign(beat, { s: `${(beat.s ?? '................').slice(0, 8)}x.x.xxxx`, t: '........x..x..x.' });
        for (const [drum, line] of Object.entries(beat) as [Drum, string][]) {
          [...line].forEach((c, s) => {
            if (c === 'x') add(s, 'drum', 0, 1, drum === 'h' && s % 4 ? 0.55 : last && drum === 's' && s > 8 ? 0.5 + s / 32 : 1, drum);
          });
        }
        if (b === 0 && (index > 0 || song.once)) add(0, 'drum', 0, 1, 1, 'crash');
      }
    }
  });
  notes.sort((a, b) => a.at - b.at);
  return { notes, length: bar * STEPS * step };
}

// ------------------------------------------------------------ instruments

const RATE = 32000;
/** The drums are small recordings made once. */
function makeDrums(): Record<Drum, AudioBuffer> {
  const make = (seconds: number, wave: (t: number, noise: number) => number) => {
    const buffer = new AudioBuffer({ length: Math.ceil(seconds * RATE), sampleRate: RATE });
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / RATE;
      data[i] = wave(t, Math.random() * 2 - 1) * Math.min(1, (seconds - t) / 0.01);
    }
    return buffer;
  };
  /** A falling tone: how far through its wave it is after t seconds. */
  const fall = (from: number, to: number, speed: number) => (t: number) => 2 * Math.PI * (to * t + ((from - to) / speed) * (1 - Math.exp(-speed * t)));
  const kick = fall(190, 46, 32);
  const snare = fall(300, 175, 40);
  const tom = fall(230, 90, 14);
  let old = 0;
  const hiss = (noise: number) => {
    const out = noise - old;
    old = noise;
    return out * 0.6;
  };
  return {
    k: make(0.24, (t, n) => Math.tanh(1.7 * Math.sin(kick(t))) * Math.exp(-t * 15) + n * 0.25 * Math.exp(-t * 300)),
    s: make(0.2, (t, n) => Math.sin(snare(t)) * 0.55 * Math.exp(-t * 26) + (n * 0.35 + hiss(n) * 0.5) * Math.exp(-t * 20)),
    h: make(0.05, (t, n) => hiss(n) * Math.exp(-t * 85)),
    o: make(0.2, (t, n) => hiss(n) * Math.exp(-t * 17)),
    t: make(0.3, (t, n) => Math.sin(tom(t)) * Math.exp(-t * 11) + n * 0.12 * Math.exp(-t * 60)),
    crash: make(1.3, (t, n) => hiss(n) * (Math.exp(-t * 3.4) * 0.8 + Math.exp(-t * 30) * 0.4)),
  };
}
const DRUM_VOLUME: Record<Drum, number> = { k: 0.46, s: 0.3, h: 0.1, o: 0.11, t: 0.3, crash: 0.16 };

/** The square-ish wave of old game consoles. `duty` is how much of it is "on". */
function pulseWave(ctx: BaseAudioContext, duty: number): PeriodicWave {
  const size = 28;
  const real = new Float32Array(size);
  for (let n = 1; n < size; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) * Math.exp(-n * 0.03);
  return ctx.createPeriodicWave(real, new Float32Array(size));
}

/** How far ahead notes are handed to the browser, in seconds. */
const AHEAD = 0.3;
/** A plain wave, or one of the two console waves. */
type Shape = 'sine' | 'triangle' | 'sawtooth' | 'square' | 'thin' | 'wide';
/** [wave, how far out of tune in hundredths of a semitone, volume] */
type Mix = [Shape, number, number][];
const LEADS: Record<Exclude<LeadSound, 'bell'>, { waves: Mix; volume: number; attack: number; hold: number; bright: number }> = {
  square: { waves: [['wide', 0, 1]], volume: 0.25, attack: 0.006, hold: 0.62, bright: 5200 },
  brass: { waves: [['sawtooth', -5, 0.5], ['sawtooth', 6, 0.5], ['wide', 0, 0.5]], volume: 0.26, attack: 0.025, hold: 0.75, bright: 2600 },
  whistle: { waves: [['triangle', 0, 1], ['sine', 1200, 0.16]], volume: 0.2, attack: 0.03, hold: 0.85, bright: 6000 },
  saw: { waves: [['sawtooth', -9, 0.5], ['sawtooth', 9, 0.5], ['square', -1200, 0.2]], volume: 0.3, attack: 0.008, hold: 0.7, bright: 3600 },
};
/** The layers of a bell: pitch, volume and how slowly each one fades. */
const BELL = [[1, 0.2, 0.42], [2, 0.07, 0.26], [2.76, 0.05, 0.12], [5.4, 0.02, 0.05]];

interface Track {
  name: SongName;
  song: Song;
  notes: Note[];
  length: number;
  /** When its first note would have played. */
  start: number;
  next: number;
  loop: number;
  out: GainNode;
  /** Chords go through here, so the kick drum can push them down. */
  pumped: GainNode;
  echo: GainNode;
  /** Shared spots, so each note needs fewer parts. */
  spots: Record<'lead' | 'harmony' | 'left' | 'right' | 'pad', AudioNode>;
  buses: AudioNode[];
}

export class Music {
  private ctx: BaseAudioContext;
  private out: GainNode;
  private tone: BiquadFilterNode;
  private drums = makeDrums();
  private thin: PeriodicWave;
  private wide: PeriodicWave;
  private track: Track | null = null;
  private arranged = new Map<SongName, ReturnType<typeof arrange>>();
  /** Where each song was when it stopped, so it can carry on after a boss. */
  private places = new Map<SongName, number>();

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 20000;
    this.tone.Q.value = 0.3;
    this.out = ctx.createGain();
    this.tone.connect(this.out).connect(out);
    this.thin = pulseWave(ctx, 0.125);
    this.wide = pulseWave(ctx, 0.25);
  }

  get playing(): SongName | null {
    return this.track?.name ?? null;
  }
  /** The notes that always fit the current song: a major pentatonic scale. */
  get major(): number {
    return pitchClass(this.track?.song.major ?? 'c');
  }

  /** Switches to a song. Does nothing if it is already on. */
  play(name: SongName, { delay = 0.05, fade = 0.3, carryOn = false } = {}): void {
    if (this.track?.name === name) return;
    this.stop(fade);
    const { ctx } = this;
    const song = SONGS[name];
    let plan = this.arranged.get(name);
    if (!plan) this.arranged.set(name, (plan = arrange(song)));
    const out = ctx.createGain();
    const pumped = ctx.createGain();
    const echo = ctx.createGain();
    // Three steps of echo that bounces between the left and right.
    const step = 60 / song.bpm / 4;
    const left = ctx.createDelay(1);
    const right = ctx.createDelay(1);
    const again = ctx.createGain();
    const dull = ctx.createBiquadFilter();
    const sideL = ctx.createStereoPanner();
    const sideR = ctx.createStereoPanner();
    left.delayTime.value = step * 3;
    right.delayTime.value = step * 3;
    again.gain.value = 0.34;
    dull.type = 'lowpass';
    dull.frequency.value = 2600;
    sideL.pan.value = -0.6;
    sideR.pan.value = 0.6;
    echo.gain.value = 0.3;
    echo.connect(dull).connect(left).connect(sideL).connect(out);
    left.connect(right).connect(sideR).connect(out);
    right.connect(again).connect(left);
    pumped.connect(out).connect(this.tone);

    const spot = (pan: number, ...to: AudioNode[]) => {
      const node = ctx.createStereoPanner();
      node.pan.value = pan;
      for (const t of to) node.connect(t);
      return node;
    };
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 1100;
    warm.connect(pumped);
    const spots = { lead: spot(-0.08, out, echo), harmony: spot(0.35, out, echo), left: spot(-0.45, pumped), right: spot(0.45, pumped), pad: warm };
    out.gain.value = song.volume;

    // Pick up at the start of a bar.
    const bar = step * STEPS;
    const from = carryOn ? Math.floor((this.places.get(name) ?? 0) / bar) * bar : 0;
    const start = ctx.currentTime + delay - from;
    const next = plan.notes.findIndex((n) => n.at >= from - 1e-6);
    this.track = { name, song, ...plan, start, next, loop: 0, out, pumped, echo, spots, buses: [out, pumped, echo, left, right, again, dull, sideL, sideR, ...Object.values(spots)] };
    this.pump();
  }

  stop(fade = 0.3): void {
    const { track, ctx } = this;
    if (!track) return;
    this.track = null;
    this.places.set(track.name, Math.max(0, ctx.currentTime - track.start) % track.length);
    track.out.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    if (ctx instanceof AudioContext) setTimeout(() => track.buses.forEach((b) => b.disconnect()), fade * 1000 + 1500);
  }
  /** Songs start from the top again. */
  forget(): void {
    this.places.clear();
  }

  /** Makes the music sound like it comes from another room, for the pause menu. */
  muffle(on: boolean): void {
    const t = this.ctx.currentTime;
    this.tone.frequency.setTargetAtTime(on ? 620 : 20000, t, on ? 0.06 : 0.12);
  }
  /** Turns the music down for a moment, so a big sound has room. */
  duck(depth: number, seconds: number): void {
    const t = this.ctx.currentTime;
    const { gain } = this.out;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(1 - depth, t, 0.02);
    gain.setTargetAtTime(1, t + seconds, 0.25);
  }

  /** Hands over the next few notes. Call it often. */
  pump(until = this.ctx.currentTime + AHEAD): void {
    const { track, ctx } = this;
    if (!track) return;
    for (;;) {
      if (track.next >= track.notes.length) {
        const { once } = track.song;
        if (once) {
          const over = track.start + track.length + 1.2;
          if (ctx.currentTime > over) this.play(once);
          return;
        }
        track.next = 0;
        track.loop++;
      }
      const note = track.notes[track.next];
      const at = track.start + track.loop * track.length + note.at;
      if (at >= until) return;
      track.next++;
      // After a hiccup, skip what should already have played.
      if (at > ctx.currentTime - 0.04) this.strike(track, note, Math.max(at, ctx.currentTime));
    }
  }

  // ------------------------------------------------------------ playing one note

  private strike(track: Track, note: Note, at: number): void {
    const { song } = track;
    switch (note.voice) {
      case 'drum':
        return this.drum(track, note.drum!, at, note.force);
      case 'lead':
        return this.lead(track, song.lead, note, at, 1);
      case 'harmony':
        return this.lead(track, song.lead === 'bell' ? 'whistle' : song.lead, note, at, 0.42);
      case 'arp':
        return this.pluck(track, note, at);
      case 'bass':
        return this.bass(track, note, at);
      case 'pad':
        return this.pad(track, note, at);
    }
  }

  private drum(track: Track, drum: Drum, at: number, force: number): void {
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = this.drums[drum];
    gain.gain.value = DRUM_VOLUME[drum] * force;
    source.connect(gain).connect(track.out);
    source.start(at);
    if (drum === 'k' && track.song.pump) {
      const g = track.pumped.gain;
      g.setValueAtTime(1 - track.song.pump, at);
      g.linearRampToValueAtTime(1, at + Math.min(0.24, (60 / track.song.bpm) * 0.6));
    }
  }

  /** Makes a tone that starts and stops. Gives back the tone and its volume, to shape further. */
  private tones(waves: Mix, note: number, at: number, end: number, to: AudioNode): { all: OscillatorNode[]; gain: GainNode } {
    const gain = this.ctx.createGain();
    gain.connect(to);
    const all = waves.map(([wave, cents, volume]) => {
      const osc = this.ctx.createOscillator();
      if (wave === 'thin' || wave === 'wide') osc.setPeriodicWave(this[wave]);
      else osc.type = wave;
      osc.frequency.value = hertz(note);
      osc.detune.value = cents;
      if (volume === 1) osc.connect(gain);
      else {
        const part = this.ctx.createGain();
        part.gain.value = volume;
        osc.connect(part).connect(gain);
      }
      osc.start(at);
      osc.stop(end + 0.03);
      return osc;
    });
    return { all, gain };
  }

  private lead(track: Track, sound: LeadSound, { note, length, force }: Note, at: number, share: number): void {
    const { ctx } = this;
    const spot = share < 1 ? track.spots.harmony : track.spots.lead;
    if (sound === 'bell') {
      const end = at + Math.max(length, 0.5) + 0.5;
      // A struck bell: the high parts die away first.
      for (const [times, volume, fade] of BELL) {
        const { gain } = this.tones([['sine', 0, 1]], note + 12 * Math.log2(times), at, end, spot);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(volume * force * share, at + 0.004);
        gain.gain.setTargetAtTime(0, at + 0.004, fade);
      }
      return;
    }
    const end = at + length * 0.94;
    const setup = LEADS[sound];
    const shape = ctx.createBiquadFilter();
    shape.type = 'lowpass';
    shape.Q.value = 0.8;
    // It opens up as the note speaks, then settles.
    shape.frequency.setValueAtTime(setup.bright * 0.6, at);
    shape.frequency.linearRampToValueAtTime(setup.bright * 1.25, at + 0.05);
    shape.frequency.setTargetAtTime(setup.bright * 0.8, at + 0.05, 0.15);
    shape.connect(spot);
    const top = setup.volume * force * share;
    const { all, gain } = this.tones(setup.waves, note, at, end + 0.12, shape);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(top, at + setup.attack);
    gain.gain.setTargetAtTime(top * setup.hold, at + setup.attack, 0.09);
    gain.gain.setTargetAtTime(0, Math.max(end, at + setup.attack + 0.01), 0.025);
    if (length > 0.34) {
      // Long notes start to wobble a little, like a singer.
      const wobble = ctx.createOscillator();
      const depth = ctx.createGain();
      wobble.frequency.value = 5.6;
      depth.gain.setValueAtTime(0, at + 0.18);
      depth.gain.linearRampToValueAtTime(sound === 'whistle' ? 22 : 13, at + 0.42);
      wobble.connect(depth);
      for (const osc of all) depth.connect(osc.detune);
      wobble.start(at + 0.18);
      wobble.stop(end + 0.15);
    }
  }

  private pluck(track: Track, { note, length, force }: Note, at: number): void {
    // Runs of notes step from side to side.
    const spot = Math.round((at - track.start) / length) % 2 ? track.spots.right : track.spots.left;
    const { gain } = this.tones([[track.song.lead === 'bell' ? 'triangle' : 'thin', 0, 1]], note, at, at + 0.22, spot);
    const top = 0.3 * force;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(top, at + 0.003);
    gain.gain.setTargetAtTime(0, at + 0.003, 0.05);
  }

  private bass(track: Track, { note, length, force }: Note, at: number): void {
    const { ctx } = this;
    const end = at + length * 0.88;
    const shape = ctx.createBiquadFilter();
    shape.type = 'lowpass';
    shape.Q.value = 2.5;
    shape.frequency.setValueAtTime(1500, at);
    shape.frequency.setTargetAtTime(420, at, 0.07);
    shape.connect(track.out);
    // The triangle is the weight. The pulse an octave up lets small phone speakers hear it too.
    const { gain } = this.tones([['triangle', 0, 1], ['wide', 0, 0.34], ['wide', 1200, 0.16]], note, at, end + 0.06, shape);
    const top = 0.21 * force;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(top, at + 0.005);
    gain.gain.setTargetAtTime(top * 0.7, at + 0.005, 0.1);
    gain.gain.setTargetAtTime(0, Math.max(end, at + 0.02), 0.015);
  }

  private pad(track: Track, { note, length }: Note, at: number): void {
    const end = at + length;
    const { gain } = this.tones([['sawtooth', -8, 0.5], ['sawtooth', 8, 0.5]], note, at, end + 0.35, track.spots.pad);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.042, at + Math.min(0.15, length / 3));
    gain.gain.setTargetAtTime(0, end - 0.05, 0.09);
  }
}
