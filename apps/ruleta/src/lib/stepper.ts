/** The − / + steppers of the numeric inputs, as pure rules (tested with
 *  node:test). Values stay strings: the input keeps whatever is typed. */

/**
 * The text after pressing − (`delta` -1) or + (`delta` 1): the current whole
 * number moved by `delta` and kept within [min, max]. An empty or invalid
 * value starts from `min`.
 */
export function stepValue(
  value: string,
  delta: number,
  min: number,
  max: number,
): string {
  const text = value.trim();
  const current = /^\d+$/.test(text) ? Number(text) : null;
  const next = current === null ? min : current + delta;
  return String(Math.min(max, Math.max(min, next)));
}

/** Whether − / + can still move the value (disabled at the edges). */
export function canStep(
  value: string,
  delta: number,
  min: number,
  max: number,
): boolean {
  if (max < min) return false;
  const text = value.trim();
  if (!/^\d+$/.test(text)) return true;
  const current = Number(text);
  return delta < 0 ? current > min : current < max;
}
