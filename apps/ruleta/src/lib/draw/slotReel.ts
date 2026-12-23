import { easeOutCubic, type Easing } from "./easing.ts";

/**
 * Slot reel plan: the reel scrolls `steps` names forward from `startIndex`
 * and stops exactly on `winnerIndex`. Names repeat when the pool is shorter
 * than the run, like a real reel.
 */
export type SlotReelPlan = {
  startIndex: number;
  steps: number;
  count: number;
};

export function planSlotReel(
  count: number,
  winnerIndex: number,
  steps: number,
): SlotReelPlan {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`count must be a positive integer, got ${count}`);
  }
  if (
    !Number.isInteger(winnerIndex) ||
    winnerIndex < 0 ||
    winnerIndex >= count
  ) {
    throw new RangeError(
      `winnerIndex ${winnerIndex} out of range [0, ${count})`,
    );
  }
  const s = Math.max(0, Math.floor(steps));
  const startIndex = (((winnerIndex - s) % count) + count) % count;
  return { startIndex, steps: s, count };
}

/**
 * Next spin of a reel already resting on `fromIndex`: it starts there (no
 * jump) and scrolls at least `minSteps` names, stopping on `winnerIndex`.
 */
export function planSlotReelFrom(
  count: number,
  fromIndex: number,
  winnerIndex: number,
  minSteps: number,
): SlotReelPlan {
  planSlotReel(count, winnerIndex, 0);
  if (!Number.isInteger(fromIndex) || fromIndex < 0 || fromIndex >= count) {
    throw new RangeError(`fromIndex ${fromIndex} out of range [0, ${count})`);
  }
  const min = Math.max(0, Math.floor(minSteps));
  const extra = (((winnerIndex - fromIndex - min) % count) + count) % count;
  return { startIndex: fromIndex, steps: min + extra, count };
}

/** Continuous reel position (in names) at normalised time t. */
export function slotPositionAt(
  plan: SlotReelPlan,
  t: number,
  ease: Easing = easeOutCubic,
): number {
  return plan.steps * ease(t);
}

/** Pool index shown at an integer offset from the reel position. */
export function slotIndexAt(plan: SlotReelPlan, position: number): number {
  const i = plan.startIndex + Math.floor(position);
  return ((i % plan.count) + plan.count) % plan.count;
}

/**
 * Font size (px) that fits a name into `containerWidthPx`, given
 * `textWidthAt1px` — that name's rendered width at a 1px font size (e.g.
 * from canvas `measureText` with the real, loaded font). Text width scales
 * ~linearly with font size, so dividing the available width by the 1px
 * measurement gives the exact size that fills it, for any font and any
 * accented or wide characters — unlike a character-count guess, which only
 * holds for the font it was tuned against. Clamped to `[minFontPx,
 * maxFontPx]`; callers should let the name wrap instead of shrinking past
 * `minFontPx`.
 */
export function fitFontSize(
  textWidthAt1px: number,
  containerWidthPx: number,
  minFontPx: number,
  maxFontPx: number,
): number {
  if (maxFontPx <= 0) return 0;
  if (textWidthAt1px <= 0 || containerWidthPx <= 0) return maxFontPx;
  const ideal = containerWidthPx / textWidthAt1px;
  return Math.min(maxFontPx, Math.max(minFontPx, ideal));
}
