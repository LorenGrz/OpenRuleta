"use client";

import { useCallback, useReducer, useRef, useState } from "react";

import { siteConfig } from "@openruleta/config";

import {
  assignPrizeBatch,
  PrizeCatalogApiError,
  type Participant,
  type Prize,
} from "@/lib/api";
import {
  batchReducer,
  beginConfirm,
  confirmErrorMessage,
  emptyBatchState,
  type BatchOf,
} from "@/lib/batchDrawState";
import {
  choiceAfterConfirm,
  normalizedCountDraft,
  resolveBatchSetup,
  type BatchSetupState,
} from "@/lib/batchSetup";

export { FREE_DRAW } from "@/lib/batchSetup";
export { filledSlots } from "@/lib/batchDrawState";

const m = siteConfig.ruleta.batchDraw.messages;

/** A drawn batch awaiting confirmation (see `lib/batchDrawState.ts`). */
export type Batch = BatchOf<Prize, Participant>;

export type ConfirmResult = "confirmed" | "failed" | "ignored";

export type BatchDraw = {
  /** The batch on stage (reveal open), or null. */
  batch: Batch | null;
  /** Config message of the last failed confirm; cleared on retry or discard. */
  error: string | null;
  /** True while the confirm request is in flight. */
  confirming: boolean;
  /** Puts a drawn batch on stage. */
  open: (prize: Prize, slots: Batch["slots"]) => void;
  /**
   * Redraws the place at `index` from `pool`, leaving out the batch and
   * `absentIds` (the absentee included). The replacement is picked inside
   * the state update, from the latest batch, so two quick clicks on different
   * cards never pick the same person. Empty place when nobody is left;
   * clears `error`. Ignored while confirming or with no batch.
   */
  replaceSlot: (
    index: number,
    pool: readonly Participant[],
    absentIds: Iterable<string>,
  ) => void;
  /** Drops the batch (nobody wins); ignored while confirming. */
  discard: () => void;
  /**
   * Assigns the prize to every filled slot in one atomic call. `"ignored"`
   * when there is no batch, every slot is empty, or a confirm is already in
   * flight (double click). Keeps the batch on screen when it fails.
   */
  confirm: () => Promise<ConfirmResult>;
};

/**
 * State of the batch reveal: open, replace a place, discard and confirm
 * (`/api/winners/batch`). The rules live in `lib/batchDrawState.ts`.
 */
export function useBatchDraw(): BatchDraw {
  const [state, dispatch] = useReducer(
    batchReducer<Prize, Participant>,
    undefined,
    () => emptyBatchState<Prize, Participant>(),
  );
  // Synchronous guard: two clicks in the same frame both see `confirming`
  // still false, the ref does not.
  const inFlightRef = useRef(false);

  const open = useCallback(
    (prize: Prize, slots: Batch["slots"]) =>
      dispatch({ type: "open", prize, slots }),
    [],
  );

  const replaceSlot = useCallback(
    (
      index: number,
      pool: readonly Participant[],
      absentIds: Iterable<string>,
    ) => {
      if (inFlightRef.current) return;
      // The randomness is drawn here, outside the reducer, and travels in
      // the action as a seed.
      const seed = Math.floor(Math.random() * 0x100000000);
      dispatch({ type: "redraw", index, pool, absentIds, seed });
    },
    [],
  );

  const discard = useCallback(() => {
    if (inFlightRef.current) return;
    dispatch({ type: "discard" });
  }, []);

  const confirm = useCallback(async (): Promise<ConfirmResult> => {
    const start = beginConfirm(state, inFlightRef.current);
    if (start.kind === "ignored") return "ignored";
    inFlightRef.current = true;
    dispatch({ type: "confirmStart" });
    try {
      await assignPrizeBatch(start.prizeId, start.participantIds);
      dispatch({ type: "confirmSucceeded" });
      return "confirmed";
    } catch (err) {
      const code = err instanceof PrizeCatalogApiError ? err.code : null;
      dispatch({ type: "confirmFailed", error: confirmErrorMessage(code, m) });
      return "failed";
    } finally {
      inFlightRef.current = false;
    }
  }, [state]);

  return {
    batch: state.batch,
    error: state.error,
    confirming: state.confirming,
    open,
    replaceSlot,
    discard,
    confirm,
  };
}

export type BatchSetup = {
  /** Prize the next spin draws, or null for the single-winner free draw. */
  prize: Prize | null;
  /** The chosen prize has no units left: it stays chosen and blocks the spin. */
  soldOut: boolean;
  /** Value of the prize `<select>`: a prize id or `FREE_DRAW`. */
  selectValue: string;
  /** Most winners the next spin can draw: min(units left, pool). */
  max: number;
  /** Raw value of the N input. */
  countValue: string;
  /** N to draw, or null when the input does not hold a whole number >= 1. */
  count: number | null;
  selectPrize: (value: string) => void;
  setCountValue: (value: string) => void;
  /** Rewrites the input with the N actually used (on blur). */
  normalizeCount: () => void;
  /** After a confirmed batch: its prize becomes the choice, N back to its max. */
  batchConfirmed: (drawnPrizeId: string | null) => void;
};

/**
 * Prize and N of the draw bar; the rules are `resolveBatchSetup` in
 * `lib/batchSetup.ts`. Changing the prize resets N to its max.
 */
export function useBatchSetup(prizes: Prize[], poolSize: number): BatchSetup {
  const [state, setState] = useState<BatchSetupState>({
    choice: null,
    countDraft: null,
  });
  const setup = resolveBatchSetup(prizes, poolSize, state);

  const selectPrize = useCallback(
    (value: string) => setState({ choice: value, countDraft: null }),
    [],
  );
  const setCountValue = useCallback(
    (value: string) => setState((s) => ({ ...s, countDraft: value })),
    [],
  );

  const batchConfirmed = useCallback(
    (drawnPrizeId: string | null) =>
      setState((s) => ({
        choice: choiceAfterConfirm(s.choice, drawnPrizeId),
        countDraft: null,
      })),
    [],
  );

  function normalizeCount() {
    setState((s) => ({ ...s, countDraft: normalizedCountDraft(setup) }));
  }

  return {
    ...setup,
    selectPrize,
    setCountValue,
    normalizeCount,
    batchConfirmed,
  };
}
