/** Which files of the wheel's `public/logos/` the logo picker offers. Pure
 *  (no fs, no config imports; tested with node:test): the route reads the
 *  folder and passes the file names in. */

/** Public URL folder of the logos (`apps/ruleta/public/logos/`). */
export const LOGOS_URL_PREFIX = "/logos/";

const IMAGE_EXTENSIONS = new Set([
  "svg",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "avif",
]);

// A plain file name: letters, digits, dot, dash, underscore; no separators,
// no spaces (a saved logoUrl cannot hold them), not hidden.
const SAFE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

function isImageName(name: string): boolean {
  if (!SAFE_NAME.test(name)) return false;
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return false;
  return IMAGE_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

/**
 * The logo URLs (`/logos/<name>`) for the given file names: images only,
 * unsafe or hidden names dropped, duplicates removed, sorted by name
 * (case-insensitive, numbers in numeric order).
 */
export function logoPaths(fileNames: readonly string[]): string[] {
  const names = [...new Set(fileNames.filter(isImageName))];
  names.sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }),
  );
  return names.map((name) => `${LOGOS_URL_PREFIX}${name}`);
}

/** The file name a logo URL shows in the picker (`/logos/acme.svg` → `acme.svg`). */
export function logoFileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}
