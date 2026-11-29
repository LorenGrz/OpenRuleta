/**
 * Prize catalog (CRUD + remaining) and the atomic batch assignment against
 * the file-backed mock store. The mock mirrors `assign_prize_batch` and the
 * `prizes` guard trigger in supabase/schema.sql; the SQL itself is checked
 * against a real Supabase project (integration, outside this suite).
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";

// Must be set before mock-store.ts is first loaded: it reads the path once.
const dir = mkdtempSync(join(tmpdir(), "openruleta-prize-catalog-test-"));
const FILE = join(dir, "db.json");
process.env.OPENRULETA_MOCK_DB = "1";
process.env.OPENRULETA_MOCK_DB_FILE = FILE;

const {
  AlreadyWonError,
  assignPrizeBatch,
  InvalidParticipantIdsError,
  createPrize,
  deletePrize,
  listPrizes,
  PrizeHasWinnersError,
  PrizeNotFoundError,
  PrizeOutOfStockError,
  PrizeQuantityTooLowError,
  updatePrize,
} = await import("./prize-catalog.ts");
const {
  getParticipant,
  listParticipants,
  ParticipantNotFoundError,
  resetWinners,
  unmarkWinner,
} = await import("./participants.ts");

// A missing file re-seeds on next read: 14 participants, one pre-marked
// winner (free-text prize, no prize_id) and an empty catalog.
beforeEach(() => rmSync(FILE, { force: true }));
after(() => rmSync(dir, { recursive: true, force: true }));

async function nonWinners(n: number) {
  const pool = (await listParticipants()).filter((p) => !p.wonAt);
  assert.ok(pool.length >= n, `seed has ${n} non-winners`);
  return pool.slice(0, n);
}

async function seededWinner() {
  const winner = (await listParticipants()).find((p) => p.wonAt);
  assert.ok(winner, "seed has a winner");
  return winner;
}

async function snapshot() {
  return {
    participants: await listParticipants(),
    prizes: await listPrizes(),
  };
}

// ── CRUD + remaining ──────────────────────────────────────────────────────

test("listPrizes: a fresh store starts with an empty catalog", async () => {
  assert.deepEqual(await listPrizes(), []);
  for (const p of await listParticipants()) assert.equal(p.prizeId, null);
});

test("createPrize: returns the prize with remaining = quantity and optional fields as null", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 6 });
  assert.equal(typeof prize.id, "string");
  assert.ok(prize.id.length > 0);
  assert.equal(prize.name, "Mug");
  assert.equal(prize.sponsor, null);
  assert.equal(prize.logoUrl, null);
  assert.equal(prize.quantity, 6);
  assert.equal(prize.remaining, 6);
  assert.deepEqual(await listPrizes(), [prize]);
});

test("createPrize: keeps sponsor and logoUrl, and appends in sortOrder", async () => {
  const a = await createPrize({
    name: "Tech book",
    sponsor: "Example Labs",
    quantity: 3,
    logoUrl: "/logos/placeholder-b.svg",
  });
  const b = await createPrize({ name: "Sticker kit", quantity: 10 });
  assert.equal(a.sponsor, "Example Labs");
  assert.equal(a.logoUrl, "/logos/placeholder-b.svg");
  assert.ok(b.sortOrder > a.sortOrder);
  assert.deepEqual(
    (await listPrizes()).map((p) => p.name),
    ["Tech book", "Sticker kit"],
  );
});

test("createPrize: a quantity below 1 is rejected like the DB check", async () => {
  await assert.rejects(createPrize({ name: "Mug", quantity: 0 }));
  await assert.rejects(createPrize({ name: "Mug", quantity: 1.5 }));
  assert.deepEqual(await listPrizes(), []);
});

test("updatePrize: changes the given fields and keeps the rest", async () => {
  const prize = await createPrize({
    name: "Mug",
    sponsor: "Example Labs",
    quantity: 6,
  });
  const updated = await updatePrize(prize.id, { name: "Big mug", quantity: 8 });
  assert.equal(updated.name, "Big mug");
  assert.equal(updated.sponsor, "Example Labs");
  assert.equal(updated.quantity, 8);
  assert.equal(updated.remaining, 8);
  assert.equal(updated.sortOrder, prize.sortOrder);

  const cleared = await updatePrize(prize.id, { sponsor: null });
  assert.equal(cleared.sponsor, null);
  assert.deepEqual(await listPrizes(), [cleared]);
});

test("updatePrize: an unknown id throws PrizeNotFoundError", async () => {
  await assert.rejects(
    updatePrize("does-not-exist", { name: "X" }),
    PrizeNotFoundError,
  );
});

test("remaining: counts the participants assigned to the prize", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 5 });
  const other = await createPrize({ name: "Book", quantity: 2 });
  const people = await nonWinners(2);
  await assignPrizeBatch(
    prize.id,
    people.map((p) => p.id),
  );
  const byId = new Map((await listPrizes()).map((p) => [p.id, p]));
  assert.equal(byId.get(prize.id)?.remaining, 3);
  assert.equal(byId.get(other.id)?.remaining, 2);
});

test("updatePrize: cannot lower quantity below what was already given out", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 4 });
  const people = await nonWinners(2);
  await assignPrizeBatch(
    prize.id,
    people.map((p) => p.id),
  );
  await assert.rejects(
    updatePrize(prize.id, { quantity: 1 }),
    PrizeQuantityTooLowError,
  );
  assert.equal((await listPrizes())[0].quantity, 4);

  const exact = await updatePrize(prize.id, { quantity: 2 });
  assert.equal(exact.quantity, 2);
  assert.equal(exact.remaining, 0);
});

test("deletePrize: removes a prize without winners", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 1 });
  await deletePrize(prize.id);
  assert.deepEqual(await listPrizes(), []);
});

test("deletePrize: an unknown id throws PrizeNotFoundError", async () => {
  await assert.rejects(deletePrize("does-not-exist"), PrizeNotFoundError);
});

test("deletePrize: fails with PrizeHasWinnersError while the prize has winners", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 3 });
  const [person] = await nonWinners(1);
  await assignPrizeBatch(prize.id, [person.id]);

  await assert.rejects(deletePrize(prize.id), PrizeHasWinnersError);
  assert.equal((await listPrizes()).length, 1);
  assert.equal((await getParticipant(person.id))?.prizeId, prize.id);

  // Undoing the winner frees the prize, which can then be deleted.
  await unmarkWinner(person.id);
  await deletePrize(prize.id);
  assert.deepEqual(await listPrizes(), []);
});

// ── assignPrizeBatch ──────────────────────────────────────────────────────

test("assignPrizeBatch: marks every participant as winner of the prize, in input order", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 6 });
  const people = await nonWinners(3);
  const ids = people.map((p) => p.id).reverse();
  const before = Date.now();

  const winners = await assignPrizeBatch(prize.id, ids);

  assert.deepEqual(
    winners.map((w) => w.id),
    ids,
  );
  for (const w of winners) {
    assert.ok(w.wonAt);
    assert.ok(Date.parse(w.wonAt) >= before - 1);
    assert.equal(w.prizeId, prize.id);
    assert.equal(w.prize, "Mug");
    const stored = await getParticipant(w.id);
    assert.equal(stored?.wonAt, w.wonAt);
    assert.equal(stored?.prizeId, prize.id);
    assert.equal(stored?.prize, "Mug");
  }
  assert.equal((await listPrizes())[0].remaining, 3);
});

test("assignPrizeBatch: the prize text is a snapshot that survives a rename", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 2 });
  const [person] = await nonWinners(1);
  await assignPrizeBatch(prize.id, [person.id]);
  await updatePrize(prize.id, { name: "Big mug" });
  const stored = await getParticipant(person.id);
  assert.equal(stored?.prize, "Mug");
  assert.equal(stored?.prizeId, prize.id);
});

test("assignPrizeBatch: more participants than remaining throws PrizeOutOfStockError and changes nothing", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 2 });
  const people = await nonWinners(3);
  const before = await snapshot();

  await assert.rejects(
    assignPrizeBatch(
      prize.id,
      people.map((p) => p.id),
    ),
    PrizeOutOfStockError,
  );
  assert.deepEqual(await snapshot(), before);
});

test("assignPrizeBatch: stock is shared across batches", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 3 });
  const [a, b, c, d] = await nonWinners(4);
  await assignPrizeBatch(prize.id, [a.id, b.id]);

  const before = await snapshot();
  await assert.rejects(
    assignPrizeBatch(prize.id, [c.id, d.id]),
    PrizeOutOfStockError,
  );
  assert.deepEqual(await snapshot(), before);

  await assignPrizeBatch(prize.id, [c.id]);
  assert.equal((await listPrizes())[0].remaining, 0);
  await assert.rejects(
    assignPrizeBatch(prize.id, [d.id]),
    PrizeOutOfStockError,
  );
});

test("assignPrizeBatch: a confirmed batch sent twice does not assign twice", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 5 });
  const ids = (await nonWinners(2)).map((p) => p.id);
  await assignPrizeBatch(prize.id, ids);
  await assert.rejects(assignPrizeBatch(prize.id, ids), AlreadyWonError);
  assert.equal((await listPrizes())[0].remaining, 3);
});

test("assignPrizeBatch: someone who already won throws AlreadyWonError and nothing is partial", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 5 });
  const winner = await seededWinner();
  const people = await nonWinners(2);
  const before = await snapshot();

  await assert.rejects(
    assignPrizeBatch(prize.id, [people[0].id, winner.id, people[1].id]),
    AlreadyWonError,
  );
  assert.deepEqual(await snapshot(), before);
});

test("assignPrizeBatch: an unknown participant throws ParticipantNotFoundError and nothing is partial", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 5 });
  const [person] = await nonWinners(1);
  const before = await snapshot();

  await assert.rejects(
    assignPrizeBatch(prize.id, [person.id, "does-not-exist"]),
    ParticipantNotFoundError,
  );
  assert.deepEqual(await snapshot(), before);
});

test("assignPrizeBatch: an unknown prize throws PrizeNotFoundError", async () => {
  const [person] = await nonWinners(1);
  const before = await snapshot();
  await assert.rejects(
    assignPrizeBatch("does-not-exist", [person.id]),
    PrizeNotFoundError,
  );
  assert.deepEqual(await snapshot(), before);
});

test("assignPrizeBatch: an empty or repeated id list is rejected", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 5 });
  const [person] = await nonWinners(1);
  await assert.rejects(
    assignPrizeBatch(prize.id, []),
    InvalidParticipantIdsError,
  );
  await assert.rejects(
    assignPrizeBatch(prize.id, [person.id, person.id]),
    InvalidParticipantIdsError,
  );
  assert.equal((await getParticipant(person.id))?.wonAt, null);
});

// ── Undo / reset free the stock ───────────────────────────────────────────

test("unmarkWinner: clears prizeId and gives the unit back", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 2 });
  const [person] = await nonWinners(1);
  await assignPrizeBatch(prize.id, [person.id]);
  await unmarkWinner(person.id);

  const stored = await getParticipant(person.id);
  assert.equal(stored?.wonAt, null);
  assert.equal(stored?.prize, null);
  assert.equal(stored?.prizeId, null);
  assert.equal((await listPrizes())[0].remaining, 2);
});

test("resetWinners: clears every prizeId and restores the full stock", async () => {
  const prize = await createPrize({ name: "Mug", quantity: 3 });
  const people = await nonWinners(3);
  await assignPrizeBatch(
    prize.id,
    people.map((p) => p.id),
  );
  await resetWinners();
  for (const p of await listParticipants()) {
    assert.equal(p.wonAt, null);
    assert.equal(p.prizeId, null);
  }
  assert.equal((await listPrizes())[0].remaining, 3);
});

// ── Old mock files ────────────────────────────────────────────────────────

test("a mock file written before the catalog has no prizes and null prizeIds", async () => {
  writeFileSync(
    FILE,
    JSON.stringify({
      participants: [
        {
          id: "legacy-1",
          name: "Ada",
          email: "ada@example.com",
          doc_last3: null,
          document: "30123456",
          created_at: "2026-10-30T00:00:00.000Z",
          won_at: null,
          prize: null,
          notified_at: null,
        },
      ],
    }),
  );
  assert.deepEqual(await listPrizes(), []);
  assert.equal((await getParticipant("legacy-1"))?.prizeId, null);

  const prize = await createPrize({ name: "Mug", quantity: 1 });
  const [winner] = await assignPrizeBatch(prize.id, ["legacy-1"]);
  assert.equal(winner.prizeId, prize.id);
});
