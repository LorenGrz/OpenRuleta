export * from "./types.ts";
export * from "./validation.ts";
export * from "./retry.ts";
export * from "./email.ts";
export { getSupabaseClient } from "./supabase.ts";
export { isMockDb } from "./mock-db.ts";
export { MAX_IMPORT_ROWS, type BatchResult } from "./batch.ts";
export {
  addParticipant,
  addParticipantsBatch,
  listParticipants,
  getParticipant,
  markWinner,
  markNotified,
  unmarkWinner,
  setPrize,
  deleteParticipant,
  deleteAllParticipants,
  resetWinners,
  ping,
  DuplicateParticipantError,
  ParticipantNotFoundError,
  NotAWinnerError,
} from "./participants.ts";
export {
  listPrizes,
  createPrize,
  updatePrize,
  deletePrize,
  assignPrizeBatch,
  PrizeNotFoundError,
  PrizeOutOfStockError,
  AlreadyWonError,
  PrizeHasWinnersError,
  PrizeQuantityTooLowError,
  InvalidParticipantIdsError,
} from "./prize-catalog.ts";
export {
  PRIZE_NAME_MAX_LENGTH,
  PRIZE_SPONSOR_MAX_LENGTH,
  PRIZE_LOGO_URL_MAX_LENGTH,
  cleanOptional,
} from "./prize-rules.ts";
