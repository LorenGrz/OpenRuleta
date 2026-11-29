/** Winners grouped by catalog prize (the "Winners" modal) and the rows of the
 *  winners CSV. Pure: no React, no config imports (tested with node:test). */

import type { Prize, WinnerParticipant } from "@openruleta/core";

import { delivered } from "./prizeCatalog.ts";

export type PrizeGroup<W> = {
  prize: Prize;
  /** Winners of this prize, in the order they were given. */
  winners: W[];
  /**
   * Units given out, from the catalog (`quantity - remaining`), so the group
   * shows the same numbers as the catalog modal. Both count the same rows in
   * the database; reload the catalog when winners change to keep them in step.
   */
  delivered: number;
  quantity: number;
};

export type WinnersByPrize<W> = {
  /**
   * Every catalog prize in `sortOrder` (ties keep the given order), including
   * prizes nobody won yet (0 delivered), so the operator sees what is left.
   */
  groups: PrizeGroup<W>[];
  /**
   * Winners outside the catalog: a free-text prize (`prizeId` null), or a
   * `prizeId` that is not in `prizes` (a catalog not loaded yet or stale).
   */
  uncataloged: W[];
  /** True when at least one winner belongs to a listed prize. */
  hasCatalogWinners: boolean;
};

/** Groups `winners` under the catalog `prizes` they were given. */
export function groupWinnersByPrize<
  W extends Pick<WinnerParticipant, "prizeId">,
>(winners: readonly W[], prizes: readonly Prize[]): WinnersByPrize<W> {
  const ordered = [...prizes].sort((a, b) => a.sortOrder - b.sortOrder);
  const byId = new Map<string, W[]>(ordered.map((p) => [p.id, []]));
  const uncataloged: W[] = [];
  let hasCatalogWinners = false;

  for (const w of winners) {
    const bucket = w.prizeId === null ? undefined : byId.get(w.prizeId);
    if (bucket) {
      bucket.push(w);
      hasCatalogWinners = true;
    } else {
      uncataloged.push(w);
    }
  }

  return {
    groups: ordered.map((prize) => ({
      prize,
      winners: byId.get(prize.id) ?? [],
      delivered: delivered(prize),
      quantity: prize.quantity,
    })),
    uncataloged,
    hasCatalogWinners,
  };
}

/**
 * Winners CSV rows, matching `ruleta.csv.headers`: name, email, document,
 * prize (the name snapshot stored with the winner), sponsor (from the catalog
 * by `prizeId`; empty for a free-text, unknown or sponsorless prize), won_at.
 */
export function winnersCsvRows(
  winners: readonly WinnerParticipant[],
  prizes: readonly Prize[],
): [string, string, string, string, string, string][] {
  const sponsorById = new Map(prizes.map((p) => [p.id, p.sponsor]));
  return winners.map((w) => [
    w.name,
    w.email,
    w.document,
    w.prize ?? "",
    (w.prizeId === null ? null : sponsorById.get(w.prizeId)) ?? "",
    w.wonAt ?? "",
  ]);
}
