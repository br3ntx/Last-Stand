// The mixer: decides which effect plays when, how loud and where. Recipes are in effects.ts, songs in songs.ts.
import { effect, EFFECTS, type EffectName } from './effects.ts';
import type { Level } from './levels.ts';
import { Music } from './music.ts';
import type { GameEvent, Sim } from './sim.ts';
import type { SongName } from './songs.ts';

/** How loud each effect is, and the shortest time between two of them in seconds. */
const MIX: Partial<Record<EffectName, [volume: number, gap: number]>> = {
  click: [0.5, 0.03],
  back: [0.5, 0.03],
  start: [0.6, 0.1],
  buy: [0.7, 0.03],
  denied: [0.5, 0.05],
  shot: [0.28, 0.075],
  bigShot: [0.24, 0.085],
  plasma: [0.24, 0.09],
  tank: [0.26, 0.07],
  hit: [0.24, 0.06],
  walker: [0.5, 0.06],
  runner: [0.45, 0.06],
  toadstool: [0.85, 0.1],
  puffball: [0.65, 0.07],
  hugger: [0.6, 0.08],
  shieldHit: [0.26, 0.06],
  shieldBreak: [0.45, 0.06],
  spikes: [0.7, 0.1],
  dig: [0.7, 0.1],
  quake: [0.85, 0.1],
  freeze: [0.6, 0.1],
  beat: [0.45, 0.2],
  speakers: [0.65, 0.1],
  powerUp: [0.55, 0.1],
  sprout: [0.6, 0.1],
  heal: [0.3, 0.4],
  squash: [0.6, 0.08],
  bubbles: [0.55, 0.1],
  pop: [0.6, 0.06],
  swapWarning: [0.5, 0.2],
  swap: [0.7, 0.2],
  swapDone: [0.6, 0.2],
  hug: [0.6, 0.1],
  pump: [0.4, 0.2],
  coin: [0.3, 0.09],
  lost: [0.6, 0.08],
  burst: [0.62, 0.05],
  rescue: [0.65, 0.1],
  gun: [0.75, 0.1],
  wave: [0.6, 0.1],
  windUp: [0.5, 0.1],
  slam: [0.8, 0.1],
  explode: [0.8, 0.1],
};
const ROAR: [number, number] = [0.78, 0.1];
/** Steps of a scale where every note goes with every other, for coins. */
const LADDER = [0, 2, 4, 7, 9, 12];

interface Nudge {
  /** -1 is the left side of the road, 1 the right. */
  side?: number;
  /** Semitones up or down. */
  pitch?: number;
  volume?: number;
  delay?: number;
}

export class Sound {
  music: Music | null = null;
  private audio: AudioContext | null = null;
  /** One fader for effects, one for music, one for everything. */
  private faders: Record<'effects' | 'music' | 'all', GainNode> | null = null;
  private levels = { effects: 0.8, music: 0.7, all: 1 };
  private wanted: { song: SongName; delay: number } | null = null;
  private last: Record<string, number> = {};
  private coins = { step: 0, at: 0 };

  constructor() {
    // Draw the effects ahead of time, a few at a time, so nothing stutters when they first play.
    const queue = [...EFFECTS];
    const work = () => {
      const name = queue.shift();
      if (!name) return;
      try {
        effect(name);
        setTimeout(work, 15);
      } catch {
        // No audio in this browser. The game still works.
      }
    };
    setTimeout(work, 300);
    setInterval(() => this.music?.pump(), 40);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.audio?.suspend();
      else void this.audio?.resume();
    });
  }

  /** Browsers only allow sound after a tap, click or key press. */
  unlock(): void {
    if (this.audio) {
      if (this.audio.state !== 'running' && !document.hidden) void this.audio.resume();
      return;
    }
    try {
      const audio = new AudioContext();
      this.audio = audio;
      const limit = audio.createDynamicsCompressor();
      limit.threshold.value = -9;
      limit.knee.value = 6;
      limit.ratio.value = 12;
      limit.attack.value = 0.002;
      limit.release.value = 0.12;
      const fader = (to: AudioNode) => {
        const gain = audio.createGain();
        gain.connect(to);
        return gain;
      };
      limit.connect(audio.destination);
      const all = fader(limit);
      this.faders = { all, effects: fader(all), music: fader(all) };
      this.applyLevels();
      this.music = new Music(audio, this.faders.music);
    } catch {
      return;
    }
    if (this.wanted) this.music.play(this.wanted.song, { delay: 0.15 });
  }

  /** Volumes go from 0 to 10, like the sliders. */
  setVolumes({ musicVolume, effectsVolume, muted }: { musicVolume: number; effectsVolume: number; muted: boolean }): void {
    // Ears hear in steps of "twice as loud", so the middle of the slider needs to be less than half.
    const curve = (v: number) => (v / 10) ** 1.7;
    this.levels = { music: curve(musicVolume), effects: curve(effectsVolume), all: muted ? 0 : 1 };
    this.applyLevels();
  }
  private applyLevels(): void {
    if (!this.faders || !this.audio) return;
    for (const key of ['music', 'effects', 'all'] as const) this.faders[key].gain.setTargetAtTime(this.levels[key], this.audio.currentTime, 0.015);
  }

  /** Switches songs. Remembers the choice if the browser does not allow sound yet. */
  song(song: SongName, options: { delay?: number; fade?: number; carryOn?: boolean } = {}): void {
    this.wanted = { song, delay: options.delay ?? 0 };
    this.music?.play(song, options);
  }

  /** The song of a level, from the top. */
  startLevel(level: Level): void {
    this.music?.forget();
    this.song(level.world, { delay: 0.35, fade: 0.25 });
  }

  // ------------------------------------------------------------ effects

  hit(name: EffectName, { side = 0, pitch = 0, volume = 1, delay = 0 }: Nudge = {}): boolean {
    const { audio, faders } = this;
    if (!audio || !faders || !this.levels.all || !this.levels.effects) return false;
    const [loud, gap] = MIX[name] ?? ROAR;
    const now = audio.currentTime;
    const since = now - (this.last[name] ?? -1);
    // Stops a sound repeating so fast that it turns into a buzz.
    if (since < gap) return false;
    this.last[name] = now;
    // In a crowd each one is softer, so a big fight does not bury the music.
    const crowd = Math.min(1, 0.45 + (since - gap) * 2);
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    const spot = audio.createStereoPanner();
    source.buffer = effect(name);
    source.playbackRate.value = 2 ** (pitch / 12);
    gain.gain.value = loud * volume * crowd;
    spot.pan.value = Math.max(-1, Math.min(1, side)) * 0.55;
    source.connect(gain).connect(spot).connect(faders.effects);
    source.start(now + delay);
    return true;
  }

  /** Plays whatever just happened in the game. */
  play(events: GameEvent[], sim: Sim): void {
    const { music, audio } = this;
    if (!audio) return;
    const side = (x: number) => x / sim.halfWidth;
    /** A tiny change of pitch each time. */
    const loose = (amount = 0.7) => (Math.random() * 2 - 1) * amount;
    for (const e of events) {
      switch (e.kind) {
        case 'shot': {
          // More soldiers sound a bit bigger, without getting much louder.
          const volume = 0.75 + Math.min(1, sim.soldiers.length / 40) * 0.4;
          this.hit(sim.gunLevel >= 4 ? 'plasma' : sim.gunLevel >= 1 ? 'bigShot' : 'shot', { side: side(e.x), pitch: loose(), volume });
          break;
        }
        case 'tankHit':
          // Climbs as the tank gets close to bursting.
          this.hit('tank', { side: side(e.x), pitch: (1 - e.left) * 9 + loose(0.2), volume: 0.8 + (1 - e.left) * 0.5 });
          break;
        case 'monsterHit':
          this.hit('hit', { side: side(e.x), pitch: loose(2) });
          break;
        case 'shieldHit':
          // Climbs as the number gets close to 0.
          this.hit('shieldHit', { side: side(e.x), pitch: Math.max(0, 6 - e.left) * 1.2 + loose(0.3) });
          break;
        case 'shieldBreak':
          this.hit('shieldBreak', { side: side(e.x), pitch: e.big ? -4 : loose(1.5) });
          break;
        case 'puffballBlast':
          this.hit('puffball', { side: side(e.x), pitch: loose(1.5) });
          music?.duck(0.2, 0.15);
          break;
        case 'spikes':
          this.hit('spikes', { side: side(sim.boss?.x ?? 0) });
          break;
        case 'dig':
          this.hit('dig', { side: side(e.x), pitch: e.down ? 0 : 5 });
          break;
        case 'quake':
          this.hit('quake');
          music?.duck(0.6, 0.5);
          break;
        case 'beat':
          this.hit('beat');
          break;
        case 'trick':
          this.hit(({ bubble: 'bubbles', ice: 'freeze', mushroom: 'sprout', speaker: 'speakers', battery: 'powerUp' } as const)[e.prop], { side: side(sim.boss?.x ?? 0) });
          break;
        case 'heal':
          this.hit('heal', { side: side(e.x), pitch: shortest(music?.major ?? 0) });
          break;
        case 'propHit':
          if (e.prop === 'ice') this.hit('shieldHit', { side: side(e.x), pitch: 3 + loose(0.5) });
          else this.hit('hit', { side: side(e.x), pitch: 4 + (1 - e.left) * 7 });
          break;
        case 'propBreak':
          this.hit(e.prop === 'bubble' ? 'pop' : e.prop === 'mushroom' ? 'squash' : e.prop === 'ice' ? 'shieldBreak' : 'burst', { side: side(e.x), pitch: loose(1) });
          break;
        case 'swapWarning':
          // Higher each second.
          this.hit('swapWarning', { pitch: (3 - e.left) * 2 });
          break;
        case 'swap':
          this.hit('swap');
          music?.duck(0.25, 0.4);
          break;
        case 'swapDone':
          this.hit('swapDone');
          break;
        case 'hug':
          this.hit('hug', { side: side(e.x) });
          break;
        case 'pump':
          this.hit('pump', { side: side(e.x), pitch: loose(0.5) });
          break;
        case 'kill':
          // A Puffball's blast is louder than the kill itself.
          if (e.type !== 'puffball') this.hit(e.type, { side: side(e.x), pitch: loose(1.5) });
          if (e.coins) this.coin(side(e.x));
          break;
        case 'lost':
          this.hit('lost', { side: side(e.x), pitch: loose(1.5) });
          break;
        case 'break':
          this.hit('burst', { side: side(e.x) });
          this.hit(e.reward.kind === 'gun' ? 'gun' : 'rescue', { delay: 0.12, pitch: shortest(music?.major ?? 0) });
          music?.duck(0.35, 0.25);
          break;
        case 'bossArrives':
          if (sim.boss) this.hit(`roar-${sim.boss.data.who}`);
          this.song(e.final ? 'finalBoss' : 'boss', { delay: 1.1, fade: 0.5 });
          break;
        case 'windUp':
          this.hit('windUp', { side: side(sim.boss?.x ?? 0) });
          break;
        case 'bossHit':
          this.hit('slam', { side: side(e.x) });
          music?.duck(0.45, 0.25);
          break;
        case 'bossDown':
          this.hit('explode', { side: side(e.x) });
          if (e.final) break;
          // Endless mode moves on to another world's song, and the zombies dress for it.
          if (sim.level.endless) this.song(sim.outfit, { delay: 1.4, fade: 0.4 });
          else this.song(sim.level.world, { delay: 1.4, fade: 0.4, carryOn: true });
          break;
        case 'wave':
          if (e.wave > 1) this.hit('wave', { pitch: shortest(music?.major ?? 0) });
          break;
        case 'end':
          this.song(e.won ? 'win' : 'lose', { delay: e.won ? 1.35 : 0.35, fade: 0.25 });
          break;
      }
    }
  }

  /** Coins climb a scale in the key of the song while you keep collecting them. */
  private coin(side: number): void {
    const now = this.audio!.currentTime;
    if (now - this.coins.at > 0.9) this.coins.step = 0;
    const pitch = LADDER[this.coins.step % LADDER.length] + shortest(this.music?.major ?? 0);
    if (!this.hit('coin', { side, pitch, delay: 0.04 })) return;
    this.coins = { step: this.coins.step + 1, at: now };
  }
}

/** Semitones above C, but the short way round: -5 to 6. */
const shortest = (semitones: number) => (semitones > 6 ? semitones - 12 : semitones);
