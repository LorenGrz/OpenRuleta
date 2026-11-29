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
 */
import { isMockDb } from "./mock-db.ts";
import { ParticipantNotFoundError } from "./participants.ts";
import {
  AlreadyWonError,
  dbErrorCode,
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

function cleanOptional(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** A prize row with PostgREST's embedded count of its assigned participants. */
type CountedPrizeRow = PrizeRow & { participants: { count: number }[] | null };

const COUNTED_PRIZE_COLUMNS = `${PRIZE_COLUMNS}, participants(count)`;

function fromCounted(row: CountedPrizeRow): Prize {
  const { participants, ...prize } = row;
  return toPrize(prize, participants?.[0]?.count ?? 0);
}

async function getPrize(id: string): Promise<Prize | null> {
  const supabase = getSupabaseClient(true);
  const { data, error } = await supabase
    .from("prizes")
    .select(COUNTED_PRIZE_COLUMNS)
    .eq("id", id)
    .maybeSingle<CountedPrizeRow>();
  if (error) throw error;
  return data ? fromCounted(data) : null;
}

/** The whole catalog in display order (`sort_order`, then creation). */
export async function listPrizes(): Promise<Prize[]> {
  if (isMockDb()) return viaMock((s) => s.mockListPrizes());

  const supabase = getSupabaseClient(true);
  const { data, error } = await supabase
    .from("prizes")
    .select(COUNTED_PRIZE_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .returns<CountedPrizeRow[]>();
  if (error) throw error;
  return (data ?? []).map(fromCounted);
}

/** Adds a prize at the end of the catalog. Empty sponsor / logoUrl become null. */
export async function createPrize(input: PrizeInput): Promise<Prize> {
  if (isMockDb()) return viaMock((s) => s.mockCreatePrize(input));

  const supabase = getSupabaseClient(true);
  const { data: last, error: lastErr } = await supabase
    .from("prizes")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .returns<{ sort_order: number }[]>();
  if (lastErr) throw lastErr;

  const { data, error } = await supabase
    .from("prizes")
    .insert({
      name: input.name.trim(),
      sponsor: cleanOptional(input.sponsor),
      quantity: input.quantity,
      logo_url: cleanOptional(input.logoUrl),
      sort_order: (last?.[0]?.sort_order ?? -1) + 1,
    })
    .select(PRIZE_COLUMNS)
    .single<PrizeRow>();
  if (error) throw error;
  return toPrize(data, 0);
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

  const values: Partial<Omit<PrizeRow, "id" | "sort_order" | "created_at">> =
    {};
  if (patch.name !== undefined) values.name = patch.name.trim();
  if (patch.sponsor !== undefined)
    values.sponsor = cleanOptional(patch.sponsor);
  if (patch.quantity !== undefined) values.quantity = patch.quantity;
  if (patch.logoUrl !== undefined)
    values.logo_url = cleanOptional(patch.logoUrl);

  const supabase = getSupabaseClient(true);
  if (Object.keys(values).length > 0) {
    // The guard trigger rejects a quantity below the given-out units (ORP06)
    // under the same row lock `assign_prize_batch` takes.
    const { data, error } = await supabase
      .from("prizes")
      .update(values)
      .eq("id", id)
      .select("id")
      .returns<{ id: string }[]>();
    if (error) throw mapPrizeError(error);
    if (!data || data.length === 0) throw new PrizeNotFoundError();
  }

  const prize = await getPrize(id);
  if (!prize) throw new PrizeNotFoundError();
  return prize;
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

  const supabase = getSupabaseClient(true);
  // The guard trigger raises ORP05 when the prize has winners.
  const { data, error } = await supabase
    .from("prizes")
    .delete()
    .eq("id", id)
    .select("id")
    .returns<{ id: string }[]>();
  if (error) throw mapPrizeError(error);
  if (!data || data.length === 0) throw new PrizeNotFoundError();
}

/**
 * Confirms a batch: every participant becomes a winner of `prizeId`
 * (`won_at`, `prize_id` and the `prize` name snapshot), all or nothing.
 * Returns the winners in `participantIds` order.
 *
 * @throws PrizeNotFoundError, ParticipantNotFoundError, AlreadyWonError,
 *   PrizeOutOfStockError — and nothing is written.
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

  const supabase = getSupabaseClient(true);
  const { data, error } = await supabase
    .rpc("assign_prize_batch", {
      p_prize_id: prizeId,
      p_participant_ids: participantIds,
    })
    .returns<ParticipantRow[]>();
  if (error) throw mapPrizeError(error);

  const byId = new Map((data ?? []).map((row) => [row.id, row]));
  return participantIds.flatMap((id) => {
    const row = byId.get(id);
    return row ? [toWinnerParticipant(row)] : [];
  });
}
