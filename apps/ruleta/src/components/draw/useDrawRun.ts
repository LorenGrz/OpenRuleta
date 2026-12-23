"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/**
 * Runs `start` once per draw run (a new `runId` with winners) and its
 * cleanup on the next run, on unmount, or when the run is `stopped` (the
 * operator skipped it: the cleanup cancels the animation where it is).
 * `start` sees the latest props without restarting the animation when they
 * change mid-run.
 */
export function useDrawRun(
  runId: number,
  hasWinner: boolean,
  stopped: boolean,
  start: () => (() => void) | void,
): void {
  const onRun = useEffectEvent(start);
  const active = hasWinner && !stopped;
  useEffect(() => {
    if (!active) return;
    return onRun();
    // Only a new run (or a stop) restarts or ends the animation, not a pool
    // or prop change.
  }, [runId, active]);
}

/** Added to a mode's own nominal animation length for its backstop timeout
 *  (I3): the margin between the normal completion path and the moment a
 *  stalled run (e.g. a dropped rAF loop) is forced to settle instead. */
export const SETTLE_GRACE_MS = 400;

/**
 * Guards a draw mode's settle side effects (state resets, sound, `onSettled`)
 * so they run at most once per run id, whichever path reaches them first:
 * the mode's own animation-complete handler, or a backstop timeout (I3).
 */
export function useSettleOnce(): (id: number, run: () => void) => void {
  const settledRun = useRef(0);
  return (id, run) => {
    if (settledRun.current === id) return;
    settledRun.current = id;
    run();
  };
}
