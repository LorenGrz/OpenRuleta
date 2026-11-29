/**
 * File-backed mock store. Lets the whole repo run end to end with **no
 * Supabase**: when `isMockDb()` is true (see `mock-db.ts`), `participants.ts`
 * lazily imports this module so `pnpm dev:form` and `pnpm dev:ruleta` work
 * immediately and share the same data (sign someone up on the form, watch them
 * show up on the wheel).
 *
 * The store is a single JSON file, by default under the OS temp dir
 * (`openruleta-mock-db.json`); override with `OPENRULETA_MOCK_DB_FILE`. Delete
 * it (or run `pnpm mock:reset`) to start over from the seed data.
 *
 * NOT for production: one JSON file, naive read-modify-write, no locking. It is
 * loaded lazily precisely so it never ends up in a deployed serverless bundle.
 */

import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { PRIZE_DB_ERROR } from "./prize-errors.ts";
import {
  toPrize,
  type ParticipantRow,
  type Prize,
  type PrizeInput,
  type PrizePatch,
  type PrizeRow,
} from "./types.ts";

const FILE =
  process.env.OPENRULETA_MOCK_DB_FILE?.trim() ||
  join(tmpdir(), "openruleta-mock-db.json");

type Store = { participants: ParticipantRow[]; prizes: PrizeRow[] };

const SEED_NAMES = [
  "María González",
  "Juan Pérez",
  "Sofía Rodríguez",
  "Mateo Fernández",
  "Valentina López",
  "Benjamín Martínez",
  "Camila Sánchez",
  "Thiago Gómez",
  "Isabella Díaz",
  "Lucas Romero",
  "Martina Torres",
  "Joaquín Ruiz",
  "Emma Álvarez",
  "Bautista Molina",
];

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]+/g, ".")
    .replace(/^\.|\.$/g, "");
}

function seed(): Store {
  const now = Date.now();
  const participants: ParticipantRow[] = SEED_NAMES.map((name, i) => {
    // One pre-marked winner so "View winners" and CSV export have something.
    const isWinner = i === 3;
    return {
      id: randomUUID(),
      name,
      email: `${slugify(name)}@example.com`,
      doc_last3: null,
      document: String(20_000_000 + ((i * 1_370_137) % 30_000_000)),
      created_at: new Date(
        now - (SEED_NAMES.length - i) * 90_000,
      ).toISOString(),
      won_at: isWinner ? new Date(now - 60_000).toISOString() : null,
      prize: isWinner ? "Mechanical keyboard" : null,
      notified_at: null,
      prize_id: null,
    };
  });
  // Empty catalog: the wheel works as before until prizes are added
  // (`pnpm mock:seed` loads the example prizes from packages/config).
  return { participants, prizes: [] };
}

// The `/*turbopackIgnore: true*/` markers tell the bundler this dynamic-path
// filesystem access is deliberate, so it does not trace the whole project into
// the build output. This module is only ever loaded when the mock is active.
function read(): Store {
  try {
    if (!existsSync(/*turbopackIgnore: true*/ FILE)) {
      const fresh = seed();
      write(fresh);
      return fresh;
    }
    const raw = readFileSync(/*turbopackIgnore: true*/ FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<Store>;
    return {
      participants: Array.isArray(parsed.participants)
        ? (parsed.participants as ParticipantRow[])
        : [],
      // Files written before the prize catalog have no `prizes` key.
      prizes: Array.isArray(parsed.prizes) ? (parsed.prizes as PrizeRow[]) : [],
    };
  } catch {
    return { participants: [], prizes: [] };
  }
}

function write(store: Store): void {
  const dir = dirname(FILE);
  if (!existsSync(/*turbopackIgnore: true*/ dir)) {
    mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  }
  const tmp = `${FILE}.${process.pid}.tmp`;
  writeFileSync(
    /*turbopackIgnore: true*/ tmp,
    JSON.stringify(store, null, 2),
    "utf8",
  );
  // Atomic swap so a concurrent reader never sees a torn file.
  renameSync(/*turbopackIgnore: true*/ tmp, FILE);
}

function byCreatedAtAsc(rows: ParticipantRow[]): ParticipantRow[] {
  return [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

function cleanPrize(prize: string | null | undefined): string | null {
  const trimmed = (prize ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

// ── Operations (mirror the real ones in participants.ts) ───────────────────

export function mockListParticipants(): ParticipantRow[] {
  return byCreatedAtAsc(read().participants);
}

/** Throws `{ code: "23505" }` on a duplicate email, like Postgres would. */
export function mockAddParticipant(input: {
  name: string;
  email: string;
  document: string;
}): void {
  const store = read();
  const email = input.email.toLowerCase();
  if (store.participants.some((p) => p.email.toLowerCase() === email)) {
    throw Object.assign(new Error("Email already registered."), {
      code: "23505",
    });
  }
  store.participants.push({
    id: randomUUID(),
    name: input.name,
    email: input.email,
    doc_last3: null,
    document: input.document ? input.document : null,
    created_at: new Date().toISOString(),
    won_at: null,
    prize: null,
    notified_at: null,
    prize_id: null,
  });
  write(store);
}

/**
 * Bulk insert with a single file write. Skips emails that already exist or
 * repeat inside `inputs` (counted as duplicates); never touches existing rows.
 */
export function mockAddParticipants(
  inputs: readonly { name: string; email: string; document: string }[],
): { inserted: number; duplicates: number } {
  const store = read();
  const known = new Set(store.participants.map((p) => p.email.toLowerCase()));
  const createdAt = new Date().toISOString();
  let inserted = 0;
  for (const input of inputs) {
    const email = input.email.toLowerCase();
    if (known.has(email)) continue;
    known.add(email);
    store.participants.push({
      id: randomUUID(),
      name: input.name,
      email: input.email,
      doc_last3: null,
      document: input.document ? input.document : null,
      created_at: createdAt,
      won_at: null,
      prize: null,
      notified_at: null,
      prize_id: null,
    });
    inserted++;
  }
  if (inserted > 0) write(store);
  return { inserted, duplicates: inputs.length - inserted };
}

/** Returns the row, or `null` when the id matches nobody. */
export function mockGetParticipant(id: string): ParticipantRow | null {
  return read().participants.find((p) => p.id === id) ?? null;
}

/** Returns the row, or `null` when the id matches nobody. */
export function mockMarkWinner(
  id: string,
  prize: string | null,
): ParticipantRow | null {
  const store = read();
  const row = store.participants.find((p) => p.id === id);
  if (!row) return null;
  if (!row.won_at) {
    row.won_at = new Date().toISOString();
    row.prize = cleanPrize(prize);
    write(store);
  }
  return row;
}

export function mockUnmarkWinner(id: string): void {
  const store = read();
  const row = store.participants.find((p) => p.id === id);
  if (!row) return;
  row.won_at = null;
  row.prize = null;
  row.notified_at = null;
  row.prize_id = null;
  write(store);
}

/**
 * Stamps `notified_at` = now, but only on a winner (`won_at` set) — same guard
 * as the real UPDATE. Returns the row (unchanged when it is not a winner), or
 * `null` when the id matches nobody; `participants.ts` maps that to errors.
 */
export function mockMarkNotified(id: string): ParticipantRow | null {
  const store = read();
  const row = store.participants.find((p) => p.id === id);
  if (!row) return null;
  if (row.won_at) {
    row.notified_at = new Date().toISOString();
    write(store);
  }
  return row;
}

export function mockSetPrize(id: string, prize: string | null): void {
  const store = read();
  const row = store.participants.find((p) => p.id === id);
  if (!row) return;
  row.prize = cleanPrize(prize);
  write(store);
}

export function mockDeleteParticipant(id: string): void {
  const store = read();
  store.participants = store.participants.filter((p) => p.id !== id);
  write(store);
}

export function mockDeleteAllParticipants(): number {
  const store = read();
  const removed = store.participants.length;
  store.participants = [];
  write(store);
  return removed;
}

export function mockResetWinners(): void {
  const store = read();
  for (const p of store.participants) {
    p.won_at = null;
    p.prize = null;
    p.notified_at = null;
    p.prize_id = null;
  }
  write(store);
}

// ── Prize catalog (mirrors supabase/schema.sql) ────────────────────────────
// Errors are thrown as `{ code }` with the SQLSTATEs of the real function and
// trigger (see prize-errors.ts); prize-catalog.ts maps them to typed errors.
// Every operation validates first and writes once, so a failure changes nothing.

function dbError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

// Same limits as the `prizes` check constraints (SQLSTATE 23514).
const MAX_PRIZE_NAME = 80;
const MAX_PRIZE_SPONSOR = 80;
const MAX_PRIZE_LOGO_URL = 300;

function checkPrizeRow(row: PrizeRow): void {
  const name = row.name.trim();
  if (
    name.length === 0 ||
    row.name.length > MAX_PRIZE_NAME ||
    (row.sponsor !== null && row.sponsor.length > MAX_PRIZE_SPONSOR) ||
    (row.logo_url !== null && row.logo_url.length > MAX_PRIZE_LOGO_URL) ||
    !Number.isInteger(row.quantity) ||
    row.quantity <= 0
  ) {
    throw dbError("23514", "Prize violates a check constraint.");
  }
}

function cleanOptional(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function delivered(store: Store, prizeId: string): number {
  return store.participants.filter((p) => p.prize_id === prizeId).length;
}

function prizeOf(store: Store, row: PrizeRow): Prize {
  return toPrize(row, delivered(store, row.id));
}

function byCatalogOrder(a: PrizeRow, b: PrizeRow): number {
  return (
    a.sort_order - b.sort_order ||
    a.created_at.localeCompare(b.created_at) ||
    a.id.localeCompare(b.id)
  );
}

export function mockListPrizes(): Prize[] {
  const store = read();
  return [...store.prizes].sort(byCatalogOrder).map((r) => prizeOf(store, r));
}

/** Appends the prize at the end of the catalog (`sort_order` = max + 1). */
export function mockCreatePrize(input: PrizeInput): Prize {
  const store = read();
  const row: PrizeRow = {
    id: randomUUID(),
    name: input.name.trim(),
    sponsor: cleanOptional(input.sponsor),
    quantity: input.quantity,
    logo_url: cleanOptional(input.logoUrl),
    sort_order:
      store.prizes.reduce((max, p) => Math.max(max, p.sort_order), -1) + 1,
    created_at: new Date().toISOString(),
  };
  checkPrizeRow(row);
  store.prizes.push(row);
  write(store);
  return prizeOf(store, row);
}

/** Returns the updated prize, or `null` when the id matches no prize. */
export function mockUpdatePrize(id: string, patch: PrizePatch): Prize | null {
  const store = read();
  const index = store.prizes.findIndex((p) => p.id === id);
  if (index === -1) return null;
  const current = store.prizes[index];
  const next: PrizeRow = { ...current };
  if (patch.name !== undefined) next.name = patch.name.trim();
  if (patch.sponsor !== undefined) next.sponsor = cleanOptional(patch.sponsor);
  if (patch.quantity !== undefined) next.quantity = patch.quantity;
  if (patch.logoUrl !== undefined) next.logo_url = cleanOptional(patch.logoUrl);
  checkPrizeRow(next);
  if (next.quantity < delivered(store, id)) {
    throw dbError(
      PRIZE_DB_ERROR.quantityBelowDelivered,
      "prize_quantity_below_delivered",
    );
  }
  store.prizes[index] = next;
  write(store);
  return prizeOf(store, next);
}

/** Returns false when the id matches no prize. */
export function mockDeletePrize(id: string): boolean {
  const store = read();
  if (!store.prizes.some((p) => p.id === id)) return false;
  if (delivered(store, id) > 0) {
    throw dbError(PRIZE_DB_ERROR.hasWinners, "prize_has_winners");
  }
  store.prizes = store.prizes.filter((p) => p.id !== id);
  write(store);
  return true;
}

/**
 * All-or-nothing, same checks and order as `assign_prize_batch`: valid id
 * list, prize exists, every participant exists, nobody already won, enough
 * units left. Returns the updated rows in `participantIds` order.
 */
export function mockAssignPrizeBatch(
  prizeId: string,
  participantIds: readonly string[],
): ParticipantRow[] {
  const store = read();
  if (
    participantIds.length === 0 ||
    new Set(participantIds).size !== participantIds.length
  ) {
    throw dbError(PRIZE_DB_ERROR.invalidIds, "invalid_participant_ids");
  }
  const prize = store.prizes.find((p) => p.id === prizeId);
  if (!prize) throw dbError(PRIZE_DB_ERROR.prizeNotFound, "prize_not_found");

  const rows: ParticipantRow[] = [];
  for (const id of participantIds) {
    const row = store.participants.find((p) => p.id === id);
    if (!row) {
      throw dbError(
        PRIZE_DB_ERROR.participantNotFound,
        "participant_not_found",
      );
    }
    rows.push(row);
  }
  if (rows.some((r) => r.won_at)) {
    throw dbError(PRIZE_DB_ERROR.alreadyWon, "already_won");
  }
  if (prize.quantity - delivered(store, prizeId) < rows.length) {
    throw dbError(PRIZE_DB_ERROR.outOfStock, "prize_out_of_stock");
  }

  const now = new Date().toISOString();
  for (const row of rows) {
    row.won_at = now;
    row.prize_id = prizeId;
    row.prize = prize.name;
  }
  write(store);
  return rows;
}
