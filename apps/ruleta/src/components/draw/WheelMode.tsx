"use client";

import { useRef, useState, type ComponentProps } from "react";

import { siteConfig } from "@openruleta/config";

import { Wheel } from "@/components/Wheel";
import { planDrawSteps } from "@/lib/draw/drawSequence";
import { segmentCrossTimesMs, targetRotation } from "@/lib/draw/wheelTiming";

import type { DrawModeProps } from "./types";
import { useDrawRun, useSettleOnce } from "./useDrawRun";

const { wheelSpins, wheelDurationMs } = siteConfig.ruleta;
const REDUCED_DURATION_MS = 900;
/** Pause on each winner of a multi-winner draw before the next spin. */
const HOLD_MS = 600;
/** Full turns of a follow-up (short) spin. */
const FOLLOW_UP_SPINS = 1;
/** Ticks closer than this blur into noise at full speed. */
const MIN_TICK_GAP_MS = 28;
/** Safety net if `transitionend` never fires (hidden tab, zero-length move). */
const SETTLE_GRACE_MS = 400;

type Spin = { runId: number; from: number; to: number; durationMs: number };

type WheelModeProps = DrawModeProps &
  Pick<
    ComponentProps<typeof Wheel>,
    "fills" | "fullLabels" | "maxWidthClassName"
  >;

export function WheelMode({
  pool,
  winnerIndices,
  runId,
  onWinner,
  onSettled,
  stopped,
  sound,
  reducedMotion,
  fills,
  fullLabels,
  maxWidthClassName,
}: WheelModeProps) {
  const [rotation, setRotation] = useState(0);
  const [spin, setSpin] = useState<Spin | null>(null);
  const settleOnce = useSettleOnce();
  // Ends the spin in flight (its `transitionend`); set per step by the run.
  const stepEndRef = useRef<(() => void) | null>(null);
  const n = pool.length;

  useDrawRun(runId, winnerIndices !== null, stopped, () => {
    if (winnerIndices === null || winnerIndices.length === 0 || n === 0) {
      return;
    }
    const id = runId;
    const winners = winnerIndices;
    const firstMs = reducedMotion ? REDUCED_DURATION_MS : wheelDurationMs;
    const steps = planDrawSteps(
      winners.length,
      firstMs,
      HOLD_MS,
      reducedMotion ? { maxMs: REDUCED_DURATION_MS } : {},
    );
    let current = rotation;
    let frame = 0;
    let hold = 0;
    let stepFallback = 0;

    // One spin per winner: the first one long, the follow-ups short. The
    // last one settles the run at once (no hold), as a single spin always did.
    const startStep = (k: number) => {
      const durationMs = steps[k].spinMs;
      const spins = reducedMotion ? 1 : k === 0 ? wheelSpins : FOLLOW_UP_SPINS;
      const from = current;
      const to = targetRotation(
        from,
        winners[k],
        n,
        spins,
        Math.random() - 0.5,
      );
      current = to;
      let ended = false;
      const end = () => {
        if (ended) return;
        ended = true;
        window.clearTimeout(stepFallback);
        stepEndRef.current = null;
        sound.land();
        onWinner(k);
        if (k === winners.length - 1) {
          settleOnce(id, () => {
            setSpin(null);
            onSettled();
          });
          return;
        }
        hold = window.setTimeout(() => startStep(k + 1), steps[k].holdMs);
      };
      stepEndRef.current = end;

      sound.wheel(
        segmentCrossTimesMs(from, to, n, durationMs, MIN_TICK_GAP_MS),
      );
      frame = requestAnimationFrame(() => {
        setSpin({ runId: id, from, to, durationMs });
        setRotation(to);
      });
      stepFallback = window.setTimeout(end, durationMs + SETTLE_GRACE_MS);
    };
    startStep(0);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(hold);
      window.clearTimeout(stepFallback);
      if (stepEndRef.current) {
        // Stopped mid-spin (Skip, unmount): drop the ticks still queued.
        stepEndRef.current = null;
        sound.wheel([]);
      }
      setSpin(null);
    };
  });

  return (
    <Wheel
      entries={pool}
      rotation={rotation}
      durationMs={spin?.durationMs ?? wheelDurationMs}
      spinning={spin !== null}
      onSettled={() => stepEndRef.current?.()}
      fills={fills}
      fullLabels={fullLabels}
      maxWidthClassName={maxWidthClassName}
    />
  );
}
