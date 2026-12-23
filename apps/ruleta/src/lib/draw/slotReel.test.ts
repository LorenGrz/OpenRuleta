import assert from "node:assert/strict";
import { test } from "node:test";

import { fitFontSize, planSlotReelFrom, slotIndexAt } from "./slotReel.ts";

test("fitFontSize fills the container exactly when that lands inside the range", () => {
  // A name measured at 0.5px per 1px of font size needs a 200px font to
  // fill a 100px container.
  assert.equal(fitFontSize(0.5, 100, 10, 400), 200);
});

test("fitFontSize clamps to the max for a short name or a wide container", () => {
  assert.equal(fitFontSize(0.1, 1000, 10, 60), 60);
});

test("fitFontSize clamps to the min for a long name or a narrow container", () => {
  assert.equal(fitFontSize(2, 20, 16, 200), 16);
});

test("fitFontSize scales down for wider glyphs at the same container width", () => {
  // A wider font (bigger per-pixel width) needs a smaller font size to fit.
  assert.ok(fitFontSize(0.8, 300, 10, 400) < fitFontSize(0.4, 300, 10, 400));
});

test("fitFontSize defaults to the max for degenerate measurements", () => {
  assert.equal(fitFontSize(0, 300, 10, 60), 60);
  assert.equal(fitFontSize(-1, 300, 10, 60), 60);
  assert.equal(fitFontSize(0.5, 0, 10, 60), 60);
  assert.equal(fitFontSize(0.5, -10, 10, 60), 60);
});

test("fitFontSize is zero when the caller passes a non-positive max", () => {
  assert.equal(fitFontSize(0.5, 100, 10, 0), 0);
  assert.equal(fitFontSize(0.5, 100, 10, -5), 0);
});

// A follow-up spin starts where the reel rests and stops on the next winner.
test("planSlotReelFrom starts on the resting name and ends on the winner", () => {
  for (const [count, from, winner] of [
    [10, 3, 7],
    [10, 7, 3],
    [5, 2, 2],
    [1, 0, 0],
  ]) {
    const plan = planSlotReelFrom(count, from, winner, 12);
    assert.equal(slotIndexAt(plan, 0), from);
    assert.equal(slotIndexAt(plan, plan.steps), winner);
    assert.ok(plan.steps >= 12 && plan.steps < 12 + count);
  }
});
