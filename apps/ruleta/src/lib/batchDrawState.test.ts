import assert from "node:assert/strict";
import { test } from "node:test";

import {
  batchReducer,
  beginConfirm,
  confirmErrorMessage,
  emptyBatchState,
  filledSlots,
  planRedraw,
  type BatchState,
} from "./batchDrawState.ts";

type Entry = { id: string };

const prize: Entry = { id: "prize-1" };
const p = (id: string): Entry => ({ id });
const MESSAGES = {
  errorOutOfStock: "out of stock",
  errorAlreadyWon: "already won",
  errorConfirmFailed: "failed",
};

function onStage(slots: (Entry | null)[]): BatchState<Entry, Entry> {
  return batchReducer(emptyBatchState<Entry, Entry>(), {
    type: "open",
    prize,
    slots,
  });
}

// ── reducer ────────────────────────────────────────────────────────────────

test("batchReducer: open puts the batch on stage and clears an old error", () => {
  const failed: BatchState<Entry, Entry> = {
    ...emptyBatchState(),
    error: "old",
  };
  const state = batchReducer(failed, {
    type: "open",
    prize,
    slots: [p("a"), p("b")],
  });
  assert.deepEqual(state.batch, { prize, slots: [p("a"), p("b")] });
  assert.equal(state.error, null);
  assert.equal(state.confirming, false);
});

test("batchReducer: a failed confirm keeps the reveal open and shows the error", () => {
  let state = onStage([p("a"), p("b")]);
  state = batchReducer(state, { type: "confirmStart" });
  assert.equal(state.confirming, true);
  state = batchReducer(state, {
    type: "confirmFailed",
    error: confirmErrorMessage("out_of_stock", MESSAGES),
  });
  assert.deepEqual(state.batch, { prize, slots: [p("a"), p("b")] });
  assert.equal(state.error, "out of stock");
  assert.equal(state.confirming, false);
});

test("batchReducer: a successful confirm closes the reveal", () => {
  let state = onStage([p("a")]);
  state = batchReducer(state, { type: "confirmStart" });
  state = batchReducer(state, { type: "confirmSucceeded" });
  assert.deepEqual(state, emptyBatchState());
});

test("batchReducer: retrying clears the previous error", () => {
  let state = onStage([p("a")]);
  state = batchReducer(state, { type: "confirmFailed", error: "failed" });
  state = batchReducer(state, { type: "confirmStart" });
  assert.equal(state.error, null);
});

test("batchReducer: confirmStart with no batch changes nothing", () => {
  const empty = emptyBatchState<Entry, Entry>();
  assert.equal(batchReducer(empty, { type: "confirmStart" }), empty);
});

test("batchReducer: discard drops the batch, but not while confirming", () => {
  const state = onStage([p("a")]);
  assert.equal(batchReducer(state, { type: "discard" }).batch, null);
  const confirming = batchReducer(state, { type: "confirmStart" });
  assert.equal(batchReducer(confirming, { type: "discard" }), confirming);
});

test("batchReducer: redraw replaces one place from the pool and clears the error", () => {
  let state = onStage([p("a"), p("b"), p("c")]);
  state = batchReducer(state, { type: "confirmFailed", error: "failed" });
  state = batchReducer(state, {
    type: "redraw",
    index: 1,
    pool: [p("a"), p("b"), p("c"), p("z")],
    absentIds: [],
    seed: 1,
  });
  assert.deepEqual(state.batch?.slots, [p("a"), p("z"), p("c")]);
  assert.equal(state.error, null);
  assert.deepEqual(state.absent, ["b"]);
});

test("batchReducer: redraw leaves the place empty when nobody is left", () => {
  const state = batchReducer(onStage([p("a"), p("b")]), {
    type: "redraw",
    index: 0,
    pool: [p("a"), p("b"), p("x")],
    absentIds: ["x"],
    seed: 1,
  });
  assert.deepEqual(state.batch?.slots, [null, p("b")]);
});

test("batchReducer: two quick redraws with stale inputs never repeat anyone", () => {
  // Both clicks come from the same render: same pool, same absentIds, and
  // neither knows about the other's absentee.
  const pool = ["a", "b", "c", "d", "e"].map(p);
  for (let seed = 1; seed <= 50; seed++) {
    let state = onStage([p("a"), p("b"), p("c")]);
    state = batchReducer(state, {
      type: "redraw",
      index: 0,
      pool,
      absentIds: [],
      seed,
    });
    state = batchReducer(state, {
      type: "redraw",
      index: 1,
      pool,
      absentIds: [],
      seed: seed + 1000,
    });
    const ids = filledSlots(state.batch?.slots ?? []).map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length, `seed ${seed}: ${ids}`);
    assert.ok(!ids.includes("a"), `seed ${seed}: absentee a drawn again`);
    assert.ok(!ids.includes("b"), `seed ${seed}: absentee b drawn again`);
  }
});

test("batchReducer: redraw is pure, the seed in the action decides the pick", () => {
  const pool = ["a", "b", "c", "d", "e", "f", "g"].map(p);
  const stage = onStage([p("a"), p("b")]);
  const redraw = (seed: number) =>
    batchReducer(stage, {
      type: "redraw",
      index: 0,
      pool,
      absentIds: [],
      seed,
    });

  const original = Math.random;
  Math.random = () => {
    throw new Error("the reducer called Math.random");
  };
  try {
    // Same state and action, same result.
    for (let seed = 1; seed <= 20; seed++) {
      assert.deepEqual(redraw(seed).batch?.slots, redraw(seed).batch?.slots);
    }
    // Different seeds reach different people.
    const picked = new Set(
      Array.from({ length: 50 }, (_, i) => redraw(i + 1).batch?.slots[0]?.id),
    );
    assert.ok(picked.size > 1);
  } finally {
    Math.random = original;
  }
});

test("batchReducer: redraw ignores confirming, no batch, empty places and bad indexes", () => {
  const state = onStage([p("a"), null]);
  const confirming = batchReducer(state, { type: "confirmStart" });
  const redraw = {
    type: "redraw",
    pool: [p("z")],
    absentIds: [],
    seed: 1,
  } as const;
  assert.equal(batchReducer(confirming, { ...redraw, index: 0 }), confirming);
  const empty = emptyBatchState<Entry, Entry>();
  assert.equal(batchReducer(empty, { ...redraw, index: 0 }), empty);
  assert.equal(batchReducer(state, { ...redraw, index: 1 }), state);
  assert.equal(batchReducer(state, { ...redraw, index: 2 }), state);
  assert.equal(batchReducer(state, { ...redraw, index: -1 }), state);
});

test("batchReducer: open, discard and success forget the absentees", () => {
  const redrawn = batchReducer(onStage([p("a")]), {
    type: "redraw",
    index: 0,
    pool: [p("z")],
    absentIds: [],
    seed: 1,
  });
  assert.deepEqual(redrawn.absent, ["a"]);
  assert.deepEqual(batchReducer(redrawn, { type: "discard" }).absent, []);
  assert.deepEqual(
    batchReducer(redrawn, { type: "open", prize, slots: [p("b")] }).absent,
    [],
  );
  const started = batchReducer(redrawn, { type: "confirmStart" });
  assert.deepEqual(
    batchReducer(started, { type: "confirmSucceeded" }).absent,
    [],
  );
});

// ── double-confirm guard ───────────────────────────────────────────────────

test("beginConfirm: sends the filled places in draw order", () => {
  assert.deepEqual(beginConfirm(onStage([p("a"), null, p("c")]), false), {
    kind: "start",
    prizeId: "prize-1",
    participantIds: ["a", "c"],
  });
});

test("beginConfirm: a second click while one is in flight is ignored", () => {
  const state = onStage([p("a")]);
  // Same frame: the state still says "not confirming", the ref says in flight.
  assert.deepEqual(beginConfirm(state, true), { kind: "ignored" });
  // Later render: the state caught up.
  const confirming = batchReducer(state, { type: "confirmStart" });
  assert.deepEqual(beginConfirm(confirming, false), { kind: "ignored" });
});

test("beginConfirm: ignored with no batch or every place empty", () => {
  assert.deepEqual(beginConfirm(emptyBatchState<Entry, Entry>(), false), {
    kind: "ignored",
  });
  assert.deepEqual(beginConfirm(onStage([null, null]), false), {
    kind: "ignored",
  });
});

// ── messages and helpers ───────────────────────────────────────────────────

test("confirmErrorMessage: maps the API code to its message", () => {
  assert.equal(confirmErrorMessage("out_of_stock", MESSAGES), "out of stock");
  assert.equal(confirmErrorMessage("already_won", MESSAGES), "already won");
  assert.equal(confirmErrorMessage("failed", MESSAGES), "failed");
  assert.equal(confirmErrorMessage(null, MESSAGES), "failed");
});

test("filledSlots: drops the empty places and keeps the order", () => {
  assert.deepEqual(filledSlots([p("a"), null, p("b")]), [p("a"), p("b")]);
});

// ── "Absent → redraw" ──────────────────────────────────────────────────────

test("planRedraw: an absentee joins skipIds, the input is not modified", () => {
  const skipIds = new Set(["x"]);
  const plan = planRedraw([p("a"), p("b")], 1, skipIds, "absent");
  assert.ok(plan);
  assert.equal(plan.leavingId, "b");
  assert.deepEqual([...plan.skipIds].sort(), ["b", "x"]);
  assert.deepEqual([...skipIds], ["x"]);
});

test("planRedraw: a donor stays in the pool for the next prize", () => {
  const plan = planRedraw([p("a"), p("b")], 0, new Set(["x"]), "donated");
  assert.ok(plan);
  assert.equal(plan.leavingId, "a");
  assert.deepEqual([...plan.skipIds], ["x"]);
});

test("batchReducer: a donor is never redrawn into the same batch", () => {
  // The donor is still in the pool (not skipped) but this batch left them.
  for (const seed of [1, 2, 3, 4, 5]) {
    let state = onStage([p("a"), p("b")]);
    const pool = [p("a"), p("b"), p("c"), p("d")];
    state = batchReducer(state, {
      type: "redraw",
      index: 0,
      pool,
      absentIds: [],
      seed,
    });
    state = batchReducer(state, {
      type: "redraw",
      index: 1,
      pool,
      absentIds: [],
      seed: seed + 10,
    });
    const ids = state.batch?.slots.map((s) => s?.id) ?? [];
    assert.ok(!ids.includes("a"), `seed ${seed}: donor a drawn again`);
  }
});

test("planRedraw: null for an empty place or an index out of range", () => {
  assert.equal(planRedraw([p("a"), null], 1, new Set(), "absent"), null);
  assert.equal(planRedraw([p("a")], 3, new Set(), "donated"), null);
  assert.equal(planRedraw([p("a")], -1, new Set(), "absent"), null);
});
