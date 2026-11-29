/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";

import { siteConfig } from "@openruleta/config";
import { maskDoc } from "@openruleta/core";

import type { Participant, Prize } from "@/lib/api";

const m = siteConfig.ruleta.batchDraw.messages;
const doc = siteConfig.form.docField;

const fill = (s: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
    s,
  );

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
  participant: Participant;
  prize: Prize;
  /** 1-based place in the batch (draw order). */
  place: number;
  total: number;
  /** Entrance delay in ms, or null for no entrance animation (reduced motion). */
  enterDelayMs: number | null;
};

/**
 * One winner of a batch, shaped like a raffle ticket: the person on top, the
 * prize on the stub below the perforation. Keyed by participant id in the
 * grid, so a replaced place remounts and plays its entrance again.
 */
export function BatchRevealCard({
  participant,
  prize,
  place,
  total,
  enterDelayMs,
}: BatchRevealCardProps) {
  return (
    <li
      aria-label={fill(m.cardAriaLabel, { n: place, total })}
      style={
        enterDelayMs === null
          ? undefined
          : { animationDelay: `${enterDelayMs}ms` }
      }
      className={`relative flex w-full flex-col rounded-xl bg-white/5 text-left ring-1 ring-inset ring-white/10 sm:w-64 ${
        enterDelayMs === null ? "" : "batch-card-enter"
      }`}
    >
      <div className="flex flex-1 flex-col gap-1 px-5 pb-4 pt-4">
        <span
          aria-hidden
          className="text-sm font-semibold tabular-nums text-tint/60"
        >
          {place}
        </span>
        <p className="break-words text-2xl font-bold leading-tight text-white lg:text-3xl">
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
        <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-ink" />
        <span className="absolute inset-x-4 top-0 border-t border-dashed border-white/20" />
        <span className="absolute -right-2 -top-2 h-4 w-4 rounded-full bg-ink" />
      </div>

      <div className="flex items-center gap-3 px-5 pb-4 pt-3">
        {prize.logoUrl && <PrizeLogo key={prize.logoUrl} src={prize.logoUrl} />}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-tint">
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
