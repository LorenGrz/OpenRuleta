import assert from "node:assert/strict";
import { test } from "node:test";

import {
  fitLabel,
  isUpsideDown,
  shortLabel,
  shortLabelFontSize,
  singleLabelFontSize,
} from "./wheelLabel.ts";

test("fitLabel: a short name stays on one line with a large font", () => {
  const { lines, fontSize } = fitLabel("Tote bag", 6);
  assert.deepEqual(lines, ["Tote bag"]);
  assert.ok(fontSize >= 3);
});

test("fitLabel: font shrinks as the segment count grows", () => {
  const few = fitLabel("Sticker pack deluxe set", 4).fontSize;
  const many = fitLabel("Sticker pack deluxe set", 16).fontSize;
  assert.ok(many < few);
});

test("fitLabel: a long name wraps to at most two lines and stays bounded at 16 prizes", () => {
  const { lines, fontSize } = fitLabel(
    "A".repeat(19) + " " + "B".repeat(20),
    16,
  );
  assert.equal(lines.length, 2);
  assert.ok(fontSize >= 1.6);
  for (const l of lines) assert.ok(l.length * 0.6 * fontSize <= 31 + 0.001);
});

test("fitLabel: text too long for the minimum font is cut with an ellipsis", () => {
  const { lines } = fitLabel("x".repeat(200), 16);
  assert.ok(lines.length <= 2);
  assert.ok(lines.every((l) => l.length <= 33));
  assert.ok(lines.some((l) => l.endsWith("…")));
});

test("shortLabel: first name up to 40 entries", () => {
  assert.equal(shortLabel("  Ana   María López ", 1), "Ana");
  assert.equal(shortLabel("Ana María López", 40), "Ana");
});

test("shortLabel: a long first name is cut to 12 characters with an ellipsis", () => {
  assert.equal(shortLabel("Maximilianoooo Pérez", 10), "Maximiliano…");
  assert.equal(shortLabel("Maximilianoooo Pérez", 10).length, 12);
  assert.equal(shortLabel("Bartholomewz Ruiz", 10), "Bartholomewz");
});

test("shortLabel: initials of the first two words from 41 to 60 entries", () => {
  assert.equal(shortLabel("ana maría lópez", 41), "AM");
  assert.equal(shortLabel("Ana María López", 60), "AM");
  assert.equal(shortLabel("Prince", 50), "P");
});

test("shortLabel: no label from 61 entries, nor for a blank name", () => {
  assert.equal(shortLabel("Ana María López", 61), "");
  assert.equal(shortLabel("   ", 5), "");
});

/** Width of a segment at radius r (same 0.85 margin as the layout). */
function segmentWidth(count: number, r: number): number {
  return 2 * r * Math.sin(Math.PI / count) * 0.85;
}

test("shortLabelFontSize: the longest label sets one size that fits its segment", () => {
  for (const count of [2, 5, 10, 20, 30, 40]) {
    const labels = ["Ana", shortLabel("Maximilianoooo", count)];
    const f = shortLabelFontSize(labels, count);
    assert.ok(f > 0);
    const length = 0.6 * 12 * f;
    assert.ok(length <= 31 + 1e-9, `fits the radius at ${count}`);
    const inner = 45 - length;
    assert.ok(inner >= 14 - 1e-9, `clears the hub at ${count}`);
    if (count > 2) {
      assert.ok(f <= segmentWidth(count, inner) + 1e-9, `fits at ${count}`);
    }
  }
});

test("shortLabelFontSize: shrinks as the count grows, readable at 40", () => {
  const at10 = shortLabelFontSize(["Maximiliano…"], 10);
  const at40 = shortLabelFontSize(["Maximiliano…"], 40);
  assert.ok(at40 < at10);
  assert.ok(at40 >= 2.5);
});

test("shortLabelFontSize: 0 with no text", () => {
  assert.equal(shortLabelFontSize([], 10), 0);
  assert.equal(shortLabelFontSize(["", ""], 70), 0);
});

test("singleLabelFontSize: a long name gets a smaller font that fits across", () => {
  assert.equal(singleLabelFontSize("Ana"), 6);
  const f = singleLabelFontSize("Maximiliano…");
  assert.ok(f <= 6 && 0.6 * 12 * f <= 64 + 1e-9);
});

test("isUpsideDown: only labels pointing into the left half flip", () => {
  assert.equal(isUpsideDown(0, 0), false);
  assert.equal(isUpsideDown(90, 0), false);
  assert.equal(isUpsideDown(180, 0), false);
  assert.equal(isUpsideDown(270, 0), true);
  assert.equal(isUpsideDown(181, 0), true);
  assert.equal(isUpsideDown(359, 0), true);
});

test("isUpsideDown: follows the wheel's rotation, any number of turns or sign", () => {
  assert.equal(isUpsideDown(270, 90), false);
  assert.equal(isUpsideDown(90, 180), true);
  assert.equal(isUpsideDown(90, 360 * 7 + 180), true);
  assert.equal(isUpsideDown(90, -180), true);
  assert.equal(isUpsideDown(10, -20), true);
});
