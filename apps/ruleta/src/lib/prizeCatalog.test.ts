import assert from "node:assert/strict";
import { test } from "node:test";

import {
  PRIZE_LOGO_URL_MAX_LENGTH,
  PRIZE_NAME_MAX_LENGTH,
  PRIZE_SPONSOR_MAX_LENGTH,
} from "@openruleta/core";

import {
  MAX_BATCH_SIZE,
  MAX_CATALOG_QUANTITY,
  delivered,
  parseBatchBody,
  parseNewPrize,
  parsePrizeId,
  parsePrizePatch,
  toCatalogDraft,
  validateCatalogDraft,
} from "./prizeCatalog.ts";

const ID = "1b4e28ba-2fa1-41d2-883f-0016d3cca427";
const ID2 = "6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b";

// ── parseNewPrize (POST /api/prizes) ──────────────────────────────────────

test("parseNewPrize: accepts a minimal prize and trims; optionals become null", () => {
  assert.deepEqual(parseNewPrize({ name: "  Mug ", quantity: 6 }), {
    ok: true,
    value: { name: "Mug", sponsor: null, quantity: 6, logoUrl: null },
  });
});

test("parseNewPrize: keeps sponsor and logoUrl; blank ones become null", () => {
  assert.deepEqual(
    parseNewPrize({
      name: "Book",
      sponsor: " Example Labs ",
      quantity: 3,
      logoUrl: "/logos/placeholder-b.svg",
    }),
    {
      ok: true,
      value: {
        name: "Book",
        sponsor: "Example Labs",
        quantity: 3,
        logoUrl: "/logos/placeholder-b.svg",
      },
    },
  );
  const blank = parseNewPrize({
    name: "Book",
    sponsor: "  ",
    quantity: 1,
    logoUrl: "",
  });
  assert.ok(blank.ok);
  assert.equal(blank.value.sponsor, null);
  assert.equal(blank.value.logoUrl, null);
});

test("parseNewPrize: rejects a missing, blank, too long or non-string name", () => {
  for (const name of [
    undefined,
    "",
    "   ",
    42,
    "x".repeat(PRIZE_NAME_MAX_LENGTH + 1),
  ]) {
    assert.equal(parseNewPrize({ name, quantity: 1 }).ok, false, String(name));
  }
  assert.ok(
    parseNewPrize({ name: "x".repeat(PRIZE_NAME_MAX_LENGTH), quantity: 1 }).ok,
  );
});

test("parseNewPrize: rejects control characters in text fields", () => {
  assert.equal(parseNewPrize({ name: "Mu\u0000g", quantity: 1 }).ok, false);
  assert.equal(
    parseNewPrize({ name: "Mug", sponsor: "A\u0007", quantity: 1 }).ok,
    false,
  );
});

test("parseNewPrize: quantity must be an integer from 1 to the maximum", () => {
  for (const quantity of [
    undefined,
    0,
    -1,
    1.5,
    "3",
    Number.NaN,
    MAX_CATALOG_QUANTITY + 1,
  ]) {
    assert.equal(
      parseNewPrize({ name: "Mug", quantity }).ok,
      false,
      String(quantity),
    );
  }
  assert.ok(parseNewPrize({ name: "Mug", quantity: 1 }).ok);
  assert.ok(parseNewPrize({ name: "Mug", quantity: MAX_CATALOG_QUANTITY }).ok);
});

test("parseNewPrize: sponsor is bounded and must be a string or null", () => {
  assert.equal(
    parseNewPrize({
      name: "Mug",
      quantity: 1,
      sponsor: "x".repeat(PRIZE_SPONSOR_MAX_LENGTH + 1),
    }).ok,
    false,
  );
  assert.equal(
    parseNewPrize({ name: "Mug", quantity: 1, sponsor: 7 }).ok,
    false,
  );
  assert.ok(parseNewPrize({ name: "Mug", quantity: 1, sponsor: null }).ok);
});

test("parseNewPrize: logoUrl must be a same-site path under /", () => {
  const bad = [
    "logo.svg",
    "https://example.com/logo.svg",
    "//example.com/logo.svg",
    "/\\example.com",
    "/logos/my logo.svg",
    "javascript:alert(1)",
    `/${"x".repeat(PRIZE_LOGO_URL_MAX_LENGTH)}`,
    12,
  ];
  for (const logoUrl of bad) {
    assert.equal(
      parseNewPrize({ name: "Mug", quantity: 1, logoUrl }).ok,
      false,
      String(logoUrl),
    );
  }
  for (const logoUrl of [
    "/logo.svg",
    "/logos/placeholder-a.svg",
    "/logos/a%20b.png",
  ]) {
    assert.ok(parseNewPrize({ name: "Mug", quantity: 1, logoUrl }).ok, logoUrl);
  }
});

test("parseNewPrize: rejects non-object bodies", () => {
  for (const body of [null, undefined, "x", 3, []]) {
    assert.equal(parseNewPrize(body).ok, false);
  }
});

// ── parsePrizePatch (PATCH /api/prizes) ───────────────────────────────────

test("parsePrizePatch: keeps only the given fields", () => {
  assert.deepEqual(parsePrizePatch({ id: ID, quantity: 4 }), {
    ok: true,
    id: ID,
    patch: { quantity: 4 },
  });
  assert.deepEqual(parsePrizePatch({ id: ID, name: " Mug ", sponsor: null }), {
    ok: true,
    id: ID,
    patch: { name: "Mug", sponsor: null },
  });
});

test("parsePrizePatch: an invalid id is reported apart from invalid fields", () => {
  assert.deepEqual(parsePrizePatch({ id: "nope", name: "Mug" }), {
    ok: false,
    reason: "invalidId",
  });
  assert.deepEqual(parsePrizePatch({ name: "Mug" }), {
    ok: false,
    reason: "invalidId",
  });
  assert.deepEqual(parsePrizePatch({ id: ID, quantity: 0 }), {
    ok: false,
    reason: "invalidBody",
  });
  assert.deepEqual(parsePrizePatch({ id: ID }), {
    ok: false,
    reason: "invalidBody",
  });
});

// ── parsePrizeId (DELETE /api/prizes) ─────────────────────────────────────

test("parsePrizeId: returns a UUID id or null", () => {
  assert.equal(parsePrizeId({ id: ID }), ID);
  assert.equal(parsePrizeId({ id: "nope" }), null);
  assert.equal(parsePrizeId({}), null);
  assert.equal(parsePrizeId(null), null);
});

test("parsePrizeId: lowercases and trims the id", () => {
  assert.equal(parsePrizeId({ id: ` ${ID.toUpperCase()} ` }), ID);
});

// ── parseBatchBody (POST /api/winners/batch) ──────────────────────────────

test("parseBatchBody: accepts a prize id and distinct participant ids", () => {
  assert.deepEqual(parseBatchBody({ prizeId: ID, participantIds: [ID2] }), {
    ok: true,
    prizeId: ID,
    participantIds: [ID2],
  });
});

test("parseBatchBody: lowercases every id, so the SQL and the mock store see the same ones", () => {
  assert.deepEqual(
    parseBatchBody({
      prizeId: ID.toUpperCase(),
      participantIds: [ID2.toUpperCase()],
    }),
    { ok: true, prizeId: ID, participantIds: [ID2] },
  );
});

test("parsePrizePatch: lowercases the id", () => {
  const parsed = parsePrizePatch({ id: ID.toUpperCase(), quantity: 2 });
  assert.ok(parsed.ok);
  assert.equal(parsed.id, ID);
});

test("parseBatchBody: rejects missing, empty, repeated or malformed ids", () => {
  const cases: unknown[] = [
    { participantIds: [ID2] },
    { prizeId: "nope", participantIds: [ID2] },
    { prizeId: ID },
    { prizeId: ID, participantIds: [] },
    { prizeId: ID, participantIds: "x" },
    { prizeId: ID, participantIds: [ID2, ID2] },
    { prizeId: ID, participantIds: [ID2, ID2.toUpperCase()] },
    { prizeId: ID, participantIds: [ID2, 3] },
    { prizeId: ID, participantIds: ["nope"] },
    null,
  ];
  for (const body of cases) {
    assert.equal(parseBatchBody(body).ok, false, JSON.stringify(body));
  }
});

test("parseBatchBody: caps the batch size", () => {
  const ids = Array.from(
    { length: MAX_BATCH_SIZE + 1 },
    (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  );
  assert.equal(parseBatchBody({ prizeId: ID, participantIds: ids }).ok, false);
  assert.ok(
    parseBatchBody({
      prizeId: ID,
      participantIds: ids.slice(0, MAX_BATCH_SIZE),
    }).ok,
  );
});

// ── validateCatalogDraft (modal) ──────────────────────────────────────────

test("validateCatalogDraft: a valid draft yields the trimmed prize", () => {
  assert.deepEqual(
    validateCatalogDraft({
      name: " Mug ",
      sponsor: "",
      quantity: " 6 ",
      logoUrl: "/logos/placeholder-a.svg",
    }),
    {
      errors: {},
      value: {
        name: "Mug",
        sponsor: null,
        quantity: 6,
        logoUrl: "/logos/placeholder-a.svg",
      },
    },
  );
});

test("validateCatalogDraft: reports one error per field", () => {
  const v = validateCatalogDraft({
    name: "",
    sponsor: "x".repeat(PRIZE_SPONSOR_MAX_LENGTH + 1),
    quantity: "1.5",
    logoUrl: "logo.svg",
  });
  assert.deepEqual(v.errors, {
    name: "nameRequired",
    sponsor: "sponsorTooLong",
    quantity: "quantityInvalid",
    logoUrl: "logoInvalid",
  });
  assert.equal(v.value, null);
});

test("validateCatalogDraft: quantity must be a whole number of at least 1", () => {
  for (const quantity of [
    "",
    "0",
    "-1",
    "abc",
    "2.0",
    String(MAX_CATALOG_QUANTITY + 1),
  ]) {
    assert.equal(
      validateCatalogDraft({ name: "Mug", sponsor: "", quantity, logoUrl: "" })
        .errors.quantity,
      "quantityInvalid",
      quantity,
    );
  }
});

test("validateCatalogDraft: quantity cannot go below the units already given out", () => {
  const draft = { name: "Mug", sponsor: "", quantity: "2", logoUrl: "" };
  assert.equal(
    validateCatalogDraft(draft, 3).errors.quantity,
    "quantityBelowDelivered",
  );
  assert.equal(validateCatalogDraft(draft, 2).value?.quantity, 2);
});

test("toCatalogDraft: round-trips a prize; empty draft for a new one", () => {
  const prize = {
    name: "Mug",
    sponsor: null,
    quantity: 6,
    logoUrl: "/logo.svg",
  };
  assert.deepEqual(validateCatalogDraft(toCatalogDraft(prize)).value, prize);
  assert.deepEqual(toCatalogDraft(), {
    name: "",
    sponsor: "",
    quantity: "1",
    logoUrl: "",
  });
});

test("delivered: quantity minus remaining", () => {
  assert.equal(delivered({ quantity: 6, remaining: 4 }), 2);
  assert.equal(delivered({ quantity: 3, remaining: 3 }), 0);
});
