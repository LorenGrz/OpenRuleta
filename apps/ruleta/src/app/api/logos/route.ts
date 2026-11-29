import { join } from "node:path";

import { NextResponse } from "next/server";

import { siteConfig } from "@openruleta/config";

import { readLogoPaths } from "@/lib/logosDir";
import type { PrizeCatalogErrorCode } from "@/lib/prizeCatalog";

/**
 * GET /api/logos — the images in the wheel's `public/logos/`, for the prize
 * catalog's logo picker. Read-only: takes no input and lists one fixed
 * folder; `logoPaths` keeps plain image file names only.
 *
 * 200 → { logos: string[] }   `/logos/<name>` URLs, sorted; [] without the folder.
 * 500 → { error, code: "failed" }
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOGOS_DIR = join(process.cwd(), "public", "logos");

export async function GET() {
  try {
    return NextResponse.json({ logos: await readLogoPaths(LOGOS_DIR) });
  } catch (err) {
    console.error("list logos failed", err);
    const code: PrizeCatalogErrorCode = "failed";
    return NextResponse.json(
      { error: siteConfig.ruleta.prizeCatalog.messages.routeLogosFailed, code },
      { status: 500 },
    );
  }
}
