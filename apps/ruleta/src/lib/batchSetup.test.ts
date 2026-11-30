import assert from "node:assert/strict";
import { test } from "node:test";

import {
  choiceAfterConfirm,
  FREE_DRAW,
  normalizedCountDraft,
  resolveBatchSetup,
} from "./batchSetup.ts";

const prize = (id: string, remaining: number) => ({ id, remaining });
const UNTOUCHED = { choice: null, countDraft: null };

test("resolveBatchSetup: defaults to the first prize with units left", () => {
  const prizes = [prize("a", 0), prize("b", 3), prize("c", 5)];
  const setup = resolveBatchSetup(prizes, 20, UNTOUCHED);
  assert.equal(setup.prize?.id, "b");
  assert.equal(setup.selectValue, "b");
});

test("resolveBatchSetup: default N is min(units left, pool)", () => {
  const prizes = [prize("a", 6)];
  assert.equal(resolveBatchSetup(prizes, 20, UNTOUCHED).count, 6);
  assert.equal(resolveBatchSetup(prizes, 4, UNTOUCHED).count, 4);
  const few = resolveBatchSetup(prizes, 4, UNTOUCHED);
  assert.equal(few.max, 4);
  assert.equal(few.countValue, "4");
});

test("resolveBatchSetup: a typed N is capped to the max", () => {
  const setup = resolveBatchSetup([prize("a", 6)], 20, {
    choice: null,
    countDraft: "50",
  });
  assert.equal(setup.max, 6);
  assert.equal(setup.count, 6);
  assert.equal(setup.countValue, "50");
});

test("resolveBatchSetup: keeps a typed N below the max", () => {
  const setup = resolveBatchSetup([prize("a", 6)], 20, {
    choice: null,
    countDraft: "2",
  });
  assert.equal(setup.count, 2);
});

test("resolveBatchSetup: an empty, zero, negative or decimal N is invalid", () => {
  for (const countDraft of ["", " ", "0", "-1", "2.5", "abc"]) {
    const setup = resolveBatchSetup([prize("a", 6)], 20, {
      choice: null,
      countDraft,
    });
    assert.equal(setup.count, null, `countDraft ${JSON.stringify(countDraft)}`);
  }
});

test("resolveBatchSetup: follows the chosen prize while it has units left", () => {
  const prizes = [prize("a", 3), prize("b", 2)];
  const setup = resolveBatchSetup(prizes, 20, {
    choice: "b",
    countDraft: null,
  });
  assert.equal(setup.prize?.id, "b");
  assert.equal(setup.count, 2);
});

test("resolveBatchSetup: a chosen prize that runs out stays chosen and blocks the spin", () => {
  const prizes = [prize("a", 3), prize("b", 0), prize("c", 1)];
  const setup = resolveBatchSetup(prizes, 20, {
    choice: "b",
    countDraft: null,
  });
  assert.equal(setup.prize?.id, "b");
  assert.equal(setup.selectValue, "b");
  assert.equal(setup.soldOut, true);
  assert.equal(setup.max, 0);
  assert.equal(setup.count, null);
});

test("resolveBatchSetup: a sold-out choice ignores a typed N", () => {
  const setup = resolveBatchSetup([prize("a", 0), prize("b", 4)], 20, {
    choice: "a",
    countDraft: "2",
  });
  assert.equal(setup.prize?.id, "a");
  assert.equal(setup.count, null);
});

test("resolveBatchSetup: a prize with units left is not sold out", () => {
  const setup = resolveBatchSetup([prize("a", 3)], 20, {
    choice: "a",
    countDraft: null,
  });
  assert.equal(setup.soldOut, false);
});

test("resolveBatchSetup: a chosen prize no longer in the catalog falls back to the default", () => {
  const prizes = [prize("a", 0), prize("b", 2)];
  const setup = resolveBatchSetup(prizes, 20, {
    choice: "deleted",
    countDraft: null,
  });
  assert.equal(setup.prize?.id, "b");
  assert.equal(setup.soldOut, false);
});

test("resolveBatchSetup: with nothing chosen, falls back to the free draw when no prize has stock", () => {
  const prizes = [prize("a", 0), prize("b", 0)];
  const setup = resolveBatchSetup(prizes, 20, UNTOUCHED);
  assert.equal(setup.prize, null);
  assert.equal(setup.soldOut, false);
  assert.equal(setup.selectValue, FREE_DRAW);
  assert.equal(setup.max, 0);
  assert.equal(setup.count, null);
});

test("resolveBatchSetup: an empty catalog is the free draw", () => {
  const setup = resolveBatchSetup([], 20, UNTOUCHED);
  assert.equal(setup.prize, null);
  assert.equal(setup.soldOut, false);
  assert.equal(setup.selectValue, FREE_DRAW);
});

test("resolveBatchSetup: choosing the free draw wins over prizes with stock", () => {
  const setup = resolveBatchSetup([prize("a", 3)], 20, {
    choice: FREE_DRAW,
    countDraft: null,
  });
  assert.equal(setup.prize, null);
  assert.equal(setup.selectValue, FREE_DRAW);
});

test("resolveBatchSetup: an empty pool leaves no valid N", () => {
  const setup = resolveBatchSetup([prize("a", 3)], 0, UNTOUCHED);
  assert.equal(setup.prize?.id, "a");
  assert.equal(setup.max, 0);
  assert.equal(setup.count, null);
});

test("normalizedCountDraft: follows the max when N is invalid or equals it", () => {
  assert.equal(normalizedCountDraft({ count: null, max: 5 }), null);
  assert.equal(normalizedCountDraft({ count: 5, max: 5 }), null);
  assert.equal(normalizedCountDraft({ count: 3, max: 5 }), "3");
});

test("choiceAfterConfirm: the drawn prize becomes the choice, else the choice is kept", () => {
  assert.equal(choiceAfterConfirm(null, "a"), "a");
  assert.equal(choiceAfterConfirm("b", "a"), "a");
  assert.equal(choiceAfterConfirm("b", null), "b");
  assert.equal(choiceAfterConfirm(null, null), null);
});

test("choiceAfterConfirm: a default prize that runs out on confirm stays chosen and sold out", () => {
  // Before: nothing chosen, the default is "a" (first with units left).
  const before = resolveBatchSetup([prize("a", 2), prize("b", 5)], 20, UNTOUCHED);
  assert.equal(before.prize?.id, "a");
  // Confirming the batch of "a" used its last 2 units.
  const after = resolveBatchSetup([prize("a", 0), prize("b", 5)], 20, {
    choice: choiceAfterConfirm(UNTOUCHED.choice, "a"),
    countDraft: null,
  });
  assert.equal(after.prize?.id, "a");
  assert.equal(after.soldOut, true);
  assert.equal(after.count, null);
});
