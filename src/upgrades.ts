// The two things you can buy on the home screen.
import { GUN } from './config.ts';

export type UpgradeKind = 'damage' | 'fireRate';
export type Gear = Record<UpgradeKind, number>;

export const UPGRADES: Record<UpgradeKind, { name: string; base: number; growth: number; max: number; cost: number; costGrowth: number }> = {
  /** growth: each level multiplies the last one. cost: price of level 2. */
  damage: { name: 'Damage', base: GUN.damage, growth: 1.14, max: 40, cost: 500, costGrowth: 1.21 },
  fireRate: { name: 'Fire rate', base: GUN.fireRate, growth: 1.055, max: 20, cost: 450, costGrowth: 1.26 },
};

export const STARTING_GEAR: Gear = { damage: 1, fireRate: 1 };

export function valueAt(kind: UpgradeKind, level: number): number {
  const u = UPGRADES[kind];
  return u.base * u.growth ** (level - 1);
}

/** Price of the next level, or null when it is maxed out. */
export function costOf(kind: UpgradeKind, level: number): number | null {
  const u = UPGRADES[kind];
  if (level >= u.max) return null;
  return Math.round((u.cost * u.costGrowth ** (level - 1)) / 10) * 10;
}
