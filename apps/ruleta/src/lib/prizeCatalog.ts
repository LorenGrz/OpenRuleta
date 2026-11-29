/** Pure prize-catalog rules shared by the catalog modal (client) and the
 *  /api/prizes and /api/winners/batch routes (server). Not the stand prize
 *  wheel (`prizes.ts`). No React, no config imports (tested with node:test). */

import {
  PRIZE_LOGO_URL_MAX_LENGTH,
  PRIZE_NAME_MAX_LENGTH,
  PRIZE_SPONSOR_MAX_LENGTH,
  type Prize,
  type PrizeInput,
  type PrizePatch,
} from "@openruleta/core";

import { isUuid } from "./uuid.ts";

// Length limits (PRIZE_*_MAX_LENGTH) come from core and match the `prizes`
// check constraints in supabase/schema.sql.
export const MAX_CATALOG_QUANTITY = 10_000;
/** No batch can be larger than a prize's quantity. */
export const MAX_BATCH_SIZE = MAX_CATALOG_QUANTITY;

/**
 * Machine-readable `code` of an error body from /api/prizes and
 * /api/winners/batch (next to the user-facing `error` text from config).
 */
export type PrizeCatalogErrorCode =
  | "unsupported_type"
  | "invalid_body"
  | "invalid_id"
  | "not_found"
  | "participant_not_found"
  | "has_winners"
  | "quantity_below_delivered"
  | "out_of_stock"
  | "already_won"
  | "failed";

export type CatalogFieldError =
  | "nameRequired"
  | "nameTooLong"
  | "sponsorTooLong"
  | "quantityInvalid"
  | "quantityBelowDelivered"
  | "logoInvalid";

/** A core `PrizeInput` with every field present (optionals as null). */
export type CatalogPrizeInput = Required<PrizeInput>;

type Field<T> =
  { ok: true; value: T } | { ok: false; error: CatalogFieldError };

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
// A same-site path: one leading "/" (not "//", not "/\"), printable ASCII
// without spaces or backslashes. Spaces must be percent-encoded.
const LOGO_PATH = /^\/(?![/\\])[\x21-\x5b\x5d-\x7e]*$/;

function checkName(value: unknown): Field<string> {
  if (typeof value !== "string") return { ok: false, error: "nameRequired" };
  const name = value.trim();
  if (name === "") return { ok: false, error: "nameRequired" };
  if (name.length > PRIZE_NAME_MAX_LENGTH || CONTROL_CHARS.test(name)) {
    return { ok: false, error: "nameTooLong" };
  }
  return { ok: true, value: name };
}

function checkSponsor(value: unknown): Field<string | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "sponsorTooLong" };
  const sponsor = value.trim();
  if (
    sponsor.length > PRIZE_SPONSOR_MAX_LENGTH ||
    CONTROL_CHARS.test(sponsor)
  ) {
    return { ok: false, error: "sponsorTooLong" };
  }
  return { ok: true, value: sponsor === "" ? null : sponsor };
}

function checkQuantity(value: unknown): Field<number> {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > MAX_CATALOG_QUANTITY
  ) {
    return { ok: false, error: "quantityInvalid" };
  }
  return { ok: true, value };
}

function checkLogoUrl(value: unknown): Field<string | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "logoInvalid" };
  const logoUrl = value.trim();
  if (logoUrl === "") return { ok: true, value: null };
  if (logoUrl.length > PRIZE_LOGO_URL_MAX_LENGTH || !LOGO_PATH.test(logoUrl)) {
    return { ok: false, error: "logoInvalid" };
  }
  return { ok: true, value: logoUrl };
}

function asRecord(body: unknown): Record<string, unknown> | null {
  return typeof body === "object" && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

/**
 * A UUID, trimmed and lowercased: Postgres prints uuids in lowercase and the
 * mock store compares ids as strings, so both backends match the same id.
 */
function readUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim().toLowerCase();
  return isUuid(id) ? id : null;
}

// ── Server: request bodies ─────────────────────────────────────────────────

/** POST /api/prizes body `{ name, sponsor?, quantity, logoUrl? }`. */
export function parseNewPrize(
  body: unknown,
): { ok: true; value: CatalogPrizeInput } | { ok: false } {
  const fields = asRecord(body);
  if (!fields) return { ok: false };
  const name = checkName(fields.name);
  const sponsor = checkSponsor(fields.sponsor);
  const quantity = checkQuantity(fields.quantity);
  const logoUrl = checkLogoUrl(fields.logoUrl);
  if (!name.ok || !sponsor.ok || !quantity.ok || !logoUrl.ok) {
    return { ok: false };
  }
  return {
    ok: true,
    value: {
      name: name.value,
      sponsor: sponsor.value,
      quantity: quantity.value,
      logoUrl: logoUrl.value,
    },
  };
}

/**
 * PATCH /api/prizes body `{ id, name?, sponsor?, quantity?, logoUrl? }`.
 * Keys that are absent stay as they are; at least one must be present.
 */
export function parsePrizePatch(
  body: unknown,
):
  | { ok: true; id: string; patch: PrizePatch }
  | { ok: false; reason: "invalidId" | "invalidBody" } {
  const fields = asRecord(body);
  const id = readUuid(fields?.id);
  if (!fields || !id) return { ok: false, reason: "invalidId" };

  const patch: PrizePatch = {};
  if ("name" in fields) {
    const name = checkName(fields.name);
    if (!name.ok) return { ok: false, reason: "invalidBody" };
    patch.name = name.value;
  }
  if ("sponsor" in fields) {
    const sponsor = checkSponsor(fields.sponsor);
    if (!sponsor.ok) return { ok: false, reason: "invalidBody" };
    patch.sponsor = sponsor.value;
  }
  if ("quantity" in fields) {
    const quantity = checkQuantity(fields.quantity);
    if (!quantity.ok) return { ok: false, reason: "invalidBody" };
    patch.quantity = quantity.value;
  }
  if ("logoUrl" in fields) {
    const logoUrl = checkLogoUrl(fields.logoUrl);
    if (!logoUrl.ok) return { ok: false, reason: "invalidBody" };
    patch.logoUrl = logoUrl.value;
  }
  if (Object.keys(patch).length === 0) {
    return { ok: false, reason: "invalidBody" };
  }
  return { ok: true, id, patch };
}

/** DELETE /api/prizes body `{ id }`: the UUID, or null. */
export function parsePrizeId(body: unknown): string | null {
  return readUuid(asRecord(body)?.id);
}

/**
 * POST /api/winners/batch body `{ prizeId, participantIds }`: a prize UUID
 * and 1 to {@link MAX_BATCH_SIZE} distinct participant UUIDs.
 */
export function parseBatchBody(
  body: unknown,
):
  | { ok: true; prizeId: string; participantIds: string[] }
  | { ok: false; reason: "invalidId" | "invalidBody" } {
  const fields = asRecord(body);
  if (!fields) return { ok: false, reason: "invalidBody" };
  const prizeId = readUuid(fields.prizeId);
  if (!prizeId) return { ok: false, reason: "invalidId" };

  const raw = fields.participantIds;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_BATCH_SIZE) {
    return { ok: false, reason: "invalidBody" };
  }
  const participantIds: string[] = [];
  const seen = new Set<string>();
  for (const value of raw as unknown[]) {
    const id = readUuid(value);
    if (!id) return { ok: false, reason: "invalidId" };
    if (seen.has(id)) return { ok: false, reason: "invalidBody" };
    seen.add(id);
    participantIds.push(id);
  }
  return { ok: true, prizeId, participantIds };
}

// ── Client: the catalog modal's form ───────────────────────────────────────

/** Form state: every field stays a string while the operator types. */
export type CatalogDraft = {
  name: string;
  sponsor: string;
  quantity: string;
  logoUrl: string;
};

export type CatalogDraftValidation = {
  /** One error per field; empty when the draft is valid. */
  errors: Partial<Record<keyof CatalogDraft, CatalogFieldError>>;
  /** The prize to save; null while any error remains. */
  value: CatalogPrizeInput | null;
};

type DraftSource = Pick<Prize, "name" | "sponsor" | "quantity" | "logoUrl">;

/** Draft of an existing prize, or an empty one (quantity 1) for a new prize. */
export function toCatalogDraft(prize?: DraftSource): CatalogDraft {
  return {
    name: prize?.name ?? "",
    sponsor: prize?.sponsor ?? "",
    quantity: String(prize?.quantity ?? 1),
    logoUrl: prize?.logoUrl ?? "",
  };
}

/**
 * Same rules as the server, plus: quantity may not go below `deliveredUnits`
 * (the units already given out of the prize being edited; 0 for a new one).
 */
export function validateCatalogDraft(
  draft: CatalogDraft,
  deliveredUnits = 0,
): CatalogDraftValidation {
  const errors: CatalogDraftValidation["errors"] = {};

  const name = checkName(draft.name);
  if (!name.ok) errors.name = name.error;
  const sponsor = checkSponsor(draft.sponsor);
  if (!sponsor.ok) errors.sponsor = sponsor.error;
  const quantityText = draft.quantity.trim();
  const quantity = checkQuantity(
    /^\d+$/.test(quantityText) ? Number(quantityText) : Number.NaN,
  );
  if (!quantity.ok) errors.quantity = quantity.error;
  else if (quantity.value < deliveredUnits) {
    errors.quantity = "quantityBelowDelivered";
  }
  const logoUrl = checkLogoUrl(draft.logoUrl);
  if (!logoUrl.ok) errors.logoUrl = logoUrl.error;

  if (!name.ok || !sponsor.ok || !quantity.ok || !logoUrl.ok) {
    return { errors, value: null };
  }
  if (errors.quantity) return { errors, value: null };
  return {
    errors,
    value: {
      name: name.value,
      sponsor: sponsor.value,
      quantity: quantity.value,
      logoUrl: logoUrl.value,
    },
  };
}

/** Units of a prize already given out. */
export function delivered(
  prize: Pick<Prize, "quantity" | "remaining">,
): number {
  return prize.quantity - prize.remaining;
}
