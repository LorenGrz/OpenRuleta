/** Reads the logo folder for GET /api/logos (server only: uses node:fs). */
import { readdir } from "node:fs/promises";

import { logoPaths } from "./logos.ts";

function isMissingFolder(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "ENOENT"
  );
}

/**
 * The `/logos/<name>` URLs of the image files directly in `dir` (see
 * `logoPaths`); subfolders are ignored. A missing folder is an empty list;
 * any other read error is thrown.
 */
export async function readLogoPaths(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return logoPaths(entries.filter((e) => e.isFile()).map((e) => e.name));
  } catch (err) {
    if (isMissingFolder(err)) return [];
    throw err;
  }
}
