/** Redraws one place of a batch ("Absent → redraw"). Pure: no React, no
 *  config imports (tested with node:test). */

import type { Rng } from "./draw/random.ts";
import { pickWinners } from "./pickWinners.ts";

/**
 * Returns a copy of `slots` with `slots[index]` replaced by one entry of
 * `pool` drawn with {@link pickWinners} (`n = 1`), leaving out everyone in
 * the batch (the one leaving included) and every id in `absentIds`.
 *
 * - When nobody is left to draw, the place becomes empty (`null`).
 * - An index out of range, or a place already empty, returns the slots
 *   unchanged.
 * - The other places keep their entries; the input is not modified.
 *
 * @param rng Defaults to `Math.random`; inject a seeded one (`createRng`) for
 *            a deterministic draw.
 */
export function redrawSlot<T extends { id: string }>(
  slots: readonly (T | null)[],
  index: number,
  pool: readonly T[],
  absentIds: Iterable<string>,
  rng: Rng = Math.random,
): (T | null)[] {
  const next = [...slots];
  if (!Number.isInteger(index) || index < 0 || index >= slots.length) {
    return next;
  }
  if (slots[index] === null) return next;

  const excluded = new Set(absentIds);
  for (const slot of slots) if (slot) excluded.add(slot.id);
  next[index] = pickWinners(pool, 1, excluded, rng)[0] ?? null;
  return next;
}
