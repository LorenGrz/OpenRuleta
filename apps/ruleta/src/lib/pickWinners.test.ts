import assert from "node:assert/strict";
import { test } from "node:test";

import { createRng } from "./draw/random.ts";
import { pickWinners } from "./pickWinners.ts";

type Entry = { id: string; name: string };

const pool: Entry[] = Array.from({ length: 10 }, (_, i) => ({
  id: `p${i}`,
  name: `Person ${i}`,
}));
const ids = (list: { id: string }[]) => list.map((e) => e.id);

test("pickWinners: returns n distinct entries of the pool", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const picked = pickWinners(pool, 4, [], createRng(seed));
    assert.equal(picked.length, 4);
    assert.equal(new Set(ids(picked)).size, 4);
    for (const p of picked) assert.ok(pool.includes(p));
  }
});

test("pickWinners: never repeats when drawing the whole pool", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const picked = pickWinners(pool, pool.length, [], createRng(seed));
    assert.deepEqual([...ids(picked)].sort(), [...ids(pool)].sort());
  }
});

test("pickWinners: never returns an excluded id", () => {
  const excluded = ["p0", "p3", "p7"];
  for (let seed = 1; seed <= 50; seed++) {
    const picked = pickWinners(pool, 5, excluded, createRng(seed));
    assert.equal(picked.length, 5);
    for (const id of ids(picked)) assert.ok(!excluded.includes(id));
  }
});

test("pickWinners: with n above what is available returns every available entry once", () => {
  const picked = pickWinners(pool, 50, ["p1", "p2"], createRng(7));
  assert.equal(picked.length, 8);
  assert.deepEqual(
    [...ids(picked)].sort(),
    ids(pool)
      .filter((id) => id !== "p1" && id !== "p2")
      .sort(),
  );
});

test("pickWinners: returns [] for n <= 0, an empty pool or everyone excluded", () => {
  assert.deepEqual(pickWinners(pool, 0, []), []);
  assert.deepEqual(pickWinners(pool, -3, []), []);
  assert.deepEqual(pickWinners([], 3, []), []);
  assert.deepEqual(pickWinners(pool, 3, ids(pool)), []);
});

test("pickWinners: is deterministic with an injected rng", () => {
  const a = pickWinners(pool, 6, ["p4"], createRng(42));
  const b = pickWinners(pool, 6, ["p4"], createRng(42));
  assert.deepEqual(ids(a), ids(b));
});

test("pickWinners: different seeds can give a different draw", () => {
  const draws = new Set(
    Array.from({ length: 20 }, (_, seed) =>
      ids(pickWinners(pool, 3, [], createRng(seed + 1))).join(","),
    ),
  );
  assert.ok(draws.size > 1);
});

test("pickWinners: keeps the pool's objects and leaves the pool untouched", () => {
  const before = ids(pool);
  const picked = pickWinners(pool, 3, [], createRng(3));
  assert.deepEqual(ids(pool), before);
  for (const p of picked) {
    assert.equal(
      p,
      pool.find((e) => e.id === p.id),
    );
  }
});

test("pickWinners: works with the default rng", () => {
  const picked = pickWinners(pool, 3, ["p9"]);
  assert.equal(picked.length, 3);
  assert.equal(new Set(ids(picked)).size, 3);
  assert.ok(!ids(picked).includes("p9"));
});
