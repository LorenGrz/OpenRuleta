import assert from "node:assert/strict";
import { test } from "node:test";

import { fill, plural } from "./fill.ts";

test("fill: replaces every occurrence of each placeholder", () => {
  assert.equal(
    fill("{name} won {prize}! Congrats, {name}.", {
      name: "Ana",
      prize: "Mug",
    }),
    "Ana won Mug! Congrats, Ana.",
  );
});

test("fill: formats numbers and keeps unknown placeholders", () => {
  assert.equal(
    fill("{n} of {total} ({x})", { n: 2, total: 5 }),
    "2 of 5 ({x})",
  );
});

test("fill: a template without placeholders is returned unchanged", () => {
  assert.equal(fill("Confirm all", { n: 3 }), "Confirm all");
});

test("plural: one for exactly 1, other for every other count", () => {
  const messages = { one: "1 winner", other: "{n} winners" };
  assert.equal(plural(1, messages), "1 winner");
  for (const n of [0, 2, 10]) {
    assert.equal(plural(n, messages), "{n} winners");
  }
  assert.equal(fill(plural(3, messages), { n: 3 }), "3 winners");
});
