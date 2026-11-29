/**
 * Prize catalog for the wheel app (service_role, local only): CRUD over
 * `public.prizes` and the atomic batch assignment (`assign_prize_batch`).
 * See docs/decisions/0004-prize-catalog-batch-draw.md.
 *
 * Both backends report rule violations with the same codes (prize-errors.ts),
 * mapped here to typed errors:
 *   - PrizeNotFoundError         unknown prize id
 *   - ParticipantNotFoundError   a batch id matches no participant
 *   - AlreadyWonError            a batch participant already has won_at
 *   - PrizeOutOfStockError       the batch is larger than `remaining`
 *   - PrizeHasWinnersError       deleting a prize that has winners
 *   - PrizeQuantityTooLowError   quantity below the units already given out
 *   - InvalidParticipantIdsError a batch id list is empty or repeats an id
 *
 * The Supabase branch goes through the small {@link PrizeDb} surface (faked
 * in prize-catalog-db.test.ts, like `BatchDb` in batch.ts).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { isMockDb } from "./mock-db.ts";
import { ParticipantNotFoundError } from "./participants.ts";
import {
  AlreadyWonError,
  dbErrorCode,
  InvalidParticipantIdsError,
  PRIZE_DB_ERROR,
  PrizeHasWinnersError,
  PrizeNotFoundError,
  PrizeOutOfStockError,
  PrizeQuantityTooLowError,
} from "./prize-errors.ts";
import { getSupabaseClient } from "./supabase.ts";
import {
  PRIZE_COLUMNS,
  toPrize,
  toWinnerParticipant,
  type ParticipantRow,
  type Prize,
  type PrizeInput,
  type PrizePatch,
  type PrizeRow,
  type WinnerParticipant,
} from "./types.ts";

export {
  AlreadyWonError,
  InvalidParticipantIdsError,
  PrizeHasWinnersError,
  PrizeNotFoundError,
  PrizeOutOfStockError,
  PrizeQuantityTooLowError,
};

/** Same lazy loading as participants.ts: keeps `node:fs` out of real bundles. */
function loadMockStore(): Promise<typeof import("./mock-store.ts")> {
  return import("./mock-store.ts");
}

/** Typed error for a known catalog code, else the original error. */
function mapPrizeError(err: unknown): unknown {
  switch (dbErrorCode(err)) {
    case PRIZE_DB_ERROR.prizeNotFound:
      return new PrizeNotFoundError();
    case PRIZE_DB_ERROR.outOfStock:
      return new PrizeOutOfStockError();
    case PRIZE_DB_ERROR.alreadyWon:
      return new AlreadyWonError();
    case PRIZE_DB_ERROR.participantNotFound:
      return new ParticipantNotFoundError();
    case PRIZE_DB_ERROR.hasWinners:
      return new PrizeHasWinnersError();
    case PRIZE_DB_ERROR.quantityBelowDelivered:
      return new PrizeQuantityTooLowError();
    case PRIZE_DB_ERROR.invalidIds:
      return new InvalidParticipantIdsError();
    default:
      return err;
  }
}

async function viaMock<T>(
  run: (store: typeof import("./mock-store.ts")) => T,
): Promise<T> {
  const store = await loadMockStore();
  try {
    return run(store);
  } catch (err) {
    throw mapPrizeError(err);
  }
}

/** Runs a database call, mapping catalog error codes to typed errors. */
async function mapped<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    throw mapPrizeError(err);
  }
}

function cleanOptional(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

// ── Database surface (Supabase; faked in tests) ────────────────────────────

/** A prize row with PostgREST's embedded count of its assigned participants. */
export type CountedPrizeRow = PrizeRow & {
  participants: { count: number }[] | null;
};

/** Columns a prize update may change. */
export type PrizeRowValues = Partial<
  Omit<PrizeRow, "id" | "sort_order" | "created_at">
>;

/** Minimal database surface of the catalog. Every method throws DB errors as is. */
export type PrizeDb = {
  /** Every prize with its winner count, in catalog order. */
  listCounted(): Promise<CountedPrizeRow[]>;
  /** One prize with its winner count, or null. */
  getCounted(id: string): Promise<CountedPrizeRow | null>;
  /** The highest `sort_order`, or null with an empty catalog. */
  lastSortOrder(): Promise<number | null>;
  insert(row: Omit<PrizeRow, "id" | "created_at">): Promise<PrizeRow>;
  /** Ids of the updated rows (empty when the id matches no prize). */
  update(id: string, values: PrizeRowValues): Promise<string[]>;
  /** Ids of the deleted rows (empty when the id matches no prize). */
  remove(id: string): Promise<string[]>;
  /** `assign_prize_batch`: the updated participant rows, in any order. */
  assign(
    prizeId: string,
    participantIds: readonly string[],
  ): Promise<ParticipantRow[]>;
};

const COUNTED_PRIZE_COLUMNS = `${PRIZE_COLUMNS}, participants(count)`;

/** The Supabase implementation of {@link PrizeDb}. */
export function supabasePrizeDb(supabase: SupabaseClient): PrizeDb {
  return {
    async listCounted() {
      const { data, error } = await supabase
        .from("prizes")
        .select(COUNTED_PRIZE_COLUMNS)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .returns<CountedPrizeRow[]>();
      if (error) throw error;
      return data ?? [];
    },
    async getCounted(id) {
      const { data, error } = await supabase
        .from("prizes")
        .select(COUNTED_PRIZE_COLUMNS)
        .eq("id", id)
        .maybeSingle<CountedPrizeRow>();
      if (error) throw error;
      return data;
    },
    async lastSortOrder() {
      const { data, error } = await supabase
        .from("prizes")
        .select("sort_order")
        .order("sort_order", { ascending: false })
        .limit(1)
        .returns<{ sort_order: number }[]>();
      if (error) throw error;
      return data?.[0]?.sort_order ?? null;
    },
    async insert(row) {
      const { data, error } = await supabase
        .from("prizes")
        .insert(row)
        .select(PRIZE_COLUMNS)
        .single<PrizeRow>();
      if (error) throw error;
      return data;
    },
    async update(id, values) {
      const { data, error } = await supabase
        .from("prizes")
        .update(values)
        .eq("id", id)
        .select("id")
        .returns<{ id: string }[]>();
      if (error) throw error;
      return (data ?? []).map((row) => row.id);
    },
    async remove(id) {
      const { data, error } = await supabase
        .from("prizes")
        .delete()
        .eq("id", id)
        .select("id")
        .returns<{ id: string }[]>();
      if (error) throw error;
      return (data ?? []).map((row) => row.id);
    },
    async assign(prizeId, participantIds) {
      const { data, error } = await supabase
        .rpc("assign_prize_batch", {
          p_prize_id: prizeId,
          p_participant_ids: participantIds,
        })
        .returns<ParticipantRow[]>();
      if (error) throw error;
      return data ?? [];
    },
  };
}

function db(): PrizeDb {
  return supabasePrizeDb(getSupabaseClient(true));
}

// ── Catalog rules over a PrizeDb ───────────────────────────────────────────

/** A counted row as a `Prize`: `remaining = quantity - winners`. */
export function fromCounted(row: CountedPrizeRow): Prize {
  const { participants, ...prize } = row;
  return toPrize(prize, participants?.[0]?.count ?? 0);
}

export async function listPrizesWith(prizeDb: PrizeDb): Promise<Prize[]> {
  return (await mapped(() => prizeDb.listCounted())).map(fromCounted);
}

export async function createPrizeWith(
  prizeDb: PrizeDb,
  input: PrizeInput,
): Promise<Prize> {
  const last = await mapped(() => prizeDb.lastSortOrder());
  const row = await mapped(() =>
    prizeDb.insert({
      name: input.name.trim(),
      sponsor: cleanOptional(input.sponsor),
      quantity: input.quantity,
      logo_url: cleanOptional(input.logoUrl),
      sort_order: (last ?? -1) + 1,
    }),
  );
  return toPrize(row, 0);
}

export async function updatePrizeWith(
  prizeDb: PrizeDb,
  id: string,
  patch: PrizePatch,
): Promise<Prize> {
  const values: PrizeRowValues = {};
  if (patch.name !== undefined) values.name = patch.name.trim();
  if (patch.sponsor !== undefined)
    values.sponsor = cleanOptional(patch.sponsor);
  if (patch.quantity !== undefined) values.quantity = patch.quantity;
  if (patch.logoUrl !== undefined)
    values.logo_url = cleanOptional(patch.logoUrl);

  if (Object.keys(values).length > 0) {
    // The guard trigger rejects a quantity below the given-out units (ORP06)
    // under the same row lock `assign_prize_batch` takes.
    const updated = await mapped(() => prizeDb.update(id, values));
    if (updated.length === 0) throw new PrizeNotFoundError();
  }

  const row = await mapped(() => prizeDb.getCounted(id));
  if (!row) throw new PrizeNotFoundError();
  return fromCounted(row);
}

export async function deletePrizeWith(
  prizeDb: PrizeDb,
  id: string,
): Promise<void> {
  // The guard trigger raises ORP05 when the prize has winners.
  const removed = await mapped(() => prizeDb.remove(id));
  if (removed.length === 0) throw new PrizeNotFoundError();
}

export async function assignPrizeBatchWith(
  prizeDb: PrizeDb,
  prizeId: string,
  participantIds: readonly string[],
): Promise<WinnerParticipant[]> {
  const rows = await mapped(() => prizeDb.assign(prizeId, participantIds));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return participantIds.flatMap((id) => {
    const row = byId.get(id);
    return row ? [toWinnerParticipant(row)] : [];
  });
}

// ── Public API (mock store or Supabase) ────────────────────────────────────

/** The whole catalog in display order (`sort_order`, then creation). */
export async function listPrizes(): Promise<Prize[]> {
  if (isMockDb()) return viaMock((s) => s.mockListPrizes());
  return listPrizesWith(db());
}

/** Adds a prize at the end of the catalog. Empty sponsor / logoUrl become null. */
export async function createPrize(input: PrizeInput): Promise<Prize> {
  if (isMockDb()) return viaMock((s) => s.mockCreatePrize(input));
  return createPrizeWith(db(), input);
}

/**
 * Changes the given fields. The text snapshot already stored on winners
 * (`participants.prize`) is not rewritten by a rename.
 *
 * @throws PrizeNotFoundError when the id matches no prize.
 * @throws PrizeQuantityTooLowError when quantity < units already given out.
 */
export async function updatePrize(
  id: string,
  patch: PrizePatch,
): Promise<Prize> {
  if (isMockDb()) {
    const prize = await viaMock((s) => s.mockUpdatePrize(id, patch));
    if (!prize) throw new PrizeNotFoundError();
    return prize;
  }
  return updatePrizeWith(db(), id, patch);
}

/**
 * Deletes a prize that has no winners.
 *
 * @throws PrizeNotFoundError when the id matches no prize.
 * @throws PrizeHasWinnersError when participants are assigned to it.
 */
export async function deletePrize(id: string): Promise<void> {
  if (isMockDb()) {
    const removed = await viaMock((s) => s.mockDeletePrize(id));
    if (!removed) throw new PrizeNotFoundError();
    return;
  }
  return deletePrizeWith(db(), id);
}

/**
 * Confirms a batch: every participant becomes a winner of `prizeId`
 * (`won_at`, `prize_id` and the `prize` name snapshot), all or nothing.
 * Returns the winners in `participantIds` order.
 *
 * @throws PrizeNotFoundError, ParticipantNotFoundError, AlreadyWonError,
 *   PrizeOutOfStockError, InvalidParticipantIdsError — and nothing is written.
 */
export async function assignPrizeBatch(
  prizeId: string,
  participantIds: readonly string[],
): Promise<WinnerParticipant[]> {
  if (isMockDb()) {
    const rows = await viaMock((s) =>
      s.mockAssignPrizeBatch(prizeId, participantIds),
    );
    return rows.map(toWinnerParticipant);
  }
  return assignPrizeBatchWith(db(), prizeId, participantIds);
}
