// Everything drawn on top of the 3D view: the bars, the numbers and the menus.
import bridge from './assets/bridge.jpg';
import desert from './assets/desert.jpg';
import neon from './assets/neon.jpg';
import snow from './assets/snow.jpg';
import { BOSS_NAMES, LEVEL_COUNT, LEVELS_PER_WORLD, WORLDS } from './levels.ts';
import { shortNumber, type FloatStyle } from './format.ts';
import type { Save } from './save.ts';
import type { Sim } from './sim.ts';
import { costOf, UPGRADES, valueAt, type UpgradeKind } from './upgrades.ts';

const PICTURES = { bridge, desert, snow, neon };
const COIN = '<svg class="coin" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="#ffb300"/><circle cx="14" cy="14" r="9" fill="#ffe06b"/></svg>';
const HELMET = '<svg viewBox="0 0 22 18" width="24" height="20" aria-hidden="true"><path d="M3 13a8 8 0 0 1 16 0z" fill="#ff7a1c"/><rect y="13" width="22" height="4" rx="2" fill="#c9510a"/></svg>';
const SKULL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c-5.500 0-9 4-9 9 0 3 1.500 5 4 6v4h10v-4c2.500-1 4-3 4-6 0-5-3.500-9-9-9z" fill="currentColor"/><circle cx="8.500" cy="11.500" r="2.300" fill="#2a1a45"/><circle cx="15.500" cy="11.500" r="2.300" fill="#2a1a45"/></svg>';
const speaker = (muted: boolean) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="#fff"/>${muted ? '<path d="M16 9.500l5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'}</svg>`;
const ICONS: Record<UpgradeKind, string> = {
  damage: '<svg viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="12" fill="#ff6a3d"/><path d="M14 33V19c0-5 4-9 8-12 4 3 8 7 8 12v14z" fill="#fff"/><path d="M14 28h16v5H14z" fill="#2a1a45"/></svg>',
  fireRate: '<svg viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="12" fill="#12a89f"/><path d="M8 13h16M8 22h18M8 31h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M26 7l9 6-9 6zM29 16l9 6-9 6zM24 25l9 6-9 6z" fill="#fff"/></svg>',
};

/** Where Play goes: a level number, or 0 for endless mode. */
export type Target = number;

function element<T extends HTMLElement>(root: HTMLElement, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
}
const nextLevel = (save: Save) => Math.min(LEVEL_COUNT, save.cleared + 1);
const showValue = (kind: UpgradeKind, level: number) => {
  const v = valueAt(kind, level);
  return kind === 'damage' ? (v < 100 ? v.toFixed(1) : v.toFixed(0)) : `${v.toFixed(2)}/s`;
};

export class UI {
  onPlay: (target: Target) => void = () => {};
  onPause: () => void = () => {};
  onResume: () => void = () => {};
  onQuit: () => void = () => {};
  onLevels: () => void = () => {};
  onBuy: (kind: UpgradeKind) => void = () => {};
  onSound: () => void = () => {};

  private hud: HTMLElement;
  private panel: HTMLElement;
  private floats: HTMLElement;
  private hurtFrame: HTMLElement;
  private endlessBest = 0;
  private parts: Record<'level' | 'percent' | 'fill' | 'track' | 'marks' | 'coins' | 'boss' | 'boss-name' | 'boss-hp' | 'boss-fill' | 'count' | 'badge' | 'hint', HTMLElement>;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="hurt" aria-hidden="true"></div>
      <div class="hud" hidden>
        <div class="top">
          <button class="icon" data-pause aria-label="Pause"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 2h5v16H3zM12 2h5v16h-5z" fill="#fff"/></svg></button>
          <div class="progress"><div class="row"><span data-level></span><span data-percent></span></div><div class="track" data-track><div data-fill></div><div data-marks></div></div></div>
          <div class="pill">${COIN}<span data-coins>0</span></div>
        </div>
        <div class="boss" data-boss hidden><div class="row"><span data-boss-name></span><span data-boss-hp></span></div><div class="track"><div data-boss-fill></div></div></div>
        <div class="badge" data-badge>${HELMET}<span data-count></span></div>
        <div class="hint" data-hint></div>
      </div>
      <div class="floats" aria-hidden="true"></div>
      <div class="panel" hidden></div>`;
    this.hud = element(root, '.hud');
    this.panel = element(root, '.panel');
    this.floats = element(root, '.floats');
    this.hurtFrame = element(root, '.hurt');
    const names = ['level', 'percent', 'fill', 'track', 'marks', 'coins', 'boss', 'boss-name', 'boss-hp', 'boss-fill', 'count', 'badge', 'hint'] as const;
    this.parts = Object.fromEntries(names.map((n) => [n, element(this.hud, `[data-${n}]`)])) as typeof this.parts;
    element(this.hud, '[data-pause]').addEventListener('click', () => this.onPause());
    this.panel.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (!button) return;
      const { do: action, arg } = button.dataset;
      if (action === 'play') this.onPlay(Number(arg));
      if (action === 'resume') this.onResume();
      if (action === 'quit') this.onQuit();
      if (action === 'levels') this.onLevels();
      if (action === 'sound') this.onSound();
      if (action === 'buy') this.onBuy(arg as UpgradeKind);
    });
  }

  // ------------------------------------------------------------ during a run

  startRun(sim: Sim, touch: boolean, save: Save): void {
    const { level } = sim;
    this.panel.hidden = true;
    this.hud.hidden = false;
    this.floats.replaceChildren();
    this.endlessBest = save.endlessBest;
    this.parts.track.hidden = !!level.endless;
    this.parts.level.textContent = level.name;
    this.hud.classList.toggle('endless', !!level.endless);
    this.parts.marks.innerHTML = level.bosses
      .map((b) => `<i class="${b.final ? 'final' : ''}" style="left:${(b.at / level.length) * 100}%">${SKULL}</i>`)
      .join('');
    this.parts.hint.textContent = touch ? 'Drag to switch lanes' : 'Move the mouse, or press A and D';
    this.parts.hint.classList.toggle('gone', save.cleared > 1);
  }

  hidePanel(): void {
    this.panel.hidden = true;
  }

  /** Enter or Space presses the big button of whatever menu is open. */
  pressMain(): void {
    if (!this.panel.hidden) this.panel.querySelector<HTMLElement>('.big')?.click();
  }

  hideHint(): void {
    this.parts.hint.classList.add('gone');
  }

  /** A red flash around the edges when you lose someone. */
  hurt(): void {
    this.hurtFrame.classList.remove('on');
    void this.hurtFrame.offsetWidth;
    this.hurtFrame.classList.add('on');
  }

  update(sim: Sim, badge: { x: number; y: number }): void {
    const p = this.parts;
    if (sim.level.endless) {
      p.level.textContent = `Wave ${sim.wave}`;
      p.percent.textContent = `Best ${Math.max(this.endlessBest, sim.wave)}`;
    } else {
      const percent = sim.over === 'won' ? 100 : Math.min(99, Math.floor(sim.progress * 100));
      p.percent.textContent = `${percent}%`;
      p.fill.style.width = `${percent}%`;
    }
    p.coins.textContent = shortNumber(sim.coins);
    p.count.textContent = String(sim.soldiers.length);
    const y = Math.min(window.innerHeight - 56, badge.y);
    p.badge.style.transform = `translate(${badge.x}px, ${y}px) translateX(-50%)`;
    p.boss.hidden = !sim.boss;
    if (sim.boss) {
      p['boss-name'].textContent = BOSS_NAMES[sim.boss.data.who];
      p['boss-hp'].textContent = `${shortNumber(sim.boss.hp)} / ${shortNumber(sim.boss.maxHp)}`;
      p['boss-fill'].style.width = `${(Math.max(0, sim.boss.hp) / sim.boss.maxHp) * 100}%`;
    }
  }

  float(text: string, style: FloatStyle, x: number, y: number): void {
    if (this.floats.childElementCount > 14) this.floats.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = `float ${style}`;
    el.textContent = text;
    el.style.left = `${Math.min(window.innerWidth - 40, Math.max(40, x))}px`;
    el.style.top = `${y}px`;
    el.addEventListener('animationend', () => el.remove());
    this.floats.append(el);
  }

  // ------------------------------------------------------------ menus

  private show(html: string, kind: string): void {
    this.panel.className = `panel ${kind}`;
    this.panel.innerHTML = html;
    this.panel.hidden = false;
  }

  private soundButton(save: Save): string {
    return `<button class="icon" data-do="sound" aria-label="${save.muted ? 'Turn sound on' : 'Turn sound off'}">${speaker(save.muted)}</button>`;
  }

  showHome(save: Save): void {
    this.hud.hidden = true;
    const card = (kind: UpgradeKind) => {
      const level = save[kind];
      const cost = costOf(kind, level);
      const values = cost === null ? `<span>${showValue(kind, level)}</span>` : `<span>${showValue(kind, level)}</span><span class="next">next ${showValue(kind, level + 1)}</span>`;
      const label = cost === null ? 'MAX' : `${COIN}${cost < 10000 ? cost.toLocaleString('en-US') : shortNumber(cost)}`;
      return `<div class="upgrade"><div class="name">${ICONS[kind]}<div><b>${UPGRADES[kind].name}</b><small>Level ${level}</small></div></div>
        <div class="row">${values}</div>
        <button class="buy${cost === null || cost > save.coins ? ' poor' : ''}" data-do="buy" data-arg="${kind}" aria-label="Upgrade ${UPGRADES[kind].name}${cost === null ? ', maxed out' : ` for ${cost} coins`}">${label}</button></div>`;
    };
    const next = nextLevel(save);
    this.show(
      `<div class="bar"><div class="pill">${COIN}<span>${save.coins.toLocaleString('en-US')}</span></div>${this.soundButton(save)}</div>
       <h1>LAST<br>STAND</h1>
       <div class="foot">
         <div class="upgrades">${card('damage')}${card('fireRate')}</div>
         <button class="big" data-do="play" data-arg="${next}">PLAY <small>Level ${next}</small></button>
         <div class="pair"><button class="plain" data-do="levels">Levels</button><button class="plain" data-do="play" data-arg="0">Endless${save.endlessBest ? `<small>Best ${save.endlessBest}</small>` : ''}</button></div>
       </div>`,
      'home',
    );
  }

  showLevels(save: Save): void {
    const next = nextLevel(save);
    const worlds = WORLDS.map((w, i) => {
      const first = i * LEVELS_PER_WORLD + 1;
      const open = next >= first;
      const chips = Array.from({ length: LEVELS_PER_WORLD }, (_, k) => {
        const id = first + k;
        const state = id <= save.cleared ? 'done' : id === next ? 'now' : 'locked';
        return state === 'locked'
          ? `<span class="chip locked" aria-label="Level ${id}, locked">${id}</span>`
          : `<button class="chip ${state}" data-do="play" data-arg="${id}" aria-label="Play level ${id}">${id}</button>`;
      }).join('');
      return `<section class="world${open ? '' : ' closed'}" style="background-image:url(${PICTURES[w.id]})"><div class="row"><h2>${w.name}</h2>${open ? '' : `<em>Clear level ${first - 1}</em>`}</div><div class="chips">${chips}</div></section>`;
    }).join('');
    this.show(
      `<div class="page"><header><button class="icon back" data-do="quit" aria-label="Back to home"><svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><path d="M14 3l-8 8 8 8" fill="none" stroke="#2a1a45" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h1>Levels</h1></header>${worlds}</div>`,
      'levels',
    );
  }

  showPause(save: Save): void {
    this.show(
      `<div class="card"><h2>Paused</h2><button class="big" data-do="resume">Keep going</button>
       <div class="pair"><button class="plain" data-do="sound">Sound: ${save.muted ? 'off' : 'on'}</button><button class="plain" data-do="quit">Main menu</button></div></div>`,
      'dim',
    );
  }

  showEnd(sim: Sim, save: Save, newBest: boolean): void {
    this.hud.hidden = true;
    const { level } = sim;
    const won = sim.over === 'won';
    const finished = won && level.id === LEVEL_COUNT;
    const line = (name: string, value: string) => `<div class="line"><span>${name}</span><b>${value}</b></div>`;
    let title = 'Squad wiped out';
    let note = '';
    if (level.endless) note = newBest ? `Wave ${sim.wave}. That is a new best!` : `You reached wave ${sim.wave}. Your best is ${save.endlessBest}.`;
    else if (finished) [title, note] = ['The city is saved!', 'You beat every level. Endless mode is waiting.'];
    else if (won) title = `${level.name} cleared!`;
    else if (sim.boss?.data.final) note = `${BOSS_NAMES[sim.boss.data.who]} had ${shortNumber(sim.boss.hp)} HP left`;
    else note = `You got ${Math.min(99, Math.floor(sim.progress * 100))}% of the way through ${level.name.toLowerCase()}`;

    const canBuy = (['damage', 'fireRate'] as const).some((k) => (costOf(k, save[k]) ?? Infinity) <= save.coins);
    const main = won && !finished
      ? `<button class="big" data-do="play" data-arg="${level.id + 1}">Next level</button>`
      : `<button class="big" data-do="play" data-arg="${level.id}">${won ? 'Play again' : 'Try again'}</button>`;
    const buttons = `${main}<button class="plain" data-do="quit">Main menu${canBuy ? '<small>Upgrade ready</small>' : ''}</button>`;
    this.show(
      `<div class="card"><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}
        <div class="lines">
          ${won ? line('Soldiers left', String(sim.soldiers.length)) : ''}
          ${line('Zombies beaten', String(sim.kills))}
          ${line(won ? 'Coins earned' : 'Coins kept', `${COIN}${sim.coins.toLocaleString('en-US')}`)}
          ${line('Total coins', `${COIN}${save.coins.toLocaleString('en-US')}`)}
        </div>${buttons}</div>`,
      'end',
    );
  }
}
