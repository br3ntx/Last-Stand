// The game loop, controls and coins. It does not know how things look: that comes in as a View and Menus.
import { SQUAD } from './config.ts';
import type { FloatStyle } from './format.ts';
import { LEVEL_COUNT, makeEndless, makeLevel, type Level } from './levels.ts';
import { load, store, type Save } from './save.ts';
import { Sim, type GameEvent } from './sim.ts';
import { Sound } from './sound.ts';
import { costOf, type UpgradeKind } from './upgrades.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;

/** Draws the road and everything on it. */
export interface View {
  onFloat: (text: string, style: FloatStyle, x: number, y: number) => void;
  prepare(level: Level): void;
  resize(): void;
  reset(): void;
  /** Where on the road the mouse is pointing. */
  roadXAt(clientX: number, clientY: number): number;
  toScreen(x: number, y: number, z: number): { x: number; y: number };
  drawHome(dt: number): void;
  draw(sim: Sim, events: GameEvent[], dt: number, cheering: boolean): void;
}
/** The bars and menus on top. */
export interface Menus {
  onPlay: (target: number) => void;
  onPause: () => void;
  onResume: () => void;
  onQuit: () => void;
  onLevels: () => void;
  onBuy: (kind: UpgradeKind) => void;
  onSound: () => void;
  /** The settings screen. Only the pixel version has one. */
  onSettings?: () => void;
  onBack?: () => void;
  onVolume?: (kind: 'musicVolume' | 'effectsVolume', value: number, done: boolean) => void;
  showSettings?(save: Save): void;
  syncSettings?(save: Save): void;
  startRun(sim: Sim, touch: boolean, save: Save): void;
  hidePanel(): void;
  pressMain(): void;
  hideHint(): void;
  hurt(): void;
  update(sim: Sim, badge: { x: number; y: number }): void;
  float(text: string, style: FloatStyle, x: number, y: number): void;
  showHome(save: Save): void;
  showLevels(save: Save): void;
  showPause(save: Save): void;
  showEnd(sim: Sim, save: Save, newBest: boolean): void;
}
export interface Look {
  view: (canvas: HTMLCanvasElement) => Promise<View>;
  menus: (root: HTMLElement) => Menus;
}

type Mode = 'home' | 'playing' | 'paused' | 'ending' | 'ended';

async function start({ view, menus }: Look): Promise<void> {
  const ui = menus(document.querySelector<HTMLElement>('#ui')!);
  const renderer = await view(canvas);
  renderer.onFloat = (text, style, x, y) => ui.float(text, style, x, y);
  const save = load();
  const sound = new Sound();
  sound.setVolumes(save);
  sound.song('title');
  const touch = matchMedia('(pointer: coarse)').matches;

  let mode: Mode = 'home';
  let inSettings = false;
  let level: Level = makeLevel(Math.min(LEVEL_COUNT, save.cleared + 1));
  let sim = new Sim(level);
  let endWait = 0;
  /** Seconds of slow motion left, after beating a boss. */
  let slow = 0;
  let newBest = false;
  let last = performance.now();

  const goHome = () => {
    mode = 'home';
    level = makeLevel(Math.min(LEVEL_COUNT, save.cleared + 1));
    renderer.prepare(level);
    sound.music?.muffle(false);
    sound.song('title');
    ui.showHome(save);
  };
  ui.onPlay = (target) => {
    sound.hit('start');
    level = target === 0 ? makeEndless() : makeLevel(target);
    sim = new Sim(level, Math.floor(Math.random() * 1e9), save);
    renderer.prepare(level);
    renderer.reset();
    slow = 0;
    mode = 'playing';
    ui.startRun(sim, touch, save);
    sound.startLevel(level);
  };
  ui.onPause = () => {
    if (mode !== 'playing') return;
    mode = 'paused';
    sound.music?.muffle(true);
    ui.showPause(save);
  };
  ui.onResume = () => {
    if (mode !== 'paused') return;
    mode = 'playing';
    sound.hit('click');
    sound.music?.muffle(false);
    ui.hidePanel();
  };
  ui.onQuit = () => {
    sound.hit('back');
    if (mode === 'paused') bank();
    goHome();
  };
  ui.onLevels = () => {
    sound.hit('click');
    ui.showLevels(save);
  };
  ui.onBuy = (kind) => {
    const cost = costOf(kind, save[kind]);
    if (cost === null || cost > save.coins) {
      sound.hit('denied');
      return;
    }
    save.coins -= cost;
    save[kind]++;
    store(save);
    sound.hit('buy');
    ui.showHome(save);
  };
  ui.onSound = () => {
    save.muted = !save.muted;
    store(save);
    sound.setVolumes(save);
    sound.hit('click');
    if (inSettings) ui.syncSettings?.(save);
    else if (mode === 'paused') ui.showPause(save);
    else ui.showHome(save);
  };
  ui.onSettings = () => {
    inSettings = true;
    sound.hit('click');
    // The music has to sound normal here, or you could not tell how loud it is.
    sound.music?.muffle(false);
    ui.showSettings?.(save);
  };
  ui.onBack = () => {
    inSettings = false;
    sound.hit('back');
    sound.music?.muffle(mode === 'paused');
    if (mode === 'paused') ui.showPause(save);
    else ui.showHome(save);
  };
  ui.onVolume = (kind, value, done) => {
    save[kind] = value;
    // Moving a slider while everything is off means you want to hear it again.
    save.muted = false;
    sound.setVolumes(save);
    ui.syncSettings?.(save);
    if (!done) return;
    store(save);
    if (kind === 'effectsVolume') sound.hit('walker');
  };

  /** Coins are kept however the run ends. */
  function bank(): void {
    save.coins += sim.coins;
    newBest = !!level.endless && sim.wave > save.endlessBest;
    if (newBest) save.endlessBest = sim.wave;
    if (sim.over === 'won') save.cleared = Math.max(save.cleared, level.id);
    store(save);
  }

  /** Feedback that is not drawn on the road. */
  function react(events: GameEvent[]): void {
    sound.play(events, sim);
    let lost = 0;
    for (const e of events) {
      if (e.kind === 'lost') lost++;
      if (e.kind === 'bossDown') slow = e.final ? 1.1 : 0.5;
      if (e.kind === 'wave' && e.wave > 1) ui.float(`Wave ${e.wave}`, 'gun', window.innerWidth / 2, window.innerHeight * 0.3);
    }
    if (lost) {
      ui.hurt();
      if (touch && !save.muted) navigator.vibrate?.(lost > 2 ? 70 : 25);
    }
  }

  // ------------------------------------------------------------ controls
  const keys = new Set<string>();
  let dragFrom: { id: number; x: number; target: number } | null = null;
  const moveTo = (x: number) => {
    sim.targetX = Math.max(-sim.halfWidth, Math.min(sim.halfWidth, x));
    if (mode === 'playing' && Math.abs(sim.squadX - sim.targetX) > 1) ui.hideHint();
  };
  // A tap only counts once the finger lifts, a click counts straight away.
  for (const kind of ['pointerdown', 'pointerup', 'click']) window.addEventListener(kind, () => sound.unlock(), true);
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    dragFrom = { id: e.pointerId, x: e.clientX, target: sim.squadX };
    canvas.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (mode !== 'playing') return;
    if (e.pointerType === 'mouse') moveTo(renderer.roadXAt(e.clientX, e.clientY));
    else if (dragFrom?.id === e.pointerId) {
      // A finger moves the squad by how far it slides, so it never covers them.
      const perPixel = (sim.halfWidth * 2.4) / Math.min(window.innerWidth, 480);
      moveTo(dragFrom.target + (e.clientX - dragFrom.x) * perPixel);
    }
  });
  const drop = (e: PointerEvent) => {
    if (dragFrom?.id === e.pointerId) dragFrom = null;
  };
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
  window.addEventListener('keydown', (e) => {
    sound.unlock();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (inSettings) ui.onBack?.();
      else if (mode === 'playing') ui.onPause();
      else if (mode === 'paused') ui.onResume();
      return;
    }
    if ((e.code === 'Enter' || e.code === 'Space') && !(document.activeElement instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (!e.repeat) ui.pressMain();
      return;
    }
    keys.add(e.code);
    if (e.code.startsWith('Arrow') && mode === 'playing') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    ui.onPause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) ui.onPause();
  });
  window.addEventListener('resize', () => renderer.resize());

  function readKeys(dt: number): void {
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    if (left !== right) moveTo(sim.squadX + (right ? 1 : -1) * SQUAD.moveSpeed * Math.max(dt, 1 / 60) * 1.5);
  }

  // ------------------------------------------------------------ main loop
  function frame(now: number): void {
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (mode !== 'paused') slow = Math.max(0, slow - real);
    const dt = slow > 0 ? real * 0.35 : real;
    if (mode === 'playing') {
      readKeys(dt);
      // Small steps, so a slow frame can never let a bullet skip through a zombie.
      for (let left = dt; left > 1e-5 && !sim.over; left -= 1 / 60) sim.step(Math.min(left, 1 / 60));
      if (sim.time > 8) ui.hideHint();
      if (sim.over) {
        mode = 'ending';
        endWait = sim.over === 'won' ? 2.4 : 1.1;
        bank();
      }
    } else if (mode === 'ending') {
      endWait -= real;
      if (endWait <= 0) {
        mode = 'ended';
        ui.showEnd(sim, save, newBest);
      }
    }
    if (mode === 'home') renderer.drawHome(real);
    else {
      const events = sim.events.splice(0);
      if (events.length) react(events);
      const back = Math.max(SQUAD.frontZ, ...sim.soldiers.map((s) => (s.joining ? 0 : s.z)));
      ui.update(sim, renderer.toScreen(sim.squadX, 0, back + 0.9));
      renderer.draw(sim, events, mode === 'paused' ? 0 : dt, sim.over === 'won');
    }
    requestAnimationFrame(frame);
  }

  goHome();
  requestAnimationFrame(frame);
  if (import.meta.env.DEV || location.hash === '#debug') {
    Object.assign(window, { lastStand: { get sim() { return sim; }, renderer, ui, save, sound } });
  }
}

export function startGame(look: Look): void {
  start(look).catch((error) => {
    console.error(error);
    document.querySelector('#ui')!.innerHTML =
      '<div class="panel dim"><div class="card"><h2>The game could not start</h2><p>Your browser may have 3D graphics (WebGL) turned off. Try Chrome or Edge.</p></div></div>';
  });
}
