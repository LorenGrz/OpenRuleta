import assert from "node:assert/strict";
import { test } from "node:test";

import { fill } from "./fill.ts";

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
