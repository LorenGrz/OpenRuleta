import assert from "node:assert/strict";
import { test } from "node:test";

import type { Prize, WinnerParticipant } from "@openruleta/core";

import { groupWinnersByPrize, winnersCsvRows } from "./winnersByPrize.ts";

function prize(over: Partial<Prize> & Pick<Prize, "id">): Prize {
  return {
    name: `Prize ${over.id}`,
    sponsor: null,
    quantity: 3,
    logoUrl: null,
    sortOrder: 0,
    remaining: 3,
    ...over,
  };
}

function winner(
  over: Partial<WinnerParticipant> & Pick<WinnerParticipant, "id">,
): WinnerParticipant {
  return {
    name: `Name ${over.id}`,
    email: `${over.id}@example.com`,
    document: "30123456",
    createdAt: "2026-11-29T10:00:00.000Z",
    wonAt: "2026-11-29T12:00:00.000Z",
    prize: null,
    notifiedAt: null,
    prizeId: null,
    ...over,
  };
}

// ── groupWinnersByPrize ────────────────────────────────────────────────────

test("groupWinnersByPrize: prizes with winners first, ordered by sortOrder", () => {
  const prizes = [
    prize({ id: "b", sortOrder: 2 }),
    prize({ id: "a", sortOrder: 1 }),
    prize({ id: "c", sortOrder: 3 }),
    prize({ id: "d", sortOrder: 0 }),
  ];
  const winners = [
    winner({ id: "1", prizeId: "c" }),
    winner({ id: "2", prizeId: "a" }),
    winner({ id: "3", prizeId: "b" }),
  ];
  const { groups, notDrawn } = groupWinnersByPrize(winners, prizes);
  assert.deepEqual(
    groups.map((g) => g.prize.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    notDrawn.map((p) => p.id),
    ["d"],
  );
});

test("groupWinnersByPrize: keeps the given order for prizes with the same sortOrder", () => {
  const prizes = [prize({ id: "x" }), prize({ id: "y" }), prize({ id: "z" })];
  const winners = [
    winner({ id: "1", prizeId: "z" }),
    winner({ id: "2", prizeId: "x" }),
  ];
  const { groups, notDrawn } = groupWinnersByPrize(winners, prizes);
  assert.deepEqual(
    groups.map((g) => g.prize.id),
    ["x", "z"],
  );
  assert.deepEqual(
    notDrawn.map((p) => p.id),
    ["y"],
  );
});

test("groupWinnersByPrize: prizes nobody won yet go to notDrawn, in sortOrder", () => {
  const prizes = [
    prize({ id: "late", sortOrder: 5 }),
    prize({ id: "won", sortOrder: 9 }),
    prize({ id: "early", sortOrder: 1 }),
  ];
  const winners = [winner({ id: "1", prizeId: "won" })];
  const { groups, notDrawn } = groupWinnersByPrize(winners, prizes);
  assert.deepEqual(
    groups.map((g) => g.prize.id),
    ["won"],
  );
  assert.deepEqual(
    notDrawn.map((p) => p.id),
    ["early", "late"],
  );
});

test("groupWinnersByPrize: puts each winner under its prize, keeping the winners' order", () => {
  const prizes = [prize({ id: "mug" }), prize({ id: "book", sortOrder: 1 })];
  const winners = [
    winner({ id: "1", prizeId: "book" }),
    winner({ id: "2", prizeId: "mug" }),
    winner({ id: "3", prizeId: "book" }),
  ];
  const { groups, uncataloged } = groupWinnersByPrize(winners, prizes);
  assert.deepEqual(
    groups.map((g) => [g.prize.id, g.winners.map((w) => w.id)]),
    [
      ["mug", ["2"]],
      ["book", ["1", "3"]],
    ],
  );
  assert.deepEqual(uncataloged, []);
});

test("groupWinnersByPrize: the counter is the catalog's delivered / quantity", () => {
  // Same numbers the catalog modal shows (quantity - remaining), even when
  // the winners list is momentarily out of step with the catalog.
  const prizes = [prize({ id: "mug", quantity: 6, remaining: 2 })];
  const winners = [winner({ id: "1", prizeId: "mug" })];
  const [group] = groupWinnersByPrize(winners, prizes).groups;
  assert.equal(group.delivered, 4);
  assert.equal(group.quantity, 6);
});

test("groupWinnersByPrize: with no winners every prize is notDrawn and there are no groups", () => {
  const prizes = [prize({ id: "mug", quantity: 6, remaining: 6 })];
  const result = groupWinnersByPrize([], prizes);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(
    result.notDrawn.map((p) => p.id),
    ["mug"],
  );
  assert.equal(result.hasCatalogWinners, false);
});

test("groupWinnersByPrize: free-text and unknown-prize winners go to the uncataloged group", () => {
  const prizes = [prize({ id: "mug" })];
  const winners = [
    winner({ id: "1", prizeId: null, prize: "Hand-typed" }),
    winner({ id: "2", prizeId: "mug" }),
    winner({ id: "3", prizeId: "deleted-or-not-loaded" }),
    winner({ id: "4", prizeId: null, prize: null }),
  ];
  const { groups, uncataloged } = groupWinnersByPrize(winners, prizes);
  assert.deepEqual(
    uncataloged.map((w) => w.id),
    ["1", "3", "4"],
  );
  assert.equal(groups.length, 1);
  assert.deepEqual(
    groups[0].winners.map((w) => w.id),
    ["2"],
  );
});

test("groupWinnersByPrize: hasCatalogWinners is false with an empty catalog", () => {
  const winners = [winner({ id: "1", prize: "Hand-typed" })];
  const result = groupWinnersByPrize(winners, []);
  assert.equal(result.hasCatalogWinners, false);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.notDrawn, []);
  assert.deepEqual(
    result.uncataloged.map((w) => w.id),
    ["1"],
  );
});

test("groupWinnersByPrize: hasCatalogWinners is false when no winner has a listed prize", () => {
  const prizes = [prize({ id: "mug" })];
  const winners = [
    winner({ id: "1" }),
    winner({ id: "2", prizeId: "not-in-the-list" }),
  ];
  assert.equal(groupWinnersByPrize(winners, prizes).hasCatalogWinners, false);
});

test("groupWinnersByPrize: hasCatalogWinners is true once one winner has a listed prize", () => {
  const prizes = [prize({ id: "mug" })];
  const winners = [winner({ id: "1" }), winner({ id: "2", prizeId: "mug" })];
  assert.equal(groupWinnersByPrize(winners, prizes).hasCatalogWinners, true);
});

test("groupWinnersByPrize: does not mutate its inputs", () => {
  const prizes = [prize({ id: "b", sortOrder: 2 }), prize({ id: "a" })];
  const winners = [winner({ id: "1", prizeId: "a" })];
  groupWinnersByPrize(winners, prizes);
  assert.deepEqual(
    prizes.map((p) => p.id),
    ["b", "a"],
  );
  assert.equal(winners.length, 1);
});

// ── winnersCsvRows ─────────────────────────────────────────────────────────

test("winnersCsvRows: name, email, document, prize, sponsor, won_at in that order", () => {
  const prizes = [prize({ id: "mug", name: "Mug", sponsor: "Placeholder Co" })];
  const rows = winnersCsvRows(
    [
      winner({
        id: "1",
        name: "Alex Example",
        email: "alex@example.com",
        document: "30123456",
        prize: "Mug",
        prizeId: "mug",
        wonAt: "2026-11-29T12:00:00.000Z",
      }),
    ],
    prizes,
  );
  assert.deepEqual(rows, [
    [
      "Alex Example",
      "alex@example.com",
      "30123456",
      "Mug",
      "Placeholder Co",
      "2026-11-29T12:00:00.000Z",
    ],
  ]);
});

test("winnersCsvRows: prize is the name snapshot, not the current catalog name", () => {
  // A renamed prize must not rewrite past winners (ADR 0004).
  const prizes = [prize({ id: "mug", name: "Big mug", sponsor: "Acme" })];
  const [row] = winnersCsvRows(
    [winner({ id: "1", prize: "Mug", prizeId: "mug" })],
    prizes,
  );
  assert.equal(row[3], "Mug");
  assert.equal(row[4], "Acme");
});

test("winnersCsvRows: sponsor is empty for free-text, unknown or sponsorless prizes", () => {
  const prizes = [prize({ id: "kit", sponsor: null })];
  const rows = winnersCsvRows(
    [
      winner({ id: "1", prize: "Hand-typed", prizeId: null }),
      winner({ id: "2", prize: "Gone", prizeId: "not-in-the-list" }),
      winner({ id: "3", prize: "Kit", prizeId: "kit" }),
    ],
    prizes,
  );
  assert.deepEqual(
    rows.map((r) => r[4]),
    ["", "", ""],
  );
});

test("winnersCsvRows: missing prize text and won_at become empty cells", () => {
  const [row] = winnersCsvRows(
    [winner({ id: "1", prize: null, wonAt: null })],
    [],
  );
  assert.equal(row[3], "");
  assert.equal(row[5], "");
});

test("winnersCsvRows: keeps the winners' order", () => {
  const rows = winnersCsvRows(
    [winner({ id: "b", name: "Bea" }), winner({ id: "a", name: "Ada" })],
    [],
  );
  assert.deepEqual(
    rows.map((r) => r[0]),
    ["Bea", "Ada"],
  );
});
