// Remembers your progress in this browser.
import type { Gear } from './upgrades.ts';

const KEY = 'last-stand-save';

export interface Save extends Gear {
  coins: number;
  /** The highest level you have beaten. */
  cleared: number;
  /** Your best wave in endless mode. */
  endlessBest: number;
  muted: boolean;
  /** 0 to 10. */
  musicVolume: number;
  effectsVolume: number;
}

const EMPTY: Save = { coins: 0, cleared: 0, endlessBest: 0, muted: false, musicVolume: 7, effectsVolume: 8, damage: 1, fireRate: 1 };

export function load(): Save {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const save: Save = { ...EMPTY };
    for (const key of Object.keys(EMPTY) as (keyof Save)[]) {
      if (typeof old[key] === typeof EMPTY[key]) Object.assign(save, { [key]: old[key] });
    }
    // The first version only had one level and remembered whether you won it.
    if (old.won === true) save.cleared = Math.max(1, save.cleared);
    return save;
  } catch {
    return { ...EMPTY };
  }
}

export function store(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Private windows can refuse storage. The game still works, it just forgets.
  }
}
