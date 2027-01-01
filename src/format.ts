/** The kinds of numbers and words that float up over the road. */
export type FloatStyle = 'gain' | 'loss' | 'gun';

/** Shortens big numbers: 950 stays 950, 1240 becomes 1.2K, 1654000 becomes 1.7M. */
export function shortNumber(n: number): string {
  const v = Math.max(0, Math.ceil(n));
  if (v < 1000) return String(v);
  if (v >= 999500) return `${(v / 1e6).toFixed(v < 9.95e6 ? 1 : 0).replace('.0', '')}M`;
  return `${(Math.floor(v / 100) / 10).toFixed(v < 10000 ? 1 : 0).replace('.0', '')}K`;
}
