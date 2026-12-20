import assert from "node:assert/strict";
import { test } from "node:test";

import { createRng } from "./draw/random.ts";
import { redrawSlot } from "./redrawSlot.ts";

type Entry = { id: string; name: string };

const pool: Entry[] = Array.from({ length: 10 }, (_, i) => ({
  id: `p${i}`,
  name: `Person ${i}`,
}));
const byId = (id: string) => pool.find((e) => e.id === id) as Entry;
const idsOf = (slots: (Entry | null)[]) => slots.map((s) => s?.id ?? null);

const batch = (): (Entry | null)[] => [byId("p0"), byId("p1"), byId("p2")];

test("redrawSlot: never picks someone in the batch, an absentee, or repeats", () => {
  const absent = ["p3", "p4"];
  for (let seed = 1; seed <= 50; seed++) {
    const slots = batch();
    const next = redrawSlot(slots, 1, pool, absent, createRng(seed));
    const picked = next[1];
    assert.ok(picked, "a candidate is left, so the slot is filled");
    assert.ok(!["p0", "p1", "p2"].includes(picked.id));
    assert.ok(!absent.includes(picked.id));
    const filled = idsOf(next).filter((id) => id !== null);
    assert.equal(new Set(filled).size, filled.length);
  }
});

test("redrawSlot: the slot is left empty when nobody is left to draw", () => {
  const smallPool = [byId("p0"), byId("p1"), byId("p2"), byId("p3")];
  const next = redrawSlot(batch(), 2, smallPool, ["p3"], createRng(1));
  assert.deepEqual(idsOf(next), ["p0", "p1", null]);
});

test("redrawSlot: is deterministic with an injected rng", () => {
  const a = redrawSlot(batch(), 0, pool, ["p5"], createRng(42));
  const b = redrawSlot(batch(), 0, pool, ["p5"], createRng(42));
  assert.deepEqual(idsOf(a), idsOf(b));
});

test("redrawSlot: leaves the other slots in place", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const slots = batch();
    const next = redrawSlot(slots, 1, pool, [], createRng(seed));
    assert.equal(next.length, slots.length);
    assert.equal(next[0], slots[0]);
    assert.equal(next[2], slots[2]);
  }
});

test("redrawSlot: does not mutate the slots, the pool or the absentees", () => {
  const slots = batch();
  const slotsBefore = idsOf(slots);
  const poolBefore = pool.map((e) => e.id);
  const absent = ["p6"];
  const next = redrawSlot(slots, 0, pool, absent, createRng(3));
  assert.notEqual(next, slots);
  assert.deepEqual(idsOf(slots), slotsBefore);
  assert.deepEqual(
    pool.map((e) => e.id),
    poolBefore,
  );
  assert.deepEqual(absent, ["p6"]);
});

test("redrawSlot: returns the slots unchanged for an index out of range", () => {
  const slots = batch();
  for (const index of [-1, 3, 10, 1.5]) {
    assert.deepEqual(
      idsOf(redrawSlot(slots, index, pool, [], createRng(1))),
      idsOf(slots),
    );
  }
});

test("redrawSlot: returns the slots unchanged when the slot is already empty", () => {
  const slots: (Entry | null)[] = [byId("p0"), null, byId("p2")];
  const next = redrawSlot(slots, 1, pool, [], createRng(1));
  assert.deepEqual(idsOf(next), ["p0", null, "p2"]);
});

test("redrawSlot: an empty slot elsewhere does not block the redraw", () => {
  const slots: (Entry | null)[] = [byId("p0"), null, byId("p2")];
  for (let seed = 1; seed <= 20; seed++) {
    const next = redrawSlot(slots, 0, pool, [], createRng(seed));
    assert.ok(next[0]);
    assert.ok(!["p0", "p2"].includes(next[0].id));
    assert.equal(next[1], null);
  }
});

test("redrawSlot: works with the default rng", () => {
  const next = redrawSlot(batch(), 2, pool, ["p9"]);
  assert.ok(next[2]);
  assert.ok(!["p0", "p1", "p2", "p9"].includes(next[2].id));
});
