/** State of the batch reveal as a pure reducer plus its guards (no React, no
 *  config imports; tested with node:test). `useBatchDraw` wires it to the
 *  API; `RuletaClient` uses {@link planRedraw} for "Redraw" (absent) and
 *  "Donated". */

import { createRng } from "./draw/random.ts";
import { redrawSlot } from "./redrawSlot.ts";

type Entry = { id: string };

/**
 * A drawn batch awaiting confirmation. `slots` keeps the draw order (the
 * order the animation showed the winners in); a place is addressed by its index
 * and is `null` when it was redrawn with nobody left to draw.
 */
export type BatchOf<Z, P> = { prize: Z; slots: (P | null)[] };

export type BatchState<Z, P> = {
  /** The batch on stage (reveal open), or null. */
  batch: BatchOf<Z, P> | null;
  /** Message of the last failed confirm; cleared on open, replace, retry or discard. */
  error: string | null;
  /** True while the confirm request is in flight. */
  confirming: boolean;
  /**
   * Ids redrawn away from this batch ("Absent"). A redraw leaves them out
   * even when the caller's `absentIds` comes from a render that predates
   * the previous redraw.
   */
  absent: string[];
};

export type BatchAction<Z, P> =
  | { type: "open"; prize: Z; slots: (P | null)[] }
  | {
      type: "redraw";
      index: number;
      /** Who may be drawn (winners and skipped already left out). */
      pool: readonly P[];
      /** Absentees to leave out too (the skipped of the session). */
      absentIds: Iterable<string>;
      /**
       * Seed of this redraw's random pick, chosen by whoever dispatches it
       * (the reducer stays pure: same state and action, same result).
       */
      seed: number;
    }
  | { type: "discard" }
  | { type: "confirmStart" }
  | { type: "confirmSucceeded" }
  | { type: "confirmFailed"; error: string };

/** Nothing on stage. */
export function emptyBatchState<Z, P>(): BatchState<Z, P> {
  return { batch: null, error: null, confirming: false, absent: [] };
}

/**
 * - `open` puts a batch on stage.
 * - `redraw` replaces one place with {@link redrawSlot}, computed from the
 *   latest batch and every absentee of this batch (so two quick redraws never
 *   pick the same person, nor someone just marked absent); the place becomes
 *   empty with nobody left. Ignored while confirming, with no batch, an index
 *   out of range or an empty place.
 * - `discard` drops the batch (nobody wins); ignored while confirming.
 * - `confirmStart` / `confirmSucceeded` / `confirmFailed` follow the request:
 *   a failure (e.g. a 409) keeps the batch on stage with its error, so the
 *   reveal stays open; a success closes it.
 */
export function batchReducer<Z, P extends Entry>(
  state: BatchState<Z, P>,
  action: BatchAction<Z, P>,
): BatchState<Z, P> {
  switch (action.type) {
    case "open":
      return {
        batch: { prize: action.prize, slots: action.slots },
        error: null,
        confirming: false,
        absent: [],
      };
    case "redraw": {
      const { batch } = state;
      const leaving = batch?.slots[action.index];
      if (!batch || state.confirming || !leaving) return state;
      const absent = [...state.absent, leaving.id];
      const slots = redrawSlot(
        batch.slots,
        action.index,
        action.pool,
        new Set([...action.absentIds, ...absent]),
        createRng(action.seed),
      );
      return { ...state, batch: { ...batch, slots }, error: null, absent };
    }
    case "discard":
      return state.confirming ? state : emptyBatchState();
    case "confirmStart":
      return state.batch ? { ...state, confirming: true, error: null } : state;
    case "confirmSucceeded":
      return emptyBatchState();
    case "confirmFailed":
      return { ...state, confirming: false, error: action.error };
  }
}

/** The participants of the places still filled, in draw order. */
export function filledSlots<P>(slots: readonly (P | null)[]): P[] {
  return slots.filter((p): p is P => p !== null);
}

export type ConfirmStart =
  | { kind: "ignored" }
  | { kind: "start"; prizeId: string; participantIds: string[] };

/**
 * Whether a "Confirm all" click may send a request. `inFlight` is the
 * synchronous guard (a ref): two clicks in the same frame both see
 * `state.confirming` still false, the ref does not. Ignored with no batch,
 * every place empty, or a confirm already running.
 */
export function beginConfirm<Z extends Entry, P extends Entry>(
  state: BatchState<Z, P>,
  inFlight: boolean,
): ConfirmStart {
  if (!state.batch || inFlight || state.confirming) return { kind: "ignored" };
  const winners = filledSlots(state.batch.slots);
  if (winners.length === 0) return { kind: "ignored" };
  return {
    kind: "start",
    prizeId: state.batch.prize.id,
    participantIds: winners.map((p) => p.id),
  };
}

export type ConfirmErrorMessages = {
  errorOutOfStock: string;
  errorAlreadyWon: string;
  errorConfirmFailed: string;
};

/** The message for a failed confirm, from the API error `code` (null if none). */
export function confirmErrorMessage(
  code: string | null,
  messages: ConfirmErrorMessages,
): string {
  if (code === "out_of_stock") return messages.errorOutOfStock;
  if (code === "already_won") return messages.errorAlreadyWon;
  return messages.errorConfirmFailed;
}

/**
 * Why a place is redrawn: its winner is `absent` (out of the draw for the
 * session) or `donated` the prize (out of this batch only: back in the pool
 * for the next prize).
 */
export type RedrawReason = "absent" | "donated";

export type RedrawPlan = {
  /** The participant leaving the place. */
  leavingId: string;
  /**
   * `skipIds` after the redraw (a new set: the input is not modified): with
   * the absentee added, unchanged for a donor.
   */
  skipIds: Set<string>;
};

/**
 * Plan of "Redraw" / "Donated" on the place at `index`. Either way the
 * batch itself keeps the leaver out of its later redraws (the reducer's
 * `absent`); only an absentee joins the skipped, so they stay out of the pool
 * for the session (a mode switch included). Null for an empty place or an
 * index out of range.
 */
export function planRedraw<P extends Entry>(
  slots: readonly (P | null)[],
  index: number,
  skipIds: ReadonlySet<string>,
  reason: RedrawReason,
): RedrawPlan | null {
  const leaving = Number.isInteger(index) ? slots[index] : undefined;
  if (!leaving) return null;
  const next = new Set(skipIds);
  if (reason === "absent") next.add(leaving.id);
  return { leavingId: leaving.id, skipIds: next };
}
