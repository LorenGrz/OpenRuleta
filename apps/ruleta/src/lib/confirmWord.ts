/** Rules of the type-to-confirm dialog (e.g. "Delete all participants").
 *  Pure: no React, no config imports (tested with node:test). */

/**
 * True when `input` is the confirm word: surrounding spaces and letter case
 * are ignored, so "delete " matches "DELETE". An empty word never matches.
 */
export function matchesConfirmWord(input: string, word: string): boolean {
  const expected = word.trim().toLowerCase();
  return expected !== "" && input.trim().toLowerCase() === expected;
}
