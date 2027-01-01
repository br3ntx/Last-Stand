// The bars and menus of the pixel version. Everything is sized in game pixels: see --px in style.css.
import back from './assets/icon-back.png';
import coin from './assets/icon-coin.png';
import damage from './assets/icon-damage.png';
import helmet from './assets/icon-helmet.png';
import medal from './assets/icon-medal.png';
import pause from './assets/icon-pause.png';
import rate from './assets/icon-rate.png';
import skull from './assets/icon-skull.png';
import skullFinal from './assets/icon-skull_final.png';
import soundOff from './assets/icon-sound_off.png';
import soundOn from './assets/icon-sound_on.png';
import { shortNumber, type FloatStyle } from '../format.ts';
import type { Menus } from '../game.ts';
import { BOSS_NAMES, LEVELS_PER_WORLD, WORLDS } from '../levels.ts';
import type { Save } from '../save.ts';
import type { Sim } from '../sim.ts';
import { costOf, UPGRADES, valueAt, type UpgradeKind } from '../upgrades.ts';

const icon = (url: string, w: number, h: number) => `<img class="art" src="${url}" alt="" style="--w:${w};--h:${h}">`;
const COIN = `<i class="coin" style="background-image:url(${coin})"></i>`;
const ICONS: Record<UpgradeKind, string> = { damage: icon(damage, 10, 10), fireRate: icon(rate, 10, 10) };
const BARS = 10;

const showValue = (kind: UpgradeKind, level: number) => {
  const v = valueAt(kind, level);
  return kind === 'damage' ? (v < 100 ? v.toFixed(1) : v.toFixed(0)) : v.toFixed(2);
};
const price = (n: number) => (n < 10000 ? n.toLocaleString('en-US') : shortNumber(n));

export class PixelMenus implements Menus {
  onPlay: (target: number) => void = () => {};
  onPause: () => void = () => {};
  onResume: () => void = () => {};
  onQuit: () => void = () => {};
  onLevels: () => void = () => {};
  onBuy: (kind: UpgradeKind) => void = () => {};
  onSound: () => void = () => {};

  private levels: number;
  private hud: HTMLElement;
  private panel: HTMLElement;
  private floats: HTMLElement;
  private hurtFrame: HTMLElement;
  private parts: Record<string, HTMLElement>;

  constructor(root: HTMLElement, levels: number) {
    this.levels = levels;
    root.innerHTML = `
      <div class="hurt" aria-hidden="true"></div>
      <div class="hud" hidden>
        <div class="bar">
          <button class="square" data-do="pause" aria-label="Pause">${icon(pause, 6, 7)}</button>
          <div class="progress"><div class="label"><span data-part="level"></span></div><div class="track"><b data-part="fill"></b><div data-part="marks"></div></div></div>
          <div class="money">${COIN}<span data-part="coins">0</span></div>
        </div>
        <div class="boss" data-part="boss" hidden><div><span data-part="name"></span><span data-part="hp"></span></div><div class="track"><b data-part="life"></b></div></div>
        <div class="crew">${icon(helmet, 9, 8)}<span>x<span data-part="count"></span></span></div>
        <div class="medals" data-part="medals"></div>
        <div class="hint" data-part="hint"></div>
      </div>
      <div class="floats" aria-hidden="true"></div>
      <div class="panel" hidden></div>`;
    const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    this.hud = find('.hud');
    this.panel = find('.panel');
    this.floats = find('.floats');
    this.hurtFrame = find('.hurt');
    this.parts = Object.fromEntries([...root.querySelectorAll<HTMLElement>('[data-part]')].map((el) => [el.dataset.part!, el]));
    root.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (!button) return;
      const { do: action, arg } = button.dataset;
      if (action === 'play') this.onPlay(Number(arg));
      if (action === 'pause') this.onPause();
      if (action === 'resume') this.onResume();
      if (action === 'quit') this.onQuit();
      if (action === 'levels') this.onLevels();
      if (action === 'sound') this.onSound();
      if (action === 'buy') this.onBuy(arg as UpgradeKind);
    });
  }

  private next(save: Save): number {
    return Math.min(this.levels, save.cleared + 1);
  }

  // ------------------------------------------------------------ during a run

  startRun(sim: Sim, touch: boolean, save: Save): void {
    const { level } = sim;
    const p = this.parts;
    this.panel.hidden = true;
    this.hud.hidden = false;
    this.floats.replaceChildren();
    p.level.innerHTML = `LEVEL <em>${level.id}</em>`;
    p.marks.innerHTML = level.bosses
      .map((b) => `<i style="left:${(b.at / level.length) * 100}%">${icon(b.final ? skullFinal : skull, 7, 6)}</i>`)
      .join('');
    p.medals.innerHTML = icon(medal, 7, 8).repeat(Math.min(5, level.id));
    p.hint.textContent = touch ? 'DRAG TO SWITCH LANES' : 'MOVE THE MOUSE OR PRESS A AND D';
    p.hint.classList.toggle('gone', save.cleared > 1);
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
  /** Red edges when you lose someone. */
  hurt(): void {
    this.hurtFrame.classList.remove('on');
    void this.hurtFrame.offsetWidth;
    this.hurtFrame.classList.add('on');
  }

  update(sim: Sim): void {
    const p = this.parts;
    p.fill.style.width = `${sim.over === 'won' ? 100 : sim.progress * 100}%`;
    p.coins.textContent = sim.coins.toLocaleString('en-US');
    p.count.textContent = String(sim.soldiers.length);
    const { boss } = sim;
    p.boss.hidden = !boss;
    if (!boss) return;
    p.name.textContent = BOSS_NAMES[boss.data.who].toUpperCase();
    p.hp.textContent = Math.max(0, Math.ceil(boss.hp)).toLocaleString('en-US');
    p.life.style.width = `${(Math.max(0, boss.hp) / boss.maxHp) * 100}%`;
  }

  float(text: string, style: FloatStyle, x: number, y: number): void {
    const el = document.createElement('div');
    el.className = `float ${style}`;
    el.textContent = text.toUpperCase();
    el.style.left = `${x}px`;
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
    return `<button class="square" data-do="sound" aria-label="${save.muted ? 'Turn sound on' : 'Turn sound off'}">${icon(save.muted ? soundOff : soundOn, 9, 7)}</button>`;
  }

  showHome(save: Save): void {
    this.hud.hidden = true;
    const card = (kind: UpgradeKind) => {
      const level = save[kind];
      const cost = costOf(kind, level);
      const { name } = UPGRADES[kind];
      const poor = cost === null || cost > save.coins;
      const filled = cost === null ? BARS : (level - 1) % BARS;
      const bars = Array.from({ length: BARS }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
      return `<div class="upgrade"><div class="name">${ICONS[kind]}<span>${name.toUpperCase()}</span><em>LV${level}</em></div>
        <div class="bars">${bars}</div>
        <div class="value"><span>${showValue(kind, level)}</span>${cost === null ? '' : `<span class="next">&gt; ${showValue(kind, level + 1)}</span>`}</div>
        <button class="buy${poor ? ' poor' : ''}" data-do="buy" data-arg="${kind}" aria-label="Upgrade ${name}${cost === null ? ', maxed out' : ` for ${cost} coins`}">${cost === null ? 'MAX' : `${COIN}${price(cost)}`}</button></div>`;
    };
    const next = this.next(save);
    this.show(
      `<h1 class="hidden">Last Stand</h1>
       <div class="corner"><div class="money">${COIN}<span>${save.coins.toLocaleString('en-US')}</span></div>${this.soundButton(save)}</div>
       <div class="menu">
         <div class="pair">${card('damage')}${card('fireRate')}</div>
         <button class="big" data-do="play" data-arg="${next}">PLAY <em>LEVEL ${next}</em></button>
         <div class="pair"><button class="plain" data-do="levels">LEVELS</button><button class="plain" disabled>ENDLESS<small>SOON</small></button></div>
       </div>`,
      'home',
    );
  }

  showLevels(save: Save): void {
    const next = this.next(save);
    const worlds = WORLDS.map((world, i) => {
      const first = i * LEVELS_PER_WORLD + 1;
      if (first > this.levels) return `<section class="world soon ${world.id}"><h2>${world.name.toUpperCase()}</h2><small>PIXEL ART COMING SOON</small></section>`;
      const chips = Array.from({ length: LEVELS_PER_WORLD }, (_, k) => {
        const id = first + k;
        if (id > next) return `<span class="chip locked" aria-label="Level ${id}, locked">${id}</span>`;
        return `<button class="chip ${id <= save.cleared ? 'done' : 'now'}" data-do="play" data-arg="${id}" aria-label="Play level ${id}">${id}</button>`;
      }).join('');
      return `<section class="world ${world.id}"><h2>${world.name.toUpperCase()}</h2><div class="chips">${chips}</div></section>`;
    }).join('');
    this.show(
      `<div class="page"><header><button class="square" data-do="quit" aria-label="Back to home">${icon(back, 5, 7)}</button><h1>LEVELS</h1></header>${worlds}</div>`,
      'levels',
    );
  }

  showPause(save: Save): void {
    this.show(
      `<div class="card"><h2>PAUSED</h2><button class="big" data-do="resume">KEEP GOING</button>
       <button class="plain" data-do="sound">SOUND: ${save.muted ? 'OFF' : 'ON'}</button><button class="plain" data-do="quit">MAIN MENU</button></div>`,
      'dim',
    );
  }

  showEnd(sim: Sim, save: Save): void {
    this.hud.hidden = true;
    const { level } = sim;
    const won = sim.over === 'won';
    const finished = won && level.id >= this.levels;
    let note = '';
    if (finished) note = 'YOU SAVED THE BRIDGE. THE NEXT WORLDS ARE STILL BEING DRAWN.';
    else if (!won && sim.boss?.data.final) note = `${BOSS_NAMES[sim.boss.data.who].toUpperCase()} HAD ${shortNumber(sim.boss.hp)} HP LEFT`;
    else if (!won) note = `YOU GOT ${Math.min(99, Math.floor(sim.progress * 100))}% OF THE WAY`;
    const line = (name: string, value: string) => `<div class="line"><span>${name}</span><b>${value}</b></div>`;
    const canBuy = (['damage', 'fireRate'] as const).some((k) => (costOf(k, save[k]) ?? Infinity) <= save.coins);
    const main = won && !finished
      ? `<button class="big" data-do="play" data-arg="${level.id + 1}">NEXT LEVEL</button>`
      : `<button class="big" data-do="play" data-arg="${level.id}">${won ? 'PLAY AGAIN' : 'TRY AGAIN'}</button>`;
    this.show(
      `<div class="card"><h2 class="${won ? 'won' : 'lost'}">${won ? `LEVEL ${level.id}<br>CLEARED!` : 'SQUAD<br>WIPED OUT'}</h2>${note ? `<p>${note}</p>` : ''}
        <div class="lines">
          ${won ? line('SOLDIERS LEFT', String(sim.soldiers.length)) : ''}
          ${line('ZOMBIES BEATEN', String(sim.kills))}
          ${line(won ? 'COINS EARNED' : 'COINS KEPT', `${COIN}${sim.coins.toLocaleString('en-US')}`)}
          ${line('TOTAL COINS', `${COIN}${save.coins.toLocaleString('en-US')}`)}
        </div>${main}<button class="plain" data-do="quit">MAIN MENU${canBuy ? '<small>UPGRADE READY</small>' : ''}</button></div>`,
      'dim end',
    );
  }
}
