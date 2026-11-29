import {
  buildInFilter,
  insertParticipantsBatch,
  isUniqueViolation,
  type BatchResult,
} from "./batch.ts";
import { isMockDb } from "./mock-db.ts";
import { fetchAllPages, rowsFromPage, uniqueById } from "./pagination.ts";
import { getSupabaseClient } from "./supabase.ts";
import { isTransientDbError, withRetry } from "./retry.ts";
import {
  PARTICIPANT_COLUMNS,
  toWinnerParticipant,
  type Participant,
  type ParticipantInput,
  type ParticipantRow,
  type WinnerParticipant,
} from "./types.ts";

/** Thrown when a second entry uses an email that is already registered. */
export class DuplicateParticipantError extends Error {
  constructor() {
    super("Email already registered.");
    this.name = "DuplicateParticipantError";
  }
}

/** Thrown by the wheel app when an id does not match any participant. */
export class ParticipantNotFoundError extends Error {
  constructor() {
    super("Participant not found.");
    this.name = "ParticipantNotFoundError";
  }
}

/** Thrown when an operation that only applies to winners hits a non-winner. */
export class NotAWinnerError extends Error {
  constructor() {
    super("Participant has not won.");
    this.name = "NotAWinnerError";
  }
}

function cleanPrize(prize: string | null | undefined): string | null {
  const trimmed = (prize ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Loads the file-backed mock store on demand. Kept as a dynamic import so
 * `node:fs` never lands in a deployed serverless bundle — production runs with
 * Supabase configured and never reaches this.
 */
function loadMockStore(): Promise<typeof import("./mock-store.ts")> {
  return import("./mock-store.ts");
}

// ── Public form ────────────────────────────────────────────────────────────

/** Inserts a participant. Uses the anon key (INSERT-only under RLS). */
export async function addParticipant(
  input: ParticipantInput,
): Promise<Participant> {
  if (isMockDb()) {
    try {
      (await loadMockStore()).mockAddParticipant(input);
    } catch (err) {
      if (isUniqueViolation(err)) throw new DuplicateParticipantError();
      throw err;
    }
    return {
      id: "",
      name: input.name,
      email: input.email,
      document: input.document.slice(-3),
      createdAt: new Date().toISOString(),
    };
  }

  const supabase = getSupabaseClient(false);

  try {
    await withRetry(
      async () => {
        const { error, status } = await supabase.from("participants").insert({
          name: input.name,
          email: input.email,
          document: input.document ? input.document : null,
        });
        // supabase-js returns Postgres/PostgREST errors instead of throwing;
        // rethrow (with the HTTP status attached) so withRetry can classify.
        if (error) throw Object.assign(error, { status });
      },
      { isRetryable: isTransientDbError },
    );
  } catch (err) {
    // 23505 = unique_violation. Deterministic: never retried, surfaces as 409.
    if (isUniqueViolation(err)) throw new DuplicateParticipantError();
    throw err;
  }

  // The anon key cannot read the row back (RLS). The form only needs the name
  // and the last 3 characters of the document for the ticket, so return that
  // (never the full value).
  return {
    id: "",
    name: input.name,
    email: input.email,
    document: input.document.slice(-3),
    createdAt: new Date().toISOString(),
  };
}

// ── Wheel app (service_role, local only) ───────────────────────────────────

export async function listParticipants(): Promise<WinnerParticipant[]> {
  if (isMockDb()) {
    return (await loadMockStore())
      .mockListParticipants()
      .map(toWinnerParticipant);
  }

  const supabase = getSupabaseClient(true);
  // Paginated: PostgREST truncates one response at 1000 rows. `id` breaks ties
  // because an imported batch shares one created_at.
  const rows = await fetchAllPages<ParticipantRow>(async (from, to) => {
    const result = await supabase
      .from("participants")
      .select(PARTICIPANT_COLUMNS)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to)
      .returns<ParticipantRow[]>();
    return rowsFromPage(result);
  });
  return uniqueById(rows).map(toWinnerParticipant);
}

/**
 * Bulk-adds participants (CSV import) with the service_role key. Existing
 * emails are skipped, never overwritten, so winners are untouched. Repeats in
 * `inputs` count as duplicates.
 */
export async function addParticipantsBatch(
  inputs: readonly ParticipantInput[],
): Promise<BatchResult> {
  if (isMockDb()) return (await loadMockStore()).mockAddParticipants(inputs);

  const supabase = getSupabaseClient(true);
  return insertParticipantsBatch(
    {
      async existingEmails(emails) {
        const { data, error, status } = await supabase
          .from("participants")
          .select("email")
          .filter("email", "in", buildInFilter(emails))
          .returns<{ email: string }[]>();
        if (error) throw Object.assign(error, { status });
        return (data ?? []).map((r) => r.email);
      },
      async insert(rows) {
        const { error, status } = await supabase.from("participants").insert(
          rows.map((r) => ({
            name: r.name,
            email: r.email,
            document: r.document ? r.document : null,
            won_at: null,
          })),
        );
        if (error) throw Object.assign(error, { status });
      },
    },
    inputs,
  );
}

/** One participant by id, or `null` when the id matches nobody. */
export async function getParticipant(
  id: string,
): Promise<WinnerParticipant | null> {
  if (isMockDb()) {
    const row = (await loadMockStore()).mockGetParticipant(id);
    return row ? toWinnerParticipant(row) : null;
  }

  const supabase = getSupabaseClient(true);
  const { data, error } = await supabase
    .from("participants")
    .select(PARTICIPANT_COLUMNS)
    .eq("id", id)
    .maybeSingle<ParticipantRow>();
  if (error) throw error;
  return data ? toWinnerParticipant(data) : null;
}

/** Marks a participant as winner (persistent). No-op if they already won. */
export async function markWinner(
  id: string,
  prize?: string | null,
): Promise<WinnerParticipant> {
  if (isMockDb()) {
    const row = (await loadMockStore()).mockMarkWinner(id, prize ?? null);
    if (!row) throw new ParticipantNotFoundError();
    return toWinnerParticipant(row);
  }

  const supabase = getSupabaseClient(true);
  const { data, error } = await supabase
    .from("participants")
    .update({ won_at: new Date().toISOString(), prize: cleanPrize(prize) })
    .eq("id", id)
    .is("won_at", null)
    .select(PARTICIPANT_COLUMNS)
    .returns<ParticipantRow[]>();

  if (error) throw error;
  if (data && data.length > 0) return toWinnerParticipant(data[0]);

  // Nothing updated: either it does not exist or it already had won_at.
  const { data: existing, error: readErr } = await supabase
    .from("participants")
    .select(PARTICIPANT_COLUMNS)
    .eq("id", id)
    .maybeSingle<ParticipantRow>();
  if (readErr) throw readErr;
  if (!existing) throw new ParticipantNotFoundError();
  return toWinnerParticipant(existing);
}

/**
 * Records that the winner email was (re)sent: `notified_at` = now. Calling it
 * again overwrites the timestamp (resend). Only applies to winners.
 *
 * @throws ParticipantNotFoundError when the id matches nobody.
 * @throws NotAWinnerError when the participant has no `won_at`.
 */
export async function markNotified(id: string): Promise<WinnerParticipant> {
  if (isMockDb()) {
    const row = (await loadMockStore()).mockMarkNotified(id);
    if (!row) throw new ParticipantNotFoundError();
    if (!row.won_at) throw new NotAWinnerError();
    return toWinnerParticipant(row);
  }

  const supabase = getSupabaseClient(true);
  // The `won_at is not null` guard lives in the UPDATE itself, so a winner
  // undone concurrently is never stamped.
  const { data, error } = await supabase
    .from("participants")
    .update({ notified_at: new Date().toISOString() })
    .eq("id", id)
    .not("won_at", "is", null)
    .select(PARTICIPANT_COLUMNS)
    .returns<ParticipantRow[]>();

  if (error) throw error;
  if (data && data.length > 0) return toWinnerParticipant(data[0]);

  // Nothing updated: either it does not exist or it is not a winner.
  const existing = await getParticipant(id);
  if (!existing) throw new ParticipantNotFoundError();
  throw new NotAWinnerError();
}

/** Undo a single winner — back in the pool; clears prize, prize_id and notified_at. */
export async function unmarkWinner(id: string): Promise<void> {
  if (isMockDb()) return (await loadMockStore()).mockUnmarkWinner(id);

  const supabase = getSupabaseClient(true);
  const { error } = await supabase
    .from("participants")
    .update({ won_at: null, prize: null, notified_at: null, prize_id: null })
    .eq("id", id);
  if (error) throw error;
}

/** Assign / edit a participant's prize without touching won_at. */
export async function setPrize(
  id: string,
  prize: string | null,
): Promise<void> {
  if (isMockDb()) return (await loadMockStore()).mockSetPrize(id, prize);

  const supabase = getSupabaseClient(true);
  const { error } = await supabase
    .from("participants")
    .update({ prize: cleanPrize(prize) })
    .eq("id", id);
  if (error) throw error;
}

/** Deletes one participant. Irreversible. */
export async function deleteParticipant(id: string): Promise<void> {
  if (isMockDb()) return (await loadMockStore()).mockDeleteParticipant(id);

  const supabase = getSupabaseClient(true);
  const { error } = await supabase.from("participants").delete().eq("id", id);
  if (error) throw error;
}

/** Wipes every participant. Irreversible. Returns how many were removed. */
export async function deleteAllParticipants(): Promise<number> {
  if (isMockDb()) return (await loadMockStore()).mockDeleteAllParticipants();

  const supabase = getSupabaseClient(true);
  const { error, count } = await supabase
    .from("participants")
    .delete({ count: "exact" })
    .not("id", "is", null);
  if (error) throw error;
  return count ?? 0;
}

/** Clears every winner mark, prize (text and catalog id) and notification — everyone back in the pool. */
export async function resetWinners(): Promise<void> {
  if (isMockDb()) return (await loadMockStore()).mockResetWinners();

  const supabase = getSupabaseClient(true);
  const { error } = await supabase
    .from("participants")
    .update({ won_at: null, prize: null, notified_at: null, prize_id: null })
    .not("won_at", "is", null);
  if (error) throw error;
}

/** Cheap DB round-trip for the keep-alive route. */
export async function ping(): Promise<void> {
  if (isMockDb()) return;

  const supabase = getSupabaseClient(false);
  const { error } = await supabase.rpc("app_ping");
  if (error) throw error;
}
