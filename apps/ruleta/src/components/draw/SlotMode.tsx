"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import { siteConfig } from "@openruleta/config";

import {
  fitFontSize,
  planSlotReel,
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
/** Pause on the winner before the modal opens. */
const HOLD_MS = 450;
/** Rows rendered around the centre; ±2 keeps the edges filled mid-scroll. */
const OFFSETS = [-2, -1, 0, 1, 2] as const;
/** Smallest a name ever shrinks to before it's allowed to wrap onto a second line. */
const MIN_FONT_PX = 18;
/**
 * Largest a name's font grows to, as a fraction of the row height — leaves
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
  winnerIndex,
  runId,
  onSettled,
  sound,
  reducedMotion,
}: DrawModeProps) {
  const [reel, setReel] = useState<Reel | null>(null);
  const settleOnce = useSettleOnce();
  const n = pool.length;

  // Every row shares the same padded box, so the centre row alone tells us
  // the real (post-layout) room available for text — no guessing at the
  // padding Tailwind resolves it to. A callback ref (rather than
  // `useElementSize`'s effect-on-mount, which only ever attaches once) is
  // required here: with an empty pool this component renders nothing on
  // its first paint, so the row doesn't exist yet when a plain ref's mount
  // effect would run — it only shows up once participants load in.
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
  // (Inter, Montserrat, …) has actually finished loading; before that it
  // silently falls back to the browser's default font and under-measures.
  // Re-checked whenever fonts settle or the row (re)appears, so it's never
  // stuck waiting on whichever of the two happened first.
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
    // Re-reads once fonts are ready and whenever the row's own box changes,
    // which also covers it (re)mounting after an empty-pool first paint.
  }, [fontsReady, rowSize]);

  const widthAt1pxFor = (name: string): number =>
    font ? measureWidthAt1px(name, font) : name.length * FALLBACK_WIDTH_RATIO;

  useDrawRun(runId, winnerIndex !== null, () => {
    if (winnerIndex === null || n === 0) return;
    const id = runId;
    const durationMs = reducedMotion ? REDUCED_DURATION_MS : wheelDurationMs;
    const plan = planSlotReel(
      n,
      winnerIndex,
      reducedMotion ? REDUCED_STEPS : STEPS,
    );
    let frame = 0;
    let hold = 0;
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
      hold = window.setTimeout(() => settleOnce(id, onSettled), HOLD_MS);
    };
    frame = requestAnimationFrame(step);
    // Backstop (I3): settles the run even if the rAF loop above never
    // reaches its own completion handler, so a stuck mode cannot leave the
    // UI parked on "spinning" forever.
    const fallback = window.setTimeout(
      () => settleOnce(id, onSettled),
      durationMs + HOLD_MS + SETTLE_GRACE_MS,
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
  const settledOnWinner = winnerIndex !== null && (reel?.done ?? false);

  const nameAt = (offset: number) => {
    const idx = plan
      ? slotIndexAt(plan, centre + offset)
      : ((offset % n) + n) % n;
    return pool[idx]?.name ?? "";
  };

  return (
    <div
      className="relative w-full max-w-6xl overflow-hidden [container-type:inline-size] [--row:clamp(4.5rem,15dvh,10rem)] [mask-image:linear-gradient(to_bottom,transparent,black_28%,black_72%,transparent)]"
      style={{ height: "calc(var(--row) * 3)" }}
      aria-live="off"
    >
      {OFFSETS.map((offset) => {
        // Distance of this row from the centre line, in rows.
        const d = Math.min(1.6, Math.abs(offset - frac));
        const near = Math.min(1, d);
        const name = nameAt(offset);
        const isCentre = offset === 0;

        // Shrink to the real, measured width of this exact name in the
        // real, loaded font — never a character-count guess — down to a
        // legible floor. Past that floor the name wraps to a second line
        // instead of being cut off.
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
          top: `calc(var(--row) * ${1 + offset - frac})`,
          transform: `scale(${1 - 0.5 * near})`,
          opacity: 1 - 0.7 * near,
          filter: reducedMotion
            ? undefined
            : `blur(${(near * 3).toFixed(2)}px)`,
          color: isCentre && settledOnWinner ? drawModes.winColor : undefined,
          fontSize: `${fontSizePx}px`,
          // Wrapping is the fallback once shrinking alone can't fit the
          // name on one line. The row has no overflow-hidden of its own
          // (only the reel's outer mask does), so a wrapped name is never
          // clipped — it just grows past one line, same as any other text.
          whiteSpace: wraps ? "normal" : "nowrap",
          overflowWrap: wraps ? "anywhere" : undefined,
        };
        return (
          <p
            key={offset}
            ref={isCentre ? measureRow : undefined}
            title={name}
            aria-hidden={!isCentre}
            style={style}
            className="absolute inset-x-0 flex h-[var(--row)] items-center justify-center px-6 text-center font-bold leading-tight tracking-tight text-white"
          >
            {name}
          </p>
        );
      })}
    </div>
  );
}
