"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import confetti from "canvas-confetti";

import { siteConfig } from "@openruleta/config";

import type { Participant, Prize } from "@/lib/api";

import { BatchRevealCard } from "./BatchRevealCard";
import { filledSlots } from "./useBatchDraw";
import { useDialog } from "./useDialog";
import { buttonClass } from "@/components/buttons";
import { fill } from "@/lib/fill";
import { MODAL_BACKDROP, MODAL_PANEL, MODAL_TITLE } from "@/components/modal";

const m = siteConfig.ruleta.batchDraw.messages;
const confettiColors = siteConfig.ruleta.confettiColors;

/** Gap between two cards' entrances; capped so a long batch is dealt fast. */
const STAGGER_MS = 80;
const MAX_STAGGERED = 12;

/**
 * Width and grid of the dialog by number of places, for a projector: one
 * card stays compact, 2 and 4 sit in two columns, 3, 5 and 6 in three.
 * Full class names so Tailwind finds them.
 */
function layout(n: number): { width: string; grid: string } {
  if (n <= 1) return { width: "max-w-md", grid: "grid-cols-1" };
  if (n === 2 || n === 4) {
    return { width: "max-w-3xl", grid: "grid-cols-1 sm:grid-cols-2" };
  }
  if (n === 3) {
    return { width: "max-w-5xl", grid: "grid-cols-1 sm:grid-cols-3" };
  }
  return {
    width: "max-w-5xl",
    grid: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  };
}

type Props = {
  prize: Prize;
  /**
   * The batch in draw order; the first is the winner the animation landed on.
   * `null` = a place redrawn with nobody left to draw.
   */
  slots: (Participant | null)[];
  confirming: boolean;
  /** Message of the last failed confirm (the modal stays open). */
  error: string | null;
  reducedMotion: boolean;
  onConfirm: () => void;
  /** "Redraw" (the winner is absent) on the place at this index. */
  onAbsent: (index: number) => void;
  /** "Donated" (the winner gives the prize away) on the place at this index. */
  onDonated: (index: number) => void;
  /** Discards the batch: nobody wins. Also on Escape. */
  onCancel: () => void;
};

/**
 * Reveal of a batch draw: one ticket per winner, dealt in one after another,
 * then "Confirm all" (one atomic call) or cancel. Each ticket can be redrawn
 * when its winner is absent or gives the prize away; only the replaced one
 * animates again.
 */
export function BatchRevealModal({
  prize,
  slots,
  confirming,
  error,
  reducedMotion,
  onConfirm,
  onAbsent,
  onDonated,
  onCancel,
}: Props) {
  // Who was dealt on open: anyone else on stage came from a redraw.
  const [dealtIds] = useState(
    () => new Set(filledSlots(slots).map((p) => p.id)),
  );
  const titleId = useId();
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

  const places = slots.length;
  const { width, grid } = layout(places);
  const n = filledSlots(slots).length;
  const heading =
    n === 1
      ? fill(m.revealHeadingOne, { prize: prize.name })
      : fill(m.revealHeading, { prize: prize.name, n });

  return (
    <div className={MODAL_BACKDROP}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={confirming}
        className={`flex max-h-[92vh] w-full ${width} flex-col ${MODAL_PANEL}`}
      >
        <header className="border-b border-white/10 px-6 py-4 text-center">
          <h3
            id={titleId}
            className={`${MODAL_TITLE} [overflow-wrap:anywhere]`}
          >
            {heading}
          </h3>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <ol className={`grid gap-4 ${grid}`}>
            {slots.map((participant, i) => {
              const redrawn =
                participant === null || !dealtIds.has(participant.id);
              return (
                <BatchRevealCard
                  key={participant?.id ?? `empty-${i}`}
                  participant={participant}
                  prize={prize}
                  place={i + 1}
                  total={places}
                  enterDelayMs={
                    reducedMotion
                      ? null
                      : redrawn
                        ? 0
                        : Math.min(i, MAX_STAGGERED) * STAGGER_MS
                  }
                  redrawn={redrawn}
                  onAbsent={participant ? () => onAbsent(i) : undefined}
                  onDonated={participant ? () => onDonated(i) : undefined}
                  confirming={confirming}
                />
              );
            })}
          </ol>
        </div>

        <footer className="flex flex-col gap-2 border-t border-white/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
          {error && (
            <p role="alert" className="text-sm text-error sm:mr-auto">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={requestCancel}
            disabled={confirming}
            className={buttonClass("ghost", "lg")}
          >
            {m.cancel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={confirming || n === 0}
            className={buttonClass("primary", "lg")}
          >
            {confirming ? m.confirming : m.confirmAll}
          </button>
        </footer>
      </div>
    </div>
  );
}
