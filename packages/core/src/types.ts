/** Shared participant types + DB row mapping for both apps. */

export type ParticipantInput = {
  name: string;
  email: string;
  /** Full document, normalized. Empty string when the field is disabled in config. */
  document: string;
};

/** Per-field errors; `consent` is the public form's consent checkbox. */
export type FieldErrors = Partial<
  Record<keyof ParticipantInput | "consent", string>
>;

/** What the public form gets back after a successful submit. */
export type Participant = {
  id: string;
  name: string;
  email: string;
  /** Full document from the DB; only the last 3 characters from `addParticipant`. */
  document: string;
  createdAt: string;
};

/** The wheel app also needs winner state. */
export type WinnerParticipant = Participant & {
  /** ISO timestamp if this person already won a draw, else null. */
  wonAt: string | null;
  /** Prize assigned when the winner was confirmed, else null. */
  prize: string | null;
  /** ISO timestamp of the last (simulated) winner email, else null. */
  notifiedAt: string | null;
  /** Catalog prize assigned by a batch confirm, else null (`prize` keeps the name). */
  prizeId: string | null;
};

/** Raw `public.participants` row shape as returned by PostgREST. */
export type ParticipantRow = {
  id: string;
  name: string;
  email: string;
  /** Legacy column: no longer written, kept for rows created before `document`. */
  doc_last3: string | null;
  /** Absent in mock-store files written before this column existed. */
  document?: string | null;
  created_at: string;
  won_at: string | null;
  prize: string | null;
  notified_at: string | null;
  /** Absent in mock-store files written before the prize catalog. */
  prize_id?: string | null;
};

export const PARTICIPANT_COLUMNS =
  "id, name, email, document, doc_last3, created_at, won_at, prize, notified_at, prize_id";

export function toWinnerParticipant(row: ParticipantRow): WinnerParticipant {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    document: row.document ?? row.doc_last3 ?? "",
    createdAt: row.created_at,
    wonAt: row.won_at,
    prize: row.prize,
    // `?? null`: mock-store files written before this column existed lack it.
    notifiedAt: row.notified_at ?? null,
    prizeId: row.prize_id ?? null,
  };
}

// ── Prize catalog ──────────────────────────────────────────────────────────

/** One catalog prize, as the wheel app sees it. */
export type Prize = {
  id: string;
  name: string;
  sponsor: string | null;
  /** Units to give out, at least 1. */
  quantity: number;
  /** Path under the wheel app's `public/`, e.g. "/logos/acme.svg". */
  logoUrl: string | null;
  sortOrder: number;
  /** `quantity` minus the participants assigned to this prize. */
  remaining: number;
};

/** Fields of a new prize. Validated by the caller (route); empty optionals become null. */
export type PrizeInput = {
  name: string;
  sponsor?: string | null;
  quantity: number;
  logoUrl?: string | null;
};

/** Fields to change on an existing prize; omitted keys stay as they are. */
export type PrizePatch = Partial<PrizeInput>;

/** Raw `public.prizes` row shape as returned by PostgREST. */
export type PrizeRow = {
  id: string;
  name: string;
  sponsor: string | null;
  quantity: number;
  logo_url: string | null;
  sort_order: number;
  created_at: string;
};

export const PRIZE_COLUMNS =
  "id, name, sponsor, quantity, logo_url, sort_order, created_at";

/** `delivered` = participants whose `prize_id` is this prize. */
export function toPrize(row: PrizeRow, delivered: number): Prize {
  return {
    id: row.id,
    name: row.name,
    sponsor: row.sponsor,
    quantity: row.quantity,
    logoUrl: row.logo_url,
    sortOrder: row.sort_order,
    remaining: row.quantity - delivered,
  };
}

export type SubmitResult =
  | { ok: true; participant: Participant }
  | { ok: false; message: string; fields?: FieldErrors };
