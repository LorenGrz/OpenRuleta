"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import confetti from "canvas-confetti";

import { siteConfig } from "@openruleta/config";

import type { Participant, Prize } from "@/lib/api";

import { BatchRevealCard } from "./BatchRevealCard";
import { useDialog } from "./useDialog";

const m = siteConfig.ruleta.batchDraw.messages;
const confettiColors = siteConfig.ruleta.confettiColors;

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint";

/** Gap between two cards' entrances; capped so a long batch is dealt fast. */
const STAGGER_MS = 80;
const MAX_STAGGERED = 12;

const fill = (s: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
    s,
  );

/** The dialog grows with the batch: one card stays compact, four fill a row. */
function widthClass(n: number): string {
  if (n <= 1) return "max-w-md";
  if (n === 2) return "max-w-2xl";
  if (n === 3) return "max-w-4xl";
  return "max-w-6xl";
}

type Props = {
  prize: Prize;
  /** The batch in draw order; the first is the winner the animation landed on. */
  slots: Participant[];
  confirming: boolean;
  /** Message of the last failed confirm (the modal stays open). */
  error: string | null;
  reducedMotion: boolean;
  onConfirm: () => void;
  /** Discards the batch: nobody wins. Also on Escape. */
  onCancel: () => void;
};

/**
 * Reveal of a batch draw: one ticket per winner, dealt in one after another,
 * then "Confirm all" (one atomic call) or cancel.
 */
export function BatchRevealModal({
  prize,
  slots,
  confirming,
  error,
  reducedMotion,
  onConfirm,
  onCancel,
}: Props) {
  const titleId = useId();
  const hintId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const requestCancel = useCallback(() => {
    if (!confirming) onCancel();
  }, [confirming, onCancel]);
  useDialog(dialogRef, confirmRef, requestCancel);

  useEffect(() => {
    if (reducedMotion) return;
    const end = Date.now() + 1200;
    let frame = 0;
    const tick = () => {
      confetti({
        particleCount: 4,
        angle: 60,
        spread: 70,
        origin: { x: 0 },
        colors: confettiColors,
      });
      confetti({
        particleCount: 4,
        angle: 120,
        spread: 70,
        origin: { x: 1 },
        colors: confettiColors,
      });
      if (Date.now() < end) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      confetti.reset();
    };
  }, [reducedMotion]);

  const n = slots.length;
  const heading =
    n === 1
      ? fill(m.revealHeadingOne, { prize: prize.name })
      : fill(m.revealHeading, { prize: prize.name, n });

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={hintId}
        aria-busy={confirming}
        className={`flex max-h-[92vh] w-full ${widthClass(n)} flex-col rounded-2xl border border-white/10 bg-ink text-white shadow-2xl`}
      >
        <header className="border-b border-white/10 px-6 py-4 text-center">
          <h3
            id={titleId}
            className="break-words text-xl font-semibold text-tint lg:text-2xl"
          >
            {heading}
          </h3>
          <p id={hintId} className="mt-1 text-sm text-white/50">
            {m.revealHint}
          </p>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <ol className="flex flex-wrap justify-center gap-4">
            {slots.map((participant, i) => (
              <BatchRevealCard
                key={participant.id}
                participant={participant}
                prize={prize}
                place={i + 1}
                total={n}
                enterDelayMs={
                  reducedMotion ? null : Math.min(i, MAX_STAGGERED) * STAGGER_MS
                }
              />
            ))}
          </ol>
        </div>

        <footer className="flex flex-col gap-3 border-t border-white/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
          {error && (
            <p role="alert" className="text-sm text-error sm:mr-auto">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={requestCancel}
            disabled={confirming}
            className={`rounded-lg px-4 py-3 text-sm font-medium text-white/70 transition hover:text-white disabled:opacity-40 ${FOCUS_RING}`}
          >
            {m.cancel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={confirming}
            className={`rounded-lg bg-primary px-6 py-3 font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
          >
            {confirming ? m.confirming : m.confirmAll}
          </button>
        </footer>
      </div>
    </div>
  );
}
