import assert from "node:assert/strict";
import { test } from "node:test";

import { canStep, stepValue } from "./stepper.ts";

test("stepValue: moves a whole number by one", () => {
  assert.equal(stepValue("3", 1, 1, 10), "4");
  assert.equal(stepValue("3", -1, 1, 10), "2");
  assert.equal(stepValue(" 3 ", 1, 1, 10), "4");
});

test("stepValue: stays within min and max", () => {
  assert.equal(stepValue("1", -1, 1, 10), "1");
  assert.equal(stepValue("10", 1, 1, 10), "10");
  assert.equal(stepValue("50", -1, 1, 10), "10");
});

test("stepValue: an empty or invalid value starts from min", () => {
  assert.equal(stepValue("", 1, 1, 10), "1");
  assert.equal(stepValue("abc", -1, 1, 10), "1");
  assert.equal(stepValue("2.5", 1, 1, 10), "1");
});

test("canStep: disabled at the edges and when max < min", () => {
  assert.equal(canStep("1", -1, 1, 10), false);
  assert.equal(canStep("1", 1, 1, 10), true);
  assert.equal(canStep("10", 1, 1, 10), false);
  assert.equal(canStep("10", -1, 1, 10), true);
  assert.equal(canStep("3", 1, 1, 0), false);
});

test("canStep: an invalid value can always be stepped back into range", () => {
  assert.equal(canStep("", 1, 1, 10), true);
  assert.equal(canStep("abc", -1, 1, 10), true);
});
