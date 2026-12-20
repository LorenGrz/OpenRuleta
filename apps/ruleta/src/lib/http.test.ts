import assert from "node:assert/strict";
import { test } from "node:test";

import { isJson } from "./http.ts";

const withType = (type?: string) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: type ? { "content-type": type } : {},
    body: "{}",
  });

test("isJson: accepts application/json, with or without a charset", () => {
  assert.equal(isJson(withType("application/json")), true);
  assert.equal(isJson(withType("application/json; charset=utf-8")), true);
});

test("isJson: refuses the content types a cross-site form can send", () => {
  assert.equal(isJson(withType("text/plain")), false);
  assert.equal(isJson(withType("application/x-www-form-urlencoded")), false);
  assert.equal(isJson(withType("multipart/form-data; boundary=x")), false);
});
