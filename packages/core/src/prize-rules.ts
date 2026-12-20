/**
 * Prize catalog limits and normalization shared by core (Supabase and the
 * mock store) and the wheel app's request/form rules. The length limits match
 * the `prizes` check constraints in supabase/schema.sql. No imports: the mock
 * store pulls this file in.
 */

/** Longest prize name (characters, after trimming). */
export const PRIZE_NAME_MAX_LENGTH = 80;
/** Longest sponsor name (characters). */
export const PRIZE_SPONSOR_MAX_LENGTH = 80;
/** Longest logo path (characters). */
export const PRIZE_LOGO_URL_MAX_LENGTH = 300;

/** Trims an optional text field; blank or missing becomes null. */
export function cleanOptional(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}
