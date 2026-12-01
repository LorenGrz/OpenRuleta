/** Prize and N of the batch draw bar, as pure rules (no React, no config
 *  imports; tested with node:test). `useBatchSetup` holds the raw state. */

import { fill } from "./fill.ts";

/** The fields of a catalog prize the draw bar needs. */
type SetupPrize = { id: string; remaining: number };

/** `<select>` value of the "no prize from the list" option (prize ids are uuids). */
export const FREE_DRAW = "free";

/** What the operator touched; null means "follow the default". */
export type BatchSetupState = {
  /** A prize id, {@link FREE_DRAW}, or null when nothing was picked yet. */
  choice: string | null;
  /** Raw text of the N input, or null while untouched (N follows the max). */
  countDraft: string | null;
};

export type ResolvedBatchSetup<P extends SetupPrize> = {
  /** Prize the next spin draws, or null for the single-winner free draw. */
  prize: P | null;
  /** The prize is chosen but has no units left: nothing can be drawn (no spin). */
  soldOut: boolean;
  /** Value of the prize `<select>`: a prize id or {@link FREE_DRAW}. */
  selectValue: string;
  /** Most winners the next spin can draw: min(units left, pool); 0 without a prize. */
  max: number;
  /** Text the N input shows. */
  countValue: string;
  /** N to draw, or null when the input does not hold a whole number >= 1. */
  count: number | null;
};

/**
 * Resolves the draw bar:
 * - The prize is the chosen one, even when it ran out (`soldOut`: it stays
 *   chosen and blocks the spin, it never jumps to another prize by itself).
 *   With nothing chosen yet (or a chosen prize no longer in the catalog) it is
 *   the first prize with units left, and the free draw when none has any.
 *   {@link FREE_DRAW} always wins.
 * - `max` = min(units left, pool size).
 * - N defaults to `max`; a typed N above `max` is capped to it; an empty,
 *   zero, negative or decimal N gives `count: null`.
 */
export function resolveBatchSetup<P extends SetupPrize>(
  prizes: readonly P[],
  poolSize: number,
  state: BatchSetupState,
): ResolvedBatchSetup<P> {
  const { choice, countDraft } = state;
  const chosen =
    choice !== null && choice !== FREE_DRAW
      ? prizes.find((p) => p.id === choice)
      : undefined;
  const firstAvailable = prizes.find((p) => p.remaining > 0);
  const prize =
    choice === FREE_DRAW ? null : (chosen ?? firstAvailable ?? null);
  const soldOut = prize !== null && prize.remaining <= 0;
  const max = prize ? Math.max(0, Math.min(prize.remaining, poolSize)) : 0;

  // Number("") is 0, so an empty input is invalid too.
  const parsed = countDraft === null ? max : Number(countDraft);
  const count =
    max >= 1 && Number.isInteger(parsed) && parsed >= 1
      ? Math.min(parsed, max)
      : null;

  return {
    prize,
    soldOut,
    selectValue: prize?.id ?? FREE_DRAW,
    max,
    countValue: countDraft ?? String(max),
    count,
  };
}

/**
 * The prize choice once a batch of `drawnPrizeId` is confirmed: the drawn
 * prize becomes the explicit choice, so when the confirm used its last units
 * it stays chosen (sold out, no spin) instead of the default jumping to the
 * next prize with units left. Without a drawn prize the choice is kept.
 */
export function choiceAfterConfirm(
  prevChoice: string | null,
  drawnPrizeId: string | null,
): string | null {
  return drawnPrizeId ?? prevChoice;
}

/**
 * The N draft after the input loses focus: back to "follow the max" (null)
 * when N is invalid or equals the max, else the N actually used.
 */
export function normalizedCountDraft(
  setup: Pick<ResolvedBatchSetup<SetupPrize>, "count" | "max">,
): string | null {
  return setup.count === null || setup.count === setup.max
    ? null
    : String(setup.count);
}

/** The draw bar's config texts the rules below fill in. */
export type DrawBarMessages = {
  /** Placeholders: {name}, {left}. */
  prizeOption: string;
  /** Placeholder: {name}. */
  soldOutOption: string;
  /** Placeholder: {left}. */
  countLeftLabel: string;
  /** Placeholder: {name}. */
  chosenPrize: string;
};

type NamedPrize = SetupPrize & { name: string };

/**
 * Text of a prize's `<option>`. The chosen one shows only the name, so a
 * narrow select still fits it (its units left go on the count label); the
 * others add their units left, or that none are left.
 */
export function prizeOptionText(
  prize: NamedPrize,
  selectValue: string,
  messages: Pick<DrawBarMessages, "prizeOption" | "soldOutOption">,
): string {
  if (prize.id === selectValue) return prize.name;
  return prize.remaining > 0
    ? fill(messages.prizeOption, { name: prize.name, left: prize.remaining })
    : fill(messages.soldOutOption, { name: prize.name });
}

/**
 * Visible label of the N input, with the chosen prize's units left; null
 * when the input is not shown (free draw, or the prize is sold out).
 */
export function countLabelText(
  setup: Pick<ResolvedBatchSetup<SetupPrize>, "prize" | "soldOut">,
  messages: Pick<DrawBarMessages, "countLeftLabel">,
): string | null {
  if (!setup.prize || setup.soldOut) return null;
  return fill(messages.countLeftLabel, { left: setup.prize.remaining });
}

/**
 * The chosen prize's whole name for the line under the bar; null for the
 * free draw and for a sold-out prize (soldOutHint names that one).
 */
export function chosenPrizeText(
  setup: Pick<ResolvedBatchSetup<NamedPrize>, "prize" | "soldOut">,
  messages: Pick<DrawBarMessages, "chosenPrize">,
): string | null {
  if (!setup.prize || setup.soldOut) return null;
  return fill(messages.chosenPrize, { name: setup.prize.name });
}
