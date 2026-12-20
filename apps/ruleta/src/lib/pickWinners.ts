/** Picks the winners of a batch draw. Pure: no React, no config imports
 *  (tested with node:test). */

import { shuffled, type Rng } from "./draw/random.ts";

/**
 * Draws up to `n` distinct entries of `pool`, leaving out every id in
 * `excludeIds`, in draw order (the first one is the winner the animation
 * lands on).
 *
 * - Never returns the same id twice, nor an excluded id.
 * - When `n` is larger than what is left after the exclusions, it returns
 *   every remaining entry (shuffled) instead of failing: callers cap `n`
 *   beforehand, so a shorter result only happens if the pool shrank.
 * - `n <= 0` (or nothing left to draw) returns `[]`.
 * - Returns the pool's own objects; the pool is not modified.
 *
 * Used for a whole batch (`excludeIds` empty) and for redrawing one place
 * (`n = 1`, excluding the current batch, the winners and the absentees).
 *
 * @param rng Defaults to `Math.random`; inject a seeded one (`createRng`) for
 *            a deterministic draw.
 */
export function pickWinners<T extends { id: string }>(
  pool: readonly T[],
  n: number,
  excludeIds: Iterable<string>,
  rng: Rng = Math.random,
): T[] {
  if (!(n > 0)) return [];
  const excluded = new Set(excludeIds);
  const seen = new Set<string>();
  const available = pool.filter((entry) => {
    if (excluded.has(entry.id) || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
  return shuffled(available, rng).slice(0, Math.floor(n));
}
