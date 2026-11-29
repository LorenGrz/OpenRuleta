import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { readLogoPaths } from "./logosDir.ts";

const root = mkdtempSync(join(tmpdir(), "openruleta-logos-test-"));
after(() => rmSync(root, { recursive: true, force: true }));

test("readLogoPaths: a missing folder is an empty list", async () => {
  assert.deepEqual(await readLogoPaths(join(root, "does-not-exist")), []);
});

test("readLogoPaths: lists the image files, sorted, and skips subfolders", async () => {
  const dir = join(root, "logos");
  mkdirSync(join(dir, "nested.svg"), { recursive: true });
  for (const name of ["b.png", "a.svg", "notes.txt", ".hidden.svg"]) {
    writeFileSync(join(dir, name), "");
  }
  assert.deepEqual(await readLogoPaths(dir), ["/logos/a.svg", "/logos/b.png"]);
});

test("readLogoPaths: other read errors are thrown", async () => {
  const file = join(root, "a-file");
  writeFileSync(file, "");
  await assert.rejects(readLogoPaths(file));
});
