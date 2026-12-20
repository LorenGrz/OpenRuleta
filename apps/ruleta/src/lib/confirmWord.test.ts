import assert from "node:assert/strict";
import { test } from "node:test";

import { matchesConfirmWord } from "./confirmWord.ts";

test("matchesConfirmWord: the exact word matches", () => {
  assert.equal(matchesConfirmWord("DELETE", "DELETE"), true);
});

test("matchesConfirmWord: ignores letter case and surrounding spaces", () => {
  assert.equal(matchesConfirmWord("  delete ", "DELETE"), true);
  assert.equal(matchesConfirmWord("Borrar", "BORRAR"), true);
});

test("matchesConfirmWord: anything else does not match", () => {
  for (const input of ["", "DELET", "DELETE ALL", "D E L E T E"]) {
    assert.equal(matchesConfirmWord(input, "DELETE"), false, input);
  }
});

test("matchesConfirmWord: an empty word never matches", () => {
  assert.equal(matchesConfirmWord("", ""), false);
  assert.equal(matchesConfirmWord(" ", "  "), false);
});
