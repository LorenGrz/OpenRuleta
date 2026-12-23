/**
 * Timing of a multi-winner draw: one animation step per winner, in draw
 * order. The first step keeps the mode's own (long) duration; the follow-ups
 * are short and shrink so a big batch still fits a time budget (the operator
 * can skip the rest anyway).
 */

/** One step: the animation towards a winner, then the pause on it. */
export type DrawStep = { spinMs: number; holdMs: number };

export type DrawStepOptions = {
  /** Longest follow-up step (spin + hold). */
  maxMs?: number;
  /** Shortest follow-up step (spin + hold), whatever the budget says. */
  minMs?: number;
  /** Time all the follow-up steps together aim to fit in. */
  budgetMs?: number;
};

export const FOLLOW_UP_MAX_MS = 1500;
export const FOLLOW_UP_MIN_MS = 400;
export const FOLLOW_UP_BUDGET_MS = 20_000;
/** Share of a follow-up step spent paused on its winner. */
const FOLLOW_UP_HOLD_RATIO = 0.3;

/**
 * Steps for `count` winners. Step 0 is `{ spinMs, holdMs }` as given, so a
 * single winner animates exactly as before. Each follow-up lasts
 * `budgetMs / (count - 1)`, clamped to `[minMs, maxMs]`. The last step keeps
 * `holdMs`: the pause before the result opens.
 */
export function planDrawSteps(
  count: number,
  spinMs: number,
  holdMs: number,
  {
    maxMs = FOLLOW_UP_MAX_MS,
    minMs = FOLLOW_UP_MIN_MS,
    budgetMs = FOLLOW_UP_BUDGET_MS,
  }: DrawStepOptions = {},
): DrawStep[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`count must be a positive integer, got ${count}`);
  }
  const steps: DrawStep[] = [{ spinMs, holdMs }];
  if (count === 1) return steps;
  const stepMs = Math.min(
    Math.max(minMs, maxMs),
    Math.max(minMs, budgetMs / (count - 1)),
  );
  const followHold = Math.round(stepMs * FOLLOW_UP_HOLD_RATIO);
  const followSpin = Math.round(stepMs) - followHold;
  for (let k = 1; k < count; k++) {
    steps.push({
      spinMs: followSpin,
      holdMs: k === count - 1 ? holdMs : followHold,
    });
  }
  return steps;
}

/** Whole length of a draw: every spin and every hold. */
export function drawStepsTotalMs(steps: readonly DrawStep[]): number {
  return steps.reduce((sum, s) => sum + s.spinMs + s.holdMs, 0);
}
