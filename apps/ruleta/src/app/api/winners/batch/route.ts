import { NextResponse } from "next/server";

import { siteConfig } from "@openruleta/config";
import {
  AlreadyWonError,
  assignPrizeBatch,
  InvalidParticipantIdsError,
  ParticipantNotFoundError,
  PrizeNotFoundError,
  PrizeOutOfStockError,
} from "@openruleta/core";

import { parseBatchBody, type PrizeCatalogErrorCode } from "@/lib/prizeCatalog";

/**
 * POST /api/winners/batch — confirm a whole draw of one catalog prize.
 *
 * Request (JSON): { prizeId: string, participantIds: string[] }
 *   UUIDs; 1 to MAX_BATCH_SIZE participant ids, no repeats.
 *
 * 200 → { winners: Participant[] }   in participantIds order, with wonAt,
 *                                    prizeId and the prize name set.
 *
 * All or nothing (`assign_prize_batch` locks the prize row): a double click or
 * a second tab never assigns more units than the prize has. Errors are
 * `{ error, code }`, `error` from siteConfig.ruleta.prizeCatalog.messages:
 *   400 invalid_body | invalid_id
 *   404 not_found               no prize with that id
 *   404 participant_not_found   an id matches no participant
 *   409 out_of_stock            more participants than units left
 *   409 already_won             someone in the batch already won
 *   415 unsupported_type        not a JSON content type
 *   500 failed
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const m = siteConfig.ruleta.prizeCatalog.messages;

function fail(status: number, error: string, code: PrizeCatalogErrorCode) {
  return NextResponse.json({ error, code }, { status });
}

export async function POST(request: Request) {
  // Only JSON: a cross-site <form> can send text/plain bodies without a CORS
  // preflight, so refuse anything else before reading it.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return fail(
      415,
      siteConfig.ruleta.messages.importUnsupportedType,
      "unsupported_type",
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const parsed = parseBatchBody(body);
  if (!parsed.ok) {
    return parsed.reason === "invalidId"
      ? fail(400, m.routeInvalidId, "invalid_id")
      : fail(400, m.routeInvalidBody, "invalid_body");
  }

  try {
    const winners = await assignPrizeBatch(
      parsed.prizeId,
      parsed.participantIds,
    );
    return NextResponse.json({ winners });
  } catch (err) {
    if (err instanceof PrizeNotFoundError) {
      return fail(404, m.routeNotFound, "not_found");
    }
    if (err instanceof ParticipantNotFoundError) {
      return fail(404, m.routeParticipantNotFound, "participant_not_found");
    }
    // parseBatchBody already rejects these; kept so the SQL's 22023 never
    // surfaces as a 500.
    if (err instanceof InvalidParticipantIdsError) {
      return fail(400, m.routeInvalidBody, "invalid_body");
    }
    if (err instanceof PrizeOutOfStockError) {
      return fail(409, m.routeOutOfStock, "out_of_stock");
    }
    if (err instanceof AlreadyWonError) {
      return fail(409, m.routeAlreadyWon, "already_won");
    }
    console.error("assignPrizeBatch failed", err);
    return fail(500, m.routeAssignFailed, "failed");
  }
}
