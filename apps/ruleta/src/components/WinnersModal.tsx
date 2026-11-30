"use client";

import { useEffect, useId, useMemo } from "react";

import { siteConfig } from "@openruleta/config";

import type { Participant, Prize } from "@/lib/api";
import { groupWinnersByPrize, type PrizeGroup } from "@/lib/winnersByPrize";
import { fill } from "@/lib/fill";
import { buttonClass, ICON_BUTTON } from "@/components/buttons";
import { XIcon } from "@/components/icons";
import { MODAL_BACKDROP, MODAL_TITLE, MODAL_PANEL } from "@/components/modal";

const m = siteConfig.ruleta.messages;
const g = siteConfig.ruleta.winnersByPrize;

const NO_PRIZES: Prize[] = [];

// "A, B and C" in the event's language, for the not-drawn-yet line.
const listFormat = new Intl.ListFormat(siteConfig.locale, {
  type: "conjunction",
});

type Props = {
  winners: Participant[];
  /** Raffle prize catalog; empty (or no catalog winners) = the plain list. */
  prizes?: Prize[];
  busy?: boolean;
  onClose: () => void;
  onExportCsv: () => void;
  onUndo: (id: string) => void;
  onEditPrize: (id: string, name: string, prize: string | null) => void;
  /** Opens the (simulated) winner-email preview for this winner. */
  onNotify?: (winner: Participant) => void;
};

type RowActions = Pick<Props, "busy" | "onUndo" | "onEditPrize" | "onNotify">;

/**
 * How a row shows its prize: `editable` (free-text prize, the button that
 * opens the prompt), `static` (a catalog prize: editing the text would not
 * move the winner to another prize, ADR 0004) or `hidden` (the group heading
 * already names it).
 */
type PrizeChip = "editable" | "static" | "hidden";

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(siteConfig.locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function notifyAction(w: Participant): string {
  return w.notifiedAt ? m.resendEmail : m.notifyByEmail;
}

function notifyLabel(w: Participant): string {
  return fill(m.notifyAriaLabel, { action: notifyAction(w), name: w.name });
}

function WinnerRow({
  winner: w,
  rank,
  prizeChip,
  busy,
  onUndo,
  onEditPrize,
  onNotify,
}: RowActions & { winner: Participant; rank: number; prizeChip: PrizeChip }) {
  const chipShown =
    prizeChip === "editable" || (prizeChip === "static" && w.prize !== null);
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="w-6 flex-none text-right font-mono text-sm text-white/40">
        {rank}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">
          {w.name}
          {w.wonAt && (
            <span className="ml-2 text-xs font-normal text-white/40">
              {timeLabel(w.wonAt)}
            </span>
          )}
        </p>
        {prizeChip === "editable" && (
          <button
            onClick={() => onEditPrize(w.id, w.name, w.prize)}
            disabled={busy}
            title={m.prizeLabel}
            className={`mt-1 ${buttonClass("secondary", "sm")}`}
          >
            {w.prize ?? m.addPrize}
          </button>
        )}
        {prizeChip === "static" && w.prize !== null && (
          <span className="mt-1 inline-block rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70">
            {w.prize}
          </span>
        )}
        {w.notifiedAt && (
          <span
            className={`${chipShown ? "ml-2 " : ""}mt-1 inline-block rounded-full bg-green-500/10 px-2 py-0.5 text-[11px] text-green-400 ring-1 ring-inset ring-green-500/20`}
          >
            <time dateTime={w.notifiedAt}>
              {fill(m.notifiedBadge, { time: timeLabel(w.notifiedAt) })}
            </time>
          </span>
        )}
      </div>
      {onNotify && (
        <button
          onClick={() => onNotify(w)}
          disabled={busy}
          // Accessible name starts with the visible text (WCAG 2.5.3)
          // and adds the winner, so list buttons are distinguishable.
          aria-label={notifyLabel(w)}
          title={notifyLabel(w)}
          className={`flex-none ${buttonClass("secondary", "sm")}`}
        >
          {notifyAction(w)}
        </button>
      )}
      <button
        onClick={() => onUndo(w.id)}
        disabled={busy}
        title={m.undoWinner}
        aria-label={fill(m.undoWinnerAriaLabel, { name: w.name })}
        className={ICON_BUTTON}
      >
        <XIcon />
      </button>
    </li>
  );
}

/** Ranks count down within a list, newest winner first (as in the plain list). */
function WinnerRows({
  winners,
  chipFor,
  className,
  ...actions
}: RowActions & {
  winners: Participant[];
  chipFor: (w: Participant) => PrizeChip;
  className: string;
}) {
  return (
    <ul className={className}>
      {winners.map((w, i) => (
        <WinnerRow
          key={w.id}
          winner={w}
          rank={winners.length - i}
          prizeChip={chipFor(w)}
          {...actions}
        />
      ))}
    </ul>
  );
}

const freeTextChip = (w: Participant): PrizeChip =>
  w.prizeId === null ? "editable" : "static";

/**
 * One catalog prize with winners: heading with the units given out (same
 * numbers as the catalog modal), sponsor, a thin progress bar, then its winners.
 */
function PrizeSection({
  group,
  ...actions
}: RowActions & { group: PrizeGroup<Participant> }) {
  const headingId = useId();
  const { prize, winners, delivered, quantity } = group;
  const complete = delivered >= quantity;
  const ratio =
    quantity > 0 ? Math.min(1, Math.max(0, delivered / quantity)) : 0;
  return (
    <section aria-labelledby={headingId} className="py-4">
      <h4
        id={headingId}
        className={`truncate text-sm font-semibold tabular-nums ${
          complete ? "text-white/60" : "text-tint"
        }`}
      >
        {fill(g.groupHeading, { name: prize.name, delivered, quantity })}
      </h4>
      {prize.sponsor && (
        <p className="truncate text-xs text-white/50">{prize.sponsor}</p>
      )}
      <span
        aria-hidden
        className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10"
      >
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${ratio * 100}%` }}
        />
      </span>
      <WinnerRows
        winners={winners}
        chipFor={() => "hidden"}
        className="divide-y divide-white/5 pt-1"
        {...actions}
      />
    </section>
  );
}

export function WinnersModal({
  winners,
  prizes = NO_PRIZES,
  busy,
  onClose,
  onExportCsv,
  onUndo,
  onEditPrize,
  onNotify,
}: Props) {
  const titleId = useId();
  const uncatalogedId = useId();
  const byPrize = useMemo(
    () => groupWinnersByPrize(winners, prizes),
    [winners, prizes],
  );
  const actions: RowActions = { busy, onUndo, onEditPrize, onNotify };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div onClick={onClose} className={MODAL_BACKDROP}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[80vh] w-full max-w-lg flex-col ${MODAL_PANEL}`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <h3 id={titleId} className={MODAL_TITLE}>
            {fill(m.winnersHeading, { n: winners.length })}
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={onExportCsv}
              disabled={winners.length === 0}
              className={buttonClass("secondary", "sm")}
            >
              {m.exportCsv}
            </button>
            <button
              onClick={onClose}
              className={buttonClass("secondary", "sm")}
            >
              {m.close}
            </button>
          </div>
        </header>

        {winners.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-white/50">
            {m.noWinners}
          </p>
        ) : !byPrize.hasCatalogWinners ? (
          // No catalog winners: the plain list, as before the catalog.
          <WinnerRows
            winners={winners}
            chipFor={freeTextChip}
            className="flex-1 divide-y divide-white/5 overflow-y-auto px-6 py-2"
            {...actions}
          />
        ) : (
          <div className="flex-1 divide-y divide-white/10 overflow-y-auto px-6">
            {byPrize.groups.map((group) => (
              <PrizeSection key={group.prize.id} group={group} {...actions} />
            ))}
            {byPrize.uncataloged.length > 0 && (
              <section aria-labelledby={uncatalogedId} className="py-4">
                <h4
                  id={uncatalogedId}
                  className="text-sm font-semibold tabular-nums text-white/70"
                >
                  {fill(g.uncatalogedHeading, {
                    n: byPrize.uncataloged.length,
                  })}
                </h4>
                <WinnerRows
                  winners={byPrize.uncataloged}
                  chipFor={freeTextChip}
                  className="divide-y divide-white/5 pt-1"
                  {...actions}
                />
              </section>
            )}
            {byPrize.notDrawn.length > 0 && (
              // Prizes nobody won yet: one line, after every winner.
              <p className="py-4 text-xs text-white/50">
                {fill(g.notDrawnYet, {
                  names: listFormat.format(byPrize.notDrawn.map((p) => p.name)),
                })}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
