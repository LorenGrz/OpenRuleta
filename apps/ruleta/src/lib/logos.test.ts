import assert from "node:assert/strict";
import { test } from "node:test";

import { logoFileName, logoPaths } from "./logos.ts";

test("logoPaths: keeps image files only, as /logos/ URLs", () => {
  assert.deepEqual(
    logoPaths(["acme.svg", "notes.txt", "photo.PNG", "README", "x.jpeg"]),
    ["/logos/acme.svg", "/logos/photo.PNG", "/logos/x.jpeg"],
  );
});

test("logoPaths: accepts every supported image extension", () => {
  const names = [
    "a.svg",
    "b.png",
    "c.jpg",
    "d.jpeg",
    "e.webp",
    "f.gif",
    "g.avif",
  ];
  assert.equal(logoPaths(names).length, names.length);
});

test("logoPaths: drops hidden files and names that could escape the folder", () => {
  assert.deepEqual(
    logoPaths([
      ".hidden.svg",
      "../secret.svg",
      "..",
      "sub/dir.svg",
      "back\\slash.svg",
      "with space.svg",
      "%2e%2e.svg",
      ".svg",
      "ok.svg",
    ]),
    ["/logos/ok.svg"],
  );
});

test("logoPaths: sorts by name, case-insensitive with numbers in order", () => {
  assert.deepEqual(
    logoPaths(["sponsor-10.svg", "Beta.png", "sponsor-2.svg", "alpha.svg"]),
    [
      "/logos/alpha.svg",
      "/logos/Beta.png",
      "/logos/sponsor-2.svg",
      "/logos/sponsor-10.svg",
    ],
  );
});

test("logoPaths: removes duplicates and handles an empty folder", () => {
  assert.deepEqual(logoPaths(["a.svg", "a.svg"]), ["/logos/a.svg"]);
  assert.deepEqual(logoPaths([]), []);
});

test("logoFileName: the last path segment", () => {
  assert.equal(logoFileName("/logos/acme.svg"), "acme.svg");
  assert.equal(logoFileName("acme.svg"), "acme.svg");
});
