/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState } from "react";

import { siteConfig } from "@openruleta/config";
import { maskDoc } from "@openruleta/core";

import type { Participant, Prize } from "@/lib/api";
import { buttonClass } from "@/components/buttons";
import { FOCUS_RING } from "@/components/focusRing";
import { fill } from "@/lib/fill";

const m = siteConfig.ruleta.batchDraw.messages;
const doc = siteConfig.form.docField;

/** Sponsor logo on a light tile (logos are drawn for light backgrounds); nothing without one. */
function PrizeLogo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <span
      aria-hidden
      className="grid h-10 w-10 flex-none place-items-center overflow-hidden rounded-lg bg-surface p-1.5"
    >
      <img
        src={src}
        alt=""
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </span>
  );
}

export type BatchRevealCardProps = {
  /** The winner of this place, or null when it was redrawn with nobody left. */
  participant: Participant | null;
  prize: Prize;
  /** 1-based place in the batch (draw order). */
  place: number;
  total: number;
  /** Entrance delay in ms, or null for no entrance animation (reduced motion). */
  enterDelayMs: number | null;
  /**
   * The place was redrawn after the reveal: a short swap-in instead of the
   * dealt entrance, and focus lands on the new card (the old one, which held
   * it, is gone).
   */
  redrawn?: boolean;
  /** "Redraw" for this place (the winner is absent); no button without it. */
  onAbsent?: () => void;
  /**
   * "Donated" for this place (the winner gives the prize away and stays in
   * the pool for the next one); no button without it.
   */
  onDonated?: () => void;
  /** Disables both buttons (a confirm is in flight). */
  confirming?: boolean;
};

/**
 * One winner of a batch, shaped like a raffle ticket: the person on top, the
 * prize on the stub below the perforation. Keyed by participant id in the
 * grid, so a replaced place remounts and plays its entrance again. A place
 * left empty by a redraw is a void ticket with the config message.
 */
export function BatchRevealCard({
  participant,
  prize,
  place,
  total,
  enterDelayMs,
  redrawn = false,
  onAbsent,
  onDonated,
  confirming = false,
}: BatchRevealCardProps) {
  const cardRef = useRef<HTMLLIElement>(null);
  const absentRef = useRef<HTMLButtonElement>(null);

  // `redrawn` never changes for a mounted card (keyed by participant), so
  // this runs once: the card a redraw just put in takes over the focus.
  useEffect(() => {
    if (!redrawn) return;
    (absentRef.current ?? cardRef.current)?.focus();
  }, [redrawn]);

  const animation =
    enterDelayMs === null
      ? ""
      : redrawn
        ? "batch-card-redraw"
        : "batch-card-enter";
  const placeNumber = (
    <span
      aria-hidden
      className="text-sm font-semibold tabular-nums text-white/40"
    >
      {place}
    </span>
  );

  if (!participant) {
    return (
      <li
        ref={cardRef}
        tabIndex={-1}
        aria-label={fill(m.cardAriaLabel, { n: place, total })}
        className={`flex min-w-0 flex-col gap-2 rounded-xl border border-dashed border-white/20 px-5 py-4 text-left ${animation} ${FOCUS_RING}`}
      >
        {placeNumber}
        <p className="text-sm leading-snug text-white/60">{m.emptySlot}</p>
      </li>
    );
  }

  return (
    <li
      ref={cardRef}
      tabIndex={-1}
      aria-label={fill(m.cardAriaLabel, { n: place, total })}
      style={
        enterDelayMs === null || redrawn
          ? undefined
          : { animationDelay: `${enterDelayMs}ms` }
      }
      className={`relative flex min-w-0 flex-col rounded-xl border border-white/10 bg-panel-sunken text-left ${animation} ${FOCUS_RING}`}
    >
      <div className="flex flex-1 flex-col gap-1 px-5 pb-4 pt-4">
        <div className="flex items-start justify-between gap-3">
          {placeNumber}
          <div className="-mr-1 -mt-1 flex flex-wrap justify-end gap-1.5">
            {onDonated && (
              <button
                type="button"
                onClick={onDonated}
                disabled={confirming}
                aria-label={fill(m.donatedRedrawAriaLabel, {
                  name: participant.name,
                })}
                className={buttonClass("ghost", "sm")}
              >
                {m.donatedRedraw}
              </button>
            )}
            {onAbsent && (
              <button
                ref={absentRef}
                type="button"
                onClick={onAbsent}
                disabled={confirming}
                aria-label={fill(m.absentRedrawAriaLabel, {
                  name: participant.name,
                })}
                className={buttonClass("secondary", "sm")}
              >
                {m.absentRedraw}
              </button>
            )}
          </div>
        </div>
        <p className="text-2xl font-bold leading-tight text-white [overflow-wrap:anywhere] lg:text-3xl">
          {participant.name}
        </p>
        {doc.enabled && participant.document && (
          <p className="font-mono text-sm text-white/50">
            {doc.displayLabel} {maskDoc(participant.document, doc.maskGlyph)}
          </p>
        )}
      </div>

      {/* Perforation: a dashed line with a notch cut on each side. */}
      <div aria-hidden className="relative h-px">
        <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-panel" />
        <span className="absolute inset-x-4 top-0 border-t border-dashed border-white/20" />
        <span className="absolute -right-2 -top-2 h-4 w-4 rounded-full bg-panel" />
      </div>

      <div className="flex items-center gap-3 px-5 pb-4 pt-3">
        {prize.logoUrl && <PrizeLogo key={prize.logoUrl} src={prize.logoUrl} />}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">
            {prize.name}
          </p>
          {prize.sponsor && (
            <p className="truncate text-xs text-white/50">{prize.sponsor}</p>
          )}
        </div>
      </div>
    </li>
  );
}
