import { NextResponse } from "next/server";

import { siteConfig } from "@openruleta/config";
import {
  createPrize,
  deletePrize,
  listPrizes,
  PrizeHasWinnersError,
  PrizeNotFoundError,
  PrizeQuantityTooLowError,
  updatePrize,
} from "@openruleta/core";

import {
  parseNewPrize,
  parsePrizeId,
  parsePrizePatch,
  type PrizeCatalogErrorCode,
} from "@/lib/prizeCatalog";

/**
 * Prize catalog of the wheel app (service_role, local only).
 *
 *   GET    /api/prizes                                    -> { prizes: Prize[] }
 *   POST   /api/prizes { name, sponsor?, quantity, logoUrl? } -> { prize: Prize }
 *   PATCH  /api/prizes { id, ...fields }                  -> { prize: Prize }
 *   DELETE /api/prizes { id }                             -> { ok: true }
 *
 * Every body is revalidated here (apps/ruleta/src/lib/prizeCatalog.ts).
 * Errors: `{ error, code }`, `error` from siteConfig.ruleta.prizeCatalog.messages:
 *   400 invalid_body | invalid_id
 *   404 not_found                  the id matches no prize
 *   409 has_winners                DELETE of a prize with winners
 *   409 quantity_below_delivered   PATCH quantity below the units given out
 *   415 unsupported_type           POST / PATCH without a JSON content type
 *   500 failed
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const m = siteConfig.ruleta.prizeCatalog.messages;

function fail(status: number, error: string, code: PrizeCatalogErrorCode) {
  return NextResponse.json({ error, code }, { status });
}

// Only JSON: a cross-site <form> can send text/plain bodies without a CORS
// preflight, so writes refuse anything else before reading the body.
function isJson(request: Request): boolean {
  return (
    request.headers.get("content-type")?.startsWith("application/json") ?? false
  );
}

async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const prizes = await listPrizes();
    return NextResponse.json(
      { prizes },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("listPrizes failed", err);
    return fail(500, m.routeListFailed, "failed");
  }
}

export async function POST(request: Request) {
  if (!isJson(request)) {
    return fail(
      415,
      siteConfig.ruleta.messages.importUnsupportedType,
      "unsupported_type",
    );
  }
  const parsed = parseNewPrize(await readBody(request));
  if (!parsed.ok) return fail(400, m.routeInvalidBody, "invalid_body");

  try {
    const prize = await createPrize(parsed.value);
    return NextResponse.json({ prize });
  } catch (err) {
    console.error("createPrize failed", err);
    return fail(500, m.routeSaveFailed, "failed");
  }
}

export async function PATCH(request: Request) {
  if (!isJson(request)) {
    return fail(
      415,
      siteConfig.ruleta.messages.importUnsupportedType,
      "unsupported_type",
    );
  }
  const parsed = parsePrizePatch(await readBody(request));
  if (!parsed.ok) {
    return parsed.reason === "invalidId"
      ? fail(400, m.routeInvalidId, "invalid_id")
      : fail(400, m.routeInvalidBody, "invalid_body");
  }

  try {
    const prize = await updatePrize(parsed.id, parsed.patch);
    return NextResponse.json({ prize });
  } catch (err) {
    if (err instanceof PrizeNotFoundError) {
      return fail(404, m.routeNotFound, "not_found");
    }
    if (err instanceof PrizeQuantityTooLowError) {
      return fail(
        409,
        m.routeQuantityBelowDelivered,
        "quantity_below_delivered",
      );
    }
    console.error("updatePrize failed", err);
    return fail(500, m.routeSaveFailed, "failed");
  }
}

export async function DELETE(request: Request) {
  const id = parsePrizeId(await readBody(request));
  if (!id) return fail(400, m.routeInvalidId, "invalid_id");

  try {
    await deletePrize(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof PrizeNotFoundError) {
      return fail(404, m.routeNotFound, "not_found");
    }
    if (err instanceof PrizeHasWinnersError) {
      return fail(409, m.routeHasWinners, "has_winners");
    }
    console.error("deletePrize failed", err);
    return fail(500, m.routeDeleteFailed, "failed");
  }
}
