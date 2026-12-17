import test from "node:test";
import assert from "node:assert/strict";
import { csrfProtection } from "../src/auth.js";

function invoke(method, token, expectedToken) {
  let statusCode = 200;
  let body;
  let nextCalled = false;
  const req = {
    method,
    session: expectedToken ? { csrfToken: expectedToken } : {},
    get: name => name.toLowerCase() === "x-csrf-token" ? token : undefined
  };
  const res = {
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; }
  };
  csrfProtection(req, res, () => { nextCalled = true; });
  return { statusCode, body, nextCalled };
}

test("CSRF middleware allows safe methods without a token", () => {
  assert.equal(invoke("GET").nextCalled, true);
});

test("CSRF middleware rejects missing and mismatched tokens", () => {
  assert.equal(invoke("POST", undefined, "expected").statusCode, 403);
  assert.equal(invoke("POST", "wrong", "expected").statusCode, 403);
  assert.equal(invoke("POST", "short", "longer").statusCode, 403);
});

test("CSRF middleware accepts the matching session token", () => {
  assert.equal(invoke("PATCH", "same-token", "same-token").nextCalled, true);
});
