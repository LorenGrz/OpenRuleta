"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import { siteConfig } from "@openruleta/config";

import { drawStepsTotalMs, planDrawSteps } from "@/lib/draw/drawSequence";
import {
  fitFontSize,
  planSlotReel,
  planSlotReelFrom,
  slotIndexAt,
  slotPositionAt,
  type SlotReelPlan,
} from "@/lib/draw/slotReel";

import type { DrawModeProps } from "./types";
import { SETTLE_GRACE_MS, useDrawRun, useSettleOnce } from "./useDrawRun";

const { wheelDurationMs, drawModes } = siteConfig.ruleta;
const STEPS = 48;
const REDUCED_STEPS = 3;
const REDUCED_DURATION_MS = 600;
/** Names a follow-up (short) spin scrolls at least. */
const FOLLOW_UP_STEPS = 14;
/** Pause on the winner before the modal opens. */
const HOLD_MS = 450;
/** Names visible on each side of the selected one. */
const SIDE_ROWS = 3;
const VISIBLE_ROWS = SIDE_ROWS * 2 + 1;
/** Rows rendered around the centre; one extra per side keeps the edges filled mid-scroll. */
const OFFSETS = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;
/** Smallest a name ever shrinks to before it's allowed to wrap onto a second line. */
const MIN_FONT_PX = 18;
/**
 * Largest a name's font grows to, as a fraction of the card's height — leaves
 * headroom above and below the glyphs' own em box for ascenders,
 * descenders and accents, which some fonts (e.g. Inter) draw outside it.
 */
const MAX_FONT_HEIGHT_RATIO = 0.46;
/** Heuristic width-per-1px-of-font-size used only before the real font has loaded. */
const FALLBACK_WIDTH_RATIO = 0.6;

type Reel = { plan: SlotReelPlan; position: number; done: boolean };

let measureCanvas: HTMLCanvasElement | null = null;

/** Rendered width of `text` at a 1px font size, using `font` (a canvas font shorthand). */
function measureWidthAt1px(text: string, font: string): number {
  measureCanvas ??= document.createElement("canvas");
  const ctx = measureCanvas.getContext("2d");
  if (!ctx) return text.length * FALLBACK_WIDTH_RATIO;
  ctx.font = font;
  return ctx.measureText(text).width;
}

export function SlotMode({
  pool,
  winnerIndices,
  runId,
  onWinner,
  onSettled,
  stopped,
  sound,
  reducedMotion,
}: DrawModeProps) {
  const [reel, setReel] = useState<Reel | null>(null);
  const settleOnce = useSettleOnce();
  const n = pool.length;

  // Every card shares the same padded box, so the centre one alone tells us
  // the real (post-layout) room available for text — no guessing at the
  // padding Tailwind resolves it to. A callback ref is required: with an
  // empty pool this component renders nothing on its first paint, so the
  // card only shows up once participants load in.
  const elRef = useRef<HTMLParagraphElement | null>(null);
  const [rowSize, setRowSize] = useState({ width: 0, height: 0 });
  const measureRow = useCallback((el: HTMLParagraphElement | null) => {
    elRef.current = el;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setRowSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const availableWidthPx = rowSize.width;
  const rowHeightPx = rowSize.height;

  // Canvas measureText only reports real glyph widths once the brand font
  // has finished loading; before that it falls back to the default font and
  // under-measures. Re-checked whenever fonts settle or the card (re)appears.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let active = true;
    document.fonts.ready.then(() => {
      if (active) setFontsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  const [font, setFont] = useState<string | null>(null);
  useEffect(() => {
    const el = elRef.current;
    if (!fontsReady || !el) return;
    const computed = getComputedStyle(el);
    setFont(`${computed.fontWeight} 1px ${computed.fontFamily}`);
  }, [fontsReady, rowSize]);

  const widthAt1pxFor = (name: string): number =>
    font ? measureWidthAt1px(name, font) : name.length * FALLBACK_WIDTH_RATIO;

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

    // One reel spin per winner: the first one long, the follow-ups short and
    // starting where the reel rests (no jump). The reel stays lit on each
    // winner for its hold.
    const startStep = (k: number) => {
      const plan =
        k === 0
          ? planSlotReel(n, winners[0], reducedMotion ? REDUCED_STEPS : STEPS)
          : planSlotReelFrom(
              n,
              winners[k - 1],
              winners[k],
              reducedMotion ? REDUCED_STEPS : FOLLOW_UP_STEPS,
            );
      const durationMs = steps[k].spinMs;
      let lastStep = -1;
      let startedAt: number | null = null;

      const step = (now: number) => {
        startedAt ??= now;
        const t = Math.min(1, (now - startedAt) / durationMs);
        const position = slotPositionAt(plan, t);
        const whole = Math.floor(position);
        if (whole !== lastStep) {
          if (lastStep !== -1) sound.tick();
          lastStep = whole;
        }
        setReel({ plan, position, done: t >= 1 });
        if (t < 1) {
          frame = requestAnimationFrame(step);
          return;
        }
        sound.land();
        onWinner(k);
        hold = window.setTimeout(() => {
          if (k === winners.length - 1) settleOnce(id, onSettled);
          else startStep(k + 1);
        }, steps[k].holdMs);
      };
      frame = requestAnimationFrame(step);
    };
    startStep(0);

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

  if (n === 0) return null;

  // Between draws the reel rests where it stopped (pool may have shrunk).
  const plan = reel && reel.plan.count === n ? reel.plan : null;
  const position = plan && reel ? reel.position : 0;
  const centre = Math.floor(position);
  const frac = reducedMotion ? 0 : position - centre;
  const settledOnWinner = winnerIndices !== null && (reel?.done ?? false);

  const nameAt = (offset: number) => {
    const idx = plan
      ? slotIndexAt(plan, centre + offset)
      : ((offset % n) + n) % n;
    return pool[idx]?.name ?? "";
  };

  // The card sitting in the selection window: the one closest to the centre.
  const selectedOffset = Math.round(frac);
  const accent = settledOnWinner ? drawModes.winColor : "var(--color-primary)";

  return (
    <div
      className="relative w-full max-w-6xl overflow-hidden [container-type:inline-size] [--row:clamp(2.25rem,7dvh,5.5rem)]"
      style={{ height: `calc(var(--row) * ${VISIBLE_ROWS})` }}
      aria-live="off"
    >
      <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]">
        {OFFSETS.map((offset) => {
          // Distance of this row from the centre line, in rows.
          const d = Math.min(SIDE_ROWS, Math.abs(offset - frac));
          const name = nameAt(offset);
          const isSelected = offset === selectedOffset;
          const won = isSelected && settledOnWinner;
          const top = `calc(var(--row) * ${SIDE_ROWS + offset - frac})`;

          // Shrink to the measured width of this exact name in the loaded
          // font, down to a legible floor; past it the name wraps to a second
          // line instead of being cut off.
          const maxFontPx =
            rowHeightPx > 0 ? rowHeightPx * MAX_FONT_HEIGHT_RATIO : MIN_FONT_PX;
          const widthAt1px = widthAt1pxFor(name);
          const fontSizePx = fitFontSize(
            widthAt1px,
            availableWidthPx,
            MIN_FONT_PX,
            maxFontPx,
          );
          const wraps =
            availableWidthPx > 0 && widthAt1px * MIN_FONT_PX > availableWidthPx;
          const style: CSSProperties = {
            transform: `scale(${1 - 0.06 * d})`,
            opacity: 1 - 0.18 * d,
            fontSize: `${fontSizePx}px`,
            whiteSpace: wraps ? "normal" : "nowrap",
            overflowWrap: wraps ? "anywhere" : undefined,
            ...(won
              ? {
                  backgroundColor: drawModes.winColor,
                  color: drawModes.winInk,
                }
              : {}),
          };
          const tone = won
            ? "draw-win border-transparent"
            : isSelected
              ? "border-transparent bg-primary text-white"
              : "border-white/10 bg-white/[0.06] text-white/85";
          return (
            <div
              key={offset}
              className="absolute inset-x-0 h-[var(--row)] py-1 pr-[calc(var(--row)*0.7)]"
              style={{ top }}
              aria-hidden={offset !== 0}
            >
              <p
                ref={offset === 0 ? measureRow : undefined}
                title={name}
                style={style}
                className={`flex h-full items-center justify-center rounded-lg border px-6 text-center font-bold leading-tight tracking-tight ${tone}`}
              >
                {name}
              </p>
            </div>
          );
        })}
      </div>

      {/* Selection window: fixed frame on the centre row plus an arrow on the
          right pointing at it, so it is never ambiguous which name is drawn. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 h-[var(--row)] py-0.5 pr-[calc(var(--row)*0.7)]"
        style={{ top: `calc(var(--row) * ${SIDE_ROWS})` }}
      >
        <div
          className="h-full rounded-xl border-[3px]"
          style={{ borderColor: accent }}
        />
      </div>
      <svg
        aria-hidden
        viewBox="0 0 20 24"
        className="pointer-events-none absolute right-0 h-[calc(var(--row)*0.6)] w-[calc(var(--row)*0.5)]"
        style={{
          top: `calc(var(--row) * ${SIDE_ROWS + 0.2})`,
        }}
      >
        <path d="M20 0 L0 12 L20 24 Z" fill={accent} />
      </svg>
    </div>
  );
}
