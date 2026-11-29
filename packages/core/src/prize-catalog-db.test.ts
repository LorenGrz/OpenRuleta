/**
 * The Supabase branch of the prize catalog (prize-catalog.ts) against a fake
 * `PrizeDb`, like `BatchDb` in batch.test.ts: row mapping, not-found
 * handling, error codes and the order of a batch's winners. The real SQL is
 * checked against a Supabase project (integration, outside this suite).
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { ParticipantNotFoundError } from "./participants.ts";
import {
  assignPrizeBatchWith,
  createPrizeWith,
  deletePrizeWith,
  fromCounted,
  listPrizesWith,
  updatePrizeWith,
  type CountedPrizeRow,
  type PrizeDb,
  type PrizeRowValues,
} from "./prize-catalog.ts";
import {
  AlreadyWonError,
  InvalidParticipantIdsError,
  PrizeHasWinnersError,
  PrizeNotFoundError,
  PrizeOutOfStockError,
  PrizeQuantityTooLowError,
} from "./prize-errors.ts";
import type { ParticipantRow, PrizeRow } from "./types.ts";

const PRIZE_ID = "11111111-1111-4111-8111-111111111111";

function prizeRow(overrides: Partial<PrizeRow> = {}): PrizeRow {
  return {
    id: PRIZE_ID,
    name: "Mug",
    sponsor: "Placeholder Co",
    quantity: 6,
    logo_url: "/logos/mug.svg",
    sort_order: 0,
    created_at: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

function counted(
  winners: number | null,
  overrides: Partial<PrizeRow> = {},
): CountedPrizeRow {
  return {
    ...prizeRow(overrides),
    participants: winners === null ? null : [{ count: winners }],
  };
}

function participantRow(id: string): ParticipantRow {
  return {
    id,
    name: `Person ${id}`,
    email: `${id}@example.com`,
    doc_last3: null,
    document: "12345678",
    created_at: "2026-11-01T00:00:00.000Z",
    won_at: "2026-11-02T00:00:00.000Z",
    prize: "Mug",
    notified_at: null,
    prize_id: PRIZE_ID,
  };
}

const dbError = (code: string) => Object.assign(new Error(code), { code });

/** A PrizeDb whose every method fails unless the test overrides it. */
function fakeDb(overrides: Partial<PrizeDb>): PrizeDb {
  const unexpected = (name: string) => () => {
    throw new Error(`unexpected call: ${name}`);
  };
  return {
    listCounted: unexpected("listCounted"),
    getCounted: unexpected("getCounted"),
    lastSortOrder: unexpected("lastSortOrder"),
    insert: unexpected("insert"),
    update: unexpected("update"),
    remove: unexpected("remove"),
    assign: unexpected("assign"),
    ...overrides,
  };
}

// ── fromCounted / list ─────────────────────────────────────────────────────

test("fromCounted: remaining = quantity - the embedded winner count", () => {
  assert.deepEqual(fromCounted(counted(2)), {
    id: PRIZE_ID,
    name: "Mug",
    sponsor: "Placeholder Co",
    quantity: 6,
    logoUrl: "/logos/mug.svg",
    sortOrder: 0,
    remaining: 4,
  });
});

test("fromCounted: a missing or empty count means no winners", () => {
  assert.equal(fromCounted(counted(null)).remaining, 6);
  assert.equal(fromCounted({ ...prizeRow(), participants: [] }).remaining, 6);
});

test("listPrizesWith: maps every counted row in the order the DB returns", async () => {
  const db = fakeDb({
    listCounted: async () => [
      counted(6, { id: "a", sort_order: 0 }),
      counted(0, { id: "b", sort_order: 1 }),
    ],
  });
  const prizes = await listPrizesWith(db);
  assert.deepEqual(
    prizes.map((p) => [p.id, p.remaining]),
    [
      ["a", 0],
      ["b", 6],
    ],
  );
});

// ── create ─────────────────────────────────────────────────────────────────

test("createPrizeWith: appends after the last sort_order and blanks become null", async () => {
  const inserts: Omit<PrizeRow, "id" | "created_at">[] = [];
  const db = fakeDb({
    lastSortOrder: async () => 4,
    insert: async (row) => {
      inserts.push(row);
      return { ...row, id: PRIZE_ID, created_at: "2026-11-03T00:00:00.000Z" };
    },
  });
  const prize = await createPrizeWith(db, {
    name: "  Mug  ",
    sponsor: "  ",
    quantity: 3,
    logoUrl: "",
  });
  assert.deepEqual(inserts, [
    { name: "Mug", sponsor: null, quantity: 3, logo_url: null, sort_order: 5 },
  ]);
  assert.equal(prize.remaining, 3);
});

test("createPrizeWith: the first prize of an empty catalog gets sort_order 0", async () => {
  const inserts: Omit<PrizeRow, "id" | "created_at">[] = [];
  const db = fakeDb({
    lastSortOrder: async () => null,
    insert: async (row) => {
      inserts.push(row);
      return { ...row, id: PRIZE_ID, created_at: "x" };
    },
  });
  await createPrizeWith(db, { name: "Mug", quantity: 1 });
  assert.equal(inserts[0].sort_order, 0);
});

// ── update ─────────────────────────────────────────────────────────────────

test("updatePrizeWith: an update that matches no row is PrizeNotFoundError", async () => {
  const db = fakeDb({ update: async () => [] });
  await assert.rejects(
    updatePrizeWith(db, PRIZE_ID, { quantity: 3 }),
    PrizeNotFoundError,
  );
});

test("updatePrizeWith: sends only the given fields and returns the re-read prize", async () => {
  const updates: [string, PrizeRowValues][] = [];
  const db = fakeDb({
    update: async (id, values) => {
      updates.push([id, values]);
      return [id];
    },
    getCounted: async () => counted(1, { quantity: 9, sponsor: null }),
  });
  const prize = await updatePrizeWith(db, PRIZE_ID, {
    quantity: 9,
    sponsor: " ",
  });
  assert.deepEqual(updates, [[PRIZE_ID, { quantity: 9, sponsor: null }]]);
  assert.equal(prize.quantity, 9);
  assert.equal(prize.remaining, 8);
});

test("updatePrizeWith: a prize gone before the re-read is PrizeNotFoundError", async () => {
  const db = fakeDb({
    update: async (id) => [id],
    getCounted: async () => null,
  });
  await assert.rejects(
    updatePrizeWith(db, PRIZE_ID, { name: "Cup" }),
    PrizeNotFoundError,
  );
});

test("updatePrizeWith: maps the guard trigger's ORP06 to PrizeQuantityTooLowError", async () => {
  const db = fakeDb({
    update: async () => {
      throw dbError("ORP06");
    },
  });
  await assert.rejects(
    updatePrizeWith(db, PRIZE_ID, { quantity: 1 }),
    PrizeQuantityTooLowError,
  );
});

// ── delete ─────────────────────────────────────────────────────────────────

test("deletePrizeWith: no row deleted is PrizeNotFoundError", async () => {
  const db = fakeDb({ remove: async () => [] });
  await assert.rejects(deletePrizeWith(db, PRIZE_ID), PrizeNotFoundError);
});

test("deletePrizeWith: maps ORP05 to PrizeHasWinnersError", async () => {
  const db = fakeDb({
    remove: async () => {
      throw dbError("ORP05");
    },
  });
  await assert.rejects(deletePrizeWith(db, PRIZE_ID), PrizeHasWinnersError);
});

// ── assign ─────────────────────────────────────────────────────────────────

test("assignPrizeBatchWith: returns the winners in the request's order", async () => {
  const db = fakeDb({
    // The RPC returns rows in whatever order the UPDATE produced them.
    assign: async () => [
      participantRow("c"),
      participantRow("a"),
      participantRow("b"),
    ],
  });
  const winners = await assignPrizeBatchWith(db, PRIZE_ID, ["a", "b", "c"]);
  assert.deepEqual(
    winners.map((w) => w.id),
    ["a", "b", "c"],
  );
  assert.equal(winners[0].prizeId, PRIZE_ID);
  assert.equal(winners[0].prize, "Mug");
});

test("assignPrizeBatchWith: maps each SQLSTATE of assign_prize_batch", async () => {
  const cases: [string, new () => Error][] = [
    ["ORP01", PrizeNotFoundError],
    ["ORP02", PrizeOutOfStockError],
    ["ORP03", AlreadyWonError],
    ["ORP04", ParticipantNotFoundError],
    ["22023", InvalidParticipantIdsError],
  ];
  for (const [code, ErrorClass] of cases) {
    const db = fakeDb({
      assign: async () => {
        throw dbError(code);
      },
    });
    await assert.rejects(assignPrizeBatchWith(db, PRIZE_ID, ["a"]), ErrorClass);
  }
});

test("assignPrizeBatchWith: an unknown DB error propagates as is", async () => {
  const boom = dbError("XX000");
  const db = fakeDb({
    assign: async () => {
      throw boom;
    },
  });
  await assert.rejects(assignPrizeBatchWith(db, PRIZE_ID, ["a"]), boom);
});
