"use client";

import { useCallback, useRef, useState } from "react";

import { siteConfig } from "@openruleta/config";

import {
  assignPrizeBatch,
  PrizeCatalogApiError,
  type Participant,
  type Prize,
} from "@/lib/api";

const m = siteConfig.ruleta.batchDraw.messages;

/** `<select>` value of the "no prize from the list" option (prize ids are uuids). */
export const FREE_DRAW = "free";

/**
 * A drawn batch awaiting confirmation. `slots` keeps the draw order (slot 0
 * is the winner the animation landed on); a place is addressed by its index.
 * A place is `null` when it was redrawn with nobody left to draw.
 */
export type Batch = { prize: Prize; slots: (Participant | null)[] };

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
   * Puts `participant` (or an empty place) at `index`; clears `error`.
   * Ignored while confirming or with no batch.
   */
  replaceSlot: (index: number, participant: Participant | null) => void;
  /** Drops the batch (nobody wins); ignored while confirming. */
  discard: () => void;
  /**
   * Assigns the prize to every filled slot in one atomic call. `"ignored"`
   * when there is no batch, every slot is empty, or a confirm is already in
   * flight (double click). Keeps the batch on screen when it fails.
   */
  confirm: () => Promise<ConfirmResult>;
};

function confirmErrorText(err: unknown): string {
  if (err instanceof PrizeCatalogApiError) {
    if (err.code === "out_of_stock") return m.errorOutOfStock;
    if (err.code === "already_won") return m.errorAlreadyWon;
  }
  return m.errorConfirmFailed;
}

/** The participants of the places still filled, in draw order. */
export function filledSlots(slots: Batch["slots"]): Participant[] {
  return slots.filter((p): p is Participant => p !== null);
}

/**
 * State of the batch reveal: open, replace a place, discard and confirm
 * (`/api/winners/batch`).
 */
export function useBatchDraw(): BatchDraw {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Synchronous guard: two clicks in the same frame both see `confirming`
  // still false, the ref does not.
  const inFlightRef = useRef(false);

  const open = useCallback((prize: Prize, slots: Batch["slots"]) => {
    setError(null);
    setBatch({ prize, slots });
  }, []);

  const replaceSlot = useCallback(
    (index: number, participant: Participant | null) => {
      if (inFlightRef.current) return;
      setError(null);
      setBatch((current) => {
        if (!current || index < 0 || index >= current.slots.length) {
          return current;
        }
        const slots = [...current.slots];
        slots[index] = participant;
        return { ...current, slots };
      });
    },
    [],
  );

  const discard = useCallback(() => {
    if (inFlightRef.current) return;
    setError(null);
    setBatch(null);
  }, []);

  const confirm = useCallback(async (): Promise<ConfirmResult> => {
    if (!batch || inFlightRef.current) return "ignored";
    const winners = filledSlots(batch.slots);
    if (winners.length === 0) return "ignored";
    inFlightRef.current = true;
    setConfirming(true);
    setError(null);
    try {
      await assignPrizeBatch(
        batch.prize.id,
        winners.map((p) => p.id),
      );
      setBatch(null);
      return "confirmed";
    } catch (err) {
      setError(confirmErrorText(err));
      return "failed";
    } finally {
      inFlightRef.current = false;
      setConfirming(false);
    }
  }, [batch]);

  return { batch, error, confirming, open, replaceSlot, discard, confirm };
}

export type BatchSetup = {
  /** Prize the next spin draws, or null for the single-winner free draw. */
  prize: Prize | null;
  /** Value of the prize `<select>`: a prize id or {@link FREE_DRAW}. */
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
  /** Back to the default N (the max). */
  resetCount: () => void;
};

/**
 * Prize and N of the draw bar. By default the first prize with units left
 * (the free draw when none has any) and N = min(units left, pool). Changing
 * the prize resets N to its max; a chosen prize that runs out falls back to
 * the default.
 */
export function useBatchSetup(prizes: Prize[], poolSize: number): BatchSetup {
  // null = nothing picked yet: follow the default.
  const [choice, setChoice] = useState<string | null>(null);
  // null = untouched: N follows the max.
  const [countDraft, setCountDraft] = useState<string | null>(null);

  const available = prizes.filter((p) => p.remaining > 0);
  const chosen =
    choice !== null && choice !== FREE_DRAW
      ? available.find((p) => p.id === choice)
      : undefined;
  const prize = choice === FREE_DRAW ? null : (chosen ?? available[0] ?? null);
  const max = prize ? Math.max(0, Math.min(prize.remaining, poolSize)) : 0;

  const parsed = countDraft === null ? max : Number(countDraft);
  const count =
    max >= 1 && Number.isInteger(parsed) && parsed >= 1
      ? Math.min(parsed, max)
      : null;

  const selectPrize = useCallback((value: string) => {
    setChoice(value);
    setCountDraft(null);
  }, []);

  const resetCount = useCallback(() => setCountDraft(null), []);

  function normalizeCount() {
    setCountDraft(count === null || count === max ? null : String(count));
  }

  return {
    prize,
    selectValue: prize?.id ?? FREE_DRAW,
    max,
    countValue: countDraft ?? String(max),
    count,
    selectPrize,
    setCountValue: setCountDraft,
    normalizeCount,
    resetCount,
  };
}
