import assert from "node:assert/strict";
import { test } from "node:test";

import {
  drawStepsTotalMs,
  FOLLOW_UP_BUDGET_MS,
  FOLLOW_UP_MAX_MS,
  FOLLOW_UP_MIN_MS,
  planDrawSteps,
} from "./drawSequence.ts";

test("one winner keeps the mode's own timing", () => {
  assert.deepEqual(planDrawSteps(1, 4600, 450), [
    { spinMs: 4600, holdMs: 450 },
  ]);
});

test("a few winners: long first step, short follow-ups, final hold kept", () => {
  const steps = planDrawSteps(3, 4600, 450);
  assert.deepEqual(steps[0], { spinMs: 4600, holdMs: 450 });
  assert.equal(steps[1].spinMs + steps[1].holdMs, FOLLOW_UP_MAX_MS);
  assert.equal(steps[2].holdMs, 450);
});

test("a big batch shrinks the follow-ups to fit the budget", () => {
  const steps = planDrawSteps(41, 4600, 450);
  const follow = steps[1].spinMs + steps[1].holdMs;
  assert.equal(follow, FOLLOW_UP_BUDGET_MS / 40);
  assert.ok(follow < FOLLOW_UP_MAX_MS);
});

test("follow-ups never go below the minimum, past the budget", () => {
  const steps = planDrawSteps(500, 4600, 450);
  assert.equal(steps[1].spinMs + steps[1].holdMs, FOLLOW_UP_MIN_MS);
  assert.ok(drawStepsTotalMs(steps) > FOLLOW_UP_BUDGET_MS);
});

test("rejects a count below one", () => {
  assert.throws(() => planDrawSteps(0, 4600, 450), RangeError);
});
