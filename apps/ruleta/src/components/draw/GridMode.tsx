"use client";

import { useRef, useState, type CSSProperties } from "react";

import { siteConfig } from "@openruleta/config";

import { drawStepsTotalMs, planDrawSteps } from "@/lib/draw/drawSequence";
import {
  fitGrid,
  GRID_NUMBER_FONT_EM,
  GRID_NUMBER_INSET_EM,
  gridNumberGutterEm,
  gridSweepOver,
  type GridHop,
} from "@/lib/draw/gridLayout";

import type { DrawModeProps } from "./types";
import { SETTLE_GRACE_MS, useDrawRun, useSettleOnce } from "./useDrawRun";
import { useElementSize } from "./useElementSize";

const { wheelDurationMs, drawModes } = siteConfig.ruleta;
const GAP = 8;
const REDUCED_DURATION_MS = 700;
const HOLD_MS = 700;
/** Sound ticks never play closer together than this, however fast the sweep. */
const TICK_MIN_GAP_MS = 28;

type Highlight = {
  runId: number;
  hops: GridHop[];
  step: number;
  done: boolean;
  /** Cards already won by the earlier sweeps of this run. */
  won: readonly number[];
};

export function GridMode({
  pool,
  winnerIndices,
  runId,
  onWinner,
  onSettled,
  stopped,
  sound,
  reducedMotion,
}: DrawModeProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(boxRef);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const settleOnce = useSettleOnce();
  const n = pool.length;

  useDrawRun(runId, winnerIndices !== null, stopped, () => {
    if (winnerIndices === null || winnerIndices.length === 0 || n === 0) {
      return;
    }
    const id = runId;
    const winners = winnerIndices;
    const steps = planDrawSteps(
      winners.length,
      reducedMotion ? REDUCED_DURATION_MS : wheelDurationMs,
      HOLD_MS,
      reducedMotion ? { maxMs: REDUCED_DURATION_MS + HOLD_MS } : {},
    );
    let frame = 0;
    let hold = 0;

    // One sweep per winner, over the cards nobody won yet this run; the
    // cards already won stay lit.
    const startSweep = (k: number) => {
      const won = winners.slice(0, k);
      const taken = new Set(won);
      const cards = [...Array(n).keys()].filter((i) => !taken.has(i));
      const hops = gridSweepOver(cards, winners[k], steps[k].spinMs);
      let step = -1;
      let startedAt: number | null = null;
      let lastTickAt = -Infinity;

      const tick = (now: number) => {
        startedAt ??= now;
        const elapsed = now - startedAt;
        let current = step;
        while (current + 1 < hops.length && hops[current + 1].atMs <= elapsed) {
          current++;
        }
        if (current !== step && current >= 0) {
          step = current;
          const done = current === hops.length - 1;
          setHighlight({ runId: id, hops, step: current, done, won });
          if (done) {
            sound.land();
            onWinner(k);
            hold = window.setTimeout(() => {
              if (k === winners.length - 1) settleOnce(id, onSettled);
              else startSweep(k + 1);
            }, steps[k].holdMs);
            return;
          }
          // Throttled (I-grid): at the sweep's fastest, several hops land per
          // animation frame; without this the tick would saturate into noise.
          if (now - lastTickAt >= TICK_MIN_GAP_MS) {
            sound.tick();
            lastTickAt = now;
          }
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    startSweep(0);

    // Backstop (I3): settles the run even if the rAF loop above never
    // reaches its own completion handler, so a stuck mode cannot leave the
    // UI parked on "spinning" forever.
    const fallback = window.setTimeout(
      () => settleOnce(id, onSettled),
      drawStepsTotalMs(steps) + SETTLE_GRACE_MS,
    );
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(hold);
      window.clearTimeout(fallback);
    };
  });

  const fit = fitGrid(n, width, height, { gap: GAP });
  // The number sits in a gutter on its own (left) side, never over a wrapped
  // name's first line; the name is centred in the rest of the card. The
  // winning card shows no number, so it keeps the plain padding.
  const gutter = `${gridNumberGutterEm(n)}em`;
  // Its inset in its own em (the number's font is GRID_NUMBER_FONT_EM).
  const numberInset = `${GRID_NUMBER_INSET_EM / GRID_NUMBER_FONT_EM}em`;
  const nameClass =
    fit.lines === 1 ? "min-w-0 truncate" : "line-clamp-2 min-w-0 break-words";
  // A highlight only means something for the run (and pool) it belongs to.
  const active =
    highlight && highlight.runId === runId && winnerIndices !== null
      ? highlight
      : null;
  const currentIndex = active
    ? (active.hops[active.step]?.index ?? null)
    : null;
  const wonBefore = new Set(active?.won ?? []);

  const winStyle: CSSProperties = {
    backgroundColor: drawModes.winColor,
    color: drawModes.winInk,
  };

  return (
    <div ref={boxRef} className="h-full w-full min-h-0 overflow-hidden py-2">
      {width > 0 && (
        <ul
          className="grid h-full w-full"
          style={{
            gap: GAP,
            gridTemplateColumns: `repeat(${fit.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${fit.rows}, minmax(0, 1fr))`,
            fontSize: fit.fontSize,
          }}
        >
          {pool.map((p, i) => {
            const isCurrent = currentIndex === i;
            const won =
              wonBefore.has(i) || (isCurrent && (active?.done ?? false));
            const dimmed = (active?.done ?? false) && !won;

            let tone = "bg-white/5 text-white/80";
            let style: CSSProperties = { paddingLeft: gutter };
            if (won) {
              tone = "draw-win";
              style = winStyle;
            } else if (isCurrent) {
              // Only the card under the sweep lights up; the ones it already
              // passed snap straight back (no trail, no fade) so the slow
              // final hops read as a single moving light.
              tone = "bg-primary text-white";
            } else if (dimmed) {
              style = { ...style, opacity: 0.55 };
            }

            return (
              <li
                key={p.id}
                title={p.name}
                style={style}
                className={`relative flex min-w-0 items-center justify-center overflow-hidden rounded-lg px-[0.6em] text-center font-semibold leading-tight ${tone}`}
              >
                {/* Up to two lines (fitGrid sizes the font for them) before
                    the ellipsis, a single long word breaking inside; one
                    line when even the minimum font leaves no room for two. */}
                <span className={nameClass}>{p.name}</span>
                {!won && (
                  <span
                    className="absolute font-normal tabular-nums leading-tight text-white/25"
                    style={{
                      fontSize: `${GRID_NUMBER_FONT_EM}em`,
                      left: numberInset,
                      top: numberInset,
                    }}
                  >
                    {i + 1}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
