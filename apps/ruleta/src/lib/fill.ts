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
