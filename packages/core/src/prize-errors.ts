/**
 * SQLSTATE codes raised by the prize catalog in supabase/schema.sql
 * (`assign_prize_batch` and the `prizes_guard_delivered` trigger). The mock
 * store throws `{ code }` errors with the same values, so `prize-catalog.ts`
 * maps both backends to the typed errors below in one place. No imports:
 * the mock store pulls this file in.
 */
export const PRIZE_DB_ERROR = {
  prizeNotFound: "ORP01",
  outOfStock: "ORP02",
  alreadyWon: "ORP03",
  participantNotFound: "ORP04",
  hasWinners: "ORP05",
  quantityBelowDelivered: "ORP06",
  /** Standard `invalid_parameter_value`: empty or repeated participant ids. */
  invalidIds: "22023",
} as const;

/** The `code` of a Postgres / PostgREST / mock-store error, else null. */
export function dbErrorCode(err: unknown): string | null {
  if (typeof err !== "object" || err === null || !("code" in err)) return null;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

/** Thrown when a prize id matches no catalog prize. */
export class PrizeNotFoundError extends Error {
  constructor() {
    super("Prize not found.");
    this.name = "PrizeNotFoundError";
  }
}

/** Thrown when a batch asks for more units than the prize has left. */
export class PrizeOutOfStockError extends Error {
  constructor() {
    super("Not enough units of this prize left.");
    this.name = "PrizeOutOfStockError";
  }
}

/** Thrown when a batch includes someone who already has `won_at`. */
export class AlreadyWonError extends Error {
  constructor() {
    super("A participant in the batch has already won.");
    this.name = "AlreadyWonError";
  }
}

/** Thrown when deleting a prize that still has winners assigned. */
export class PrizeHasWinnersError extends Error {
  constructor() {
    super("The prize has winners.");
    this.name = "PrizeHasWinnersError";
  }
}

/** Thrown when a batch's participant id list is empty or repeats an id. */
export class InvalidParticipantIdsError extends Error {
  constructor() {
    super("The participant id list is empty or repeats an id.");
    this.name = "InvalidParticipantIdsError";
  }
}

/** Thrown when an update would set quantity below the units already given out. */
export class PrizeQuantityTooLowError extends Error {
  constructor() {
    super("Quantity is below the units already given out.");
    this.name = "PrizeQuantityTooLowError";
  }
}
