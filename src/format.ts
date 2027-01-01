/** The kinds of numbers and words that float up over the road. */
export type FloatStyle = 'gain' | 'loss' | 'gun';

/** Shortens big numbers: 950 stays 950, 1240 becomes 1.2K. */
export function shortNumber(n: number): string {
  const v = Math.max(0, Math.ceil(n));
  if (v < 1000) return String(v);
  return `${(Math.floor(v / 100) / 10).toFixed(v < 10000 ? 1 : 0).replace('.0', '')}K`;
}
