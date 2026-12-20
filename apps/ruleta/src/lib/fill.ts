/** Fills `{key}` placeholders of a config message. Every occurrence of a key
 *  is replaced; unknown placeholders stay as they are. No config imports
 *  (tested with node:test). */
export function fill(
  template: string,
  vars: Record<string, string | number>,
): string {
  return Object.entries(vars).reduce(
    (acc, [key, value]) => acc.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

/**
 * Picks the config message for a count: `one` when `n` is 1, else `other`
 * (then fill `{n}` with {@link fill}). Enough for the template's English and
 * the forks' Spanish; a language with more plural forms needs Intl.PluralRules.
 */
export function plural(
  n: number,
  messages: { one: string; other: string },
): string {
  return n === 1 ? messages.one : messages.other;
}
