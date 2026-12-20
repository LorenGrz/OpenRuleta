/** Wheel label rules, in the wheel's 100-unit viewBox (pure, no config
 *  imports; tested with node:test):
 *  - `fitLabel`: a full (multi-word) label, one or two lines (prize wheel).
 *  - `shortLabel` / `shortLabelFontSize`: the raffle's first name or
 *    initials by entry count, one font for the whole wheel.
 *  - `singleLabelFontSize`: the lone entry's name, written level.
 *  - `isUpsideDown`: when a radial label must turn 180° to read upright.
 *  Labels run along the radius and end at the rim, so their length is bounded
 *  by the rim-to-hub distance and their height by the segment's width. */

const RIM_RADIUS = 48;
/** Radius where a label ends, just inside the rim. */
export const LABEL_TEXT_END_RADIUS = RIM_RADIUS - 3;
/** Radius a label may reach towards the hub (the hub's radius is 12). */
export const LABEL_TEXT_START_RADIUS = 14;
/** Room for a label along the radius, rim end to hub end. */
export const LABEL_TEXT_LENGTH =
  LABEL_TEXT_END_RADIUS - LABEL_TEXT_START_RADIUS;
/** Radius at which the segment width limits the stacked lines. */
const WIDTH_RADIUS = 20;
/** Average glyph width, in em. */
export const LABEL_CHAR_WIDTH = 0.6;
/** Share of a segment's width a label may fill. */
export const LABEL_WIDTH_MARGIN = 0.85;
/** Line height of a two-line label, in em. */
export const LABEL_LINE_HEIGHT = 1.15;
const MAX_FONT = 4.2;
const MIN_FONT = 1.6;
const MAX_LINES = 2;

export type LabelLayout = { lines: string[]; fontSize: number };

function splitInTwo(text: string): string[] {
  const words = text.split(" ");
  if (words.length < 2) {
    const half = Math.ceil(text.length / 2);
    return [text.slice(0, half), text.slice(half)].filter(Boolean);
  }
  let best: string[] = [text];
  let bestMax = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    const max = Math.max(a.length, b.length);
    if (max < bestMax) {
      bestMax = max;
      best = [a, b];
    }
  }
  return best;
}

function fontFor(lines: string[], count: number): number {
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const halfSegment =
    (Math.min(360 / Math.max(count, 1), 180) / 2) * (Math.PI / 180);
  const available =
    2 * WIDTH_RADIUS * Math.sin(halfSegment) * LABEL_WIDTH_MARGIN;
  return Math.min(
    MAX_FONT,
    LABEL_TEXT_LENGTH / (LABEL_CHAR_WIDTH * longest),
    available / (LABEL_LINE_HEIGHT * lines.length),
  );
}

function clip(line: string, maxChars: number): string {
  return line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line;
}

/**
 * Picks one or two lines and the font size that fits the segment, never
 * smaller than MIN_FONT (longer text is cut with an ellipsis instead).
 */
export function fitLabel(name: string, count: number): LabelLayout {
  const text = name.trim().replace(/\s+/g, " ");
  const options = [[text], ...(text.length > 1 ? [splitInTwo(text)] : [])]
    .slice(0, MAX_LINES)
    .map((lines) => ({ lines, fontSize: fontFor(lines, count) }));
  const best = options.reduce((a, b) => (b.fontSize > a.fontSize ? b : a));

  const fontSize = Math.max(best.fontSize, MIN_FONT);
  const maxChars = Math.floor(
    LABEL_TEXT_LENGTH / (LABEL_CHAR_WIDTH * fontSize),
  );
  return { lines: best.lines.map((l) => clip(l, maxChars)), fontSize };
}

/** Up to this many entries the raffle wheel shows each first name. */
export const FIRST_NAME_MAX_COUNT = 40;
/** Up to this many entries it shows initials; above it, no labels. */
export const INITIALS_MAX_COUNT = 60;
/** A longer first name is cut to this many characters, ellipsis included. */
export const FIRST_NAME_MAX_CHARS = 12;

/**
 * Short raffle label: the first name (cut with an ellipsis past
 * FIRST_NAME_MAX_CHARS) up to FIRST_NAME_MAX_COUNT entries, the initials of
 * the first two words up to INITIALS_MAX_COUNT, and nothing above that.
 */
export function shortLabel(name: string, count: number): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (count <= FIRST_NAME_MAX_COUNT) {
    const first = parts[0];
    return first.length > FIRST_NAME_MAX_CHARS
      ? `${first.slice(0, FIRST_NAME_MAX_CHARS - 1)}…`
      : first;
  }
  if (count <= INITIALS_MAX_COUNT) {
    return parts
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("");
  }
  return "";
}

/**
 * Largest font for a one-line radial label of `chars` characters that ends at
 * the rim: it must fit the radius (rim to hub) and the segment's width at the
 * label's inner end, the narrowest point it reaches.
 * Width at radius r: 2·r·sin(half)·LABEL_WIDTH_MARGIN; inner end:
 * r = END - LABEL_CHAR_WIDTH·chars·f.
 */
function radialFont(chars: number, count: number): number {
  const half = (Math.min(360 / Math.max(count, 1), 180) / 2) * (Math.PI / 180);
  const k = 2 * Math.sin(half) * LABEL_WIDTH_MARGIN;
  const c = Math.max(chars, 1);
  return Math.min(
    MAX_FONT,
    LABEL_TEXT_LENGTH / (LABEL_CHAR_WIDTH * c),
    (k * LABEL_TEXT_END_RADIUS) / (1 + k * LABEL_CHAR_WIDTH * c),
  );
}

/**
 * One font size for every short label of a wheel with `count` segments, set
 * by the longest label so no label overlaps its neighbours or leaves its
 * segment, and all of them read at the same size.
 */
export function shortLabelFontSize(
  labels: readonly string[],
  count: number,
): number {
  const longest = Math.max(0, ...labels.map((l) => l.length));
  return longest === 0 ? 0 : radialFont(longest, count);
}

/** Largest font of the lone label of a one-entry wheel. */
export const SINGLE_LABEL_MAX_FONT = 6;
/**
 * Width the lone label may take: inside the chord where Wheel writes it
 * (0.6 of the rim radius above the centre, about 77 units wide).
 */
export const SINGLE_LABEL_MAX_WIDTH = 64;

/** Font of the lone label of a one-entry wheel, written level across it. */
export function singleLabelFontSize(text: string): number {
  return Math.min(
    SINGLE_LABEL_MAX_FONT,
    SINGLE_LABEL_MAX_WIDTH / (LABEL_CHAR_WIDTH * Math.max(text.length, 1)),
  );
}

/**
 * Whether a radial label would read upside down. The label points from the
 * hub towards its segment's middle; on screen that is `midDeg + rotationDeg`
 * clockwise from the top. Pointing into the left half (past 180°), its text
 * runs right to left, so it gets turned 180° and anchored at the rim from the
 * other side.
 */
export function isUpsideDown(midDeg: number, rotationDeg: number): boolean {
  const screen = (((midDeg + rotationDeg) % 360) + 360) % 360;
  return screen > 180;
}
