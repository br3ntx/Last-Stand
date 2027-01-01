// Every sound is made on the spot with the browser's synthesizer, so there are no audio files.
import type { GameEvent } from './sim.ts';

type Wave = OscillatorType;

export class Sound {
  muted = false;
  private audio: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last: Record<string, number> = {};
  private coinStep = 0;

  /** Browsers only allow sound after a tap, click or key press. */
  unlock(): void {
    if (this.audio) {
      if (this.audio.state === 'suspended') void this.audio.resume();
      return;
    }
    try {
      this.audio = new AudioContext();
    } catch {
      return;
    }
    const squash = this.audio.createDynamicsCompressor();
    this.out = this.audio.createGain();
    this.out.connect(squash).connect(this.audio.destination);
    this.noise = this.audio.createBuffer(1, this.audio.sampleRate, this.audio.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.setMuted(this.muted);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.out) this.out.gain.value = muted ? 0 : 1.1;
  }

  /** Stops a sound repeating so fast that it turns into a buzz. */
  private ready(name: string, gap: number): boolean {
    if (!this.audio || this.muted) return false;
    const now = this.audio.currentTime;
    if (now - (this.last[name] ?? -1) < gap) return false;
    this.last[name] = now;
    return true;
  }

  private tone(wave: Wave, from: number, to: number, length: number, volume: number, delay = 0): void {
    const { audio, out } = this;
    if (!audio || !out || this.muted) return;
    const t = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  private hiss(from: number, to: number, length: number, volume: number, type: BiquadFilterType = 'lowpass', delay = 0): void {
    const { audio, out, noise } = this;
    if (!audio || !out || !noise || this.muted) return;
    const t = audio.currentTime + delay;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(t, Math.random() * 0.5);
    source.stop(t + length + 0.02);
  }

  private tune(notes: number[], gap: number, length: number, wave: Wave = 'triangle', volume = 0.3): void {
    notes.forEach((n, i) => this.tone(wave, n, n, length, volume, i * gap));
  }

  click(): void {
    this.tone('triangle', 520, 700, 0.07, 0.22);
  }
  buy(): void {
    this.tune([523, 784, 1047], 0.06, 0.16, 'triangle', 0.28);
  }
  denied(): void {
    this.tone('square', 170, 120, 0.16, 0.12);
  }

  play(events: GameEvent[], gunLevel: number): void {
    for (const e of events) {
      switch (e.kind) {
        case 'shot':
          if (this.ready('shot', 0.07)) {
            const pitch = (gunLevel ? 420 : 620) * (0.94 + Math.random() * 0.12);
            this.tone('triangle', pitch, pitch * 0.4, 0.07, 0.2);
          }
          break;
        case 'tankHit':
          if (this.ready('tank', 0.09)) this.tone('sine', 1250 + Math.random() * 250, 900, 0.06, 0.12);
          break;
        case 'monsterHit':
          if (this.ready('hit', 0.08)) this.hiss(1400, 500, 0.05, 0.12);
          break;
        case 'kill':
          if (this.ready('kill', 0.05)) {
            this.hiss(900, 160, 0.13, 0.5);
            this.tone('sine', 260, 90, 0.12, 0.3);
          }
          if (e.coins && this.ready('coin', 0.08)) {
            this.coinStep = (this.coinStep + 1) % 5;
            this.tone('sine', 1319 + this.coinStep * 110, 1568 + this.coinStep * 110, 0.09, 0.11, 0.05);
          }
          break;
        case 'lost':
          if (this.ready('lost', 0.09)) this.tone('sawtooth', 420, 130, 0.2, 0.14);
          break;
        case 'break':
          this.tone('sine', 150, 38, 0.5, 0.6);
          this.hiss(5200, 900, 0.75, 0.3, 'bandpass');
          if (e.reward.kind === 'gun') this.tune([523, 659, 784, 1047], 0.08, 0.22, 'square', 0.1);
          else this.tune([659, 880], 0.09, 0.16, 'triangle', 0.24);
          break;
        case 'bossArrives':
          this.tone('sawtooth', 95, 48, 1.1, 0.34);
          this.hiss(420, 110, 1.1, 0.34);
          break;
        case 'windUp':
          this.tone('square', 220, 520, 0.75, 0.07);
          break;
        case 'bossHit':
          this.tone('sine', 120, 32, 0.45, 0.7);
          this.hiss(700, 90, 0.35, 0.45);
          break;
        case 'bossDown':
          this.tone('sawtooth', 210, 34, 1.2, 0.3);
          this.hiss(2600, 120, 1.1, 0.42);
          break;
        case 'wave':
          if (e.wave > 1) this.tune([587, 880], 0.1, 0.18, 'triangle', 0.2);
          break;
        case 'end':
          if (e.won) this.tune([523, 659, 784, 1047, 1319], 0.13, 0.38, 'triangle', 0.3);
          else this.tune([392, 330, 262, 196], 0.17, 0.4, 'triangle', 0.3);
          break;
      }
    }
  }
}
