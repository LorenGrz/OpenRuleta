import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { NextResponse } from "next/server";

import { siteConfig } from "@openruleta/config";

import { logoPaths } from "@/lib/logos";

/**
 * GET /api/logos — the images in the wheel's `public/logos/`, for the prize
 * catalog's logo picker. Read-only: takes no input and lists one fixed
 * folder; `logoPaths` keeps plain image file names only.
 *
 * 200 → { logos: string[] }   `/logos/<name>` URLs, sorted; [] without the folder.
 * 500 → { error }
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOGOS_DIR = join(process.cwd(), "public", "logos");

function isMissingFolder(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "ENOENT"
  );
}

export async function GET() {
  try {
    const entries = await readdir(LOGOS_DIR, { withFileTypes: true });
    const files = entries.filter((e) => e.isFile()).map((e) => e.name);
    return NextResponse.json({ logos: logoPaths(files) });
  } catch (err) {
    if (isMissingFolder(err)) return NextResponse.json({ logos: [] });
    console.error("list logos failed", err);
    return NextResponse.json(
      { error: siteConfig.ruleta.prizeCatalog.messages.routeLogosFailed },
      { status: 500 },
    );
  }
}
