import test from "node:test";
import assert from "node:assert/strict";

process.env.QUACKR_MOCK_MODE = "true";
const { validateInventoryQuery, getInventory, getBalance } = await import("../src/quackr.js");

test("accepts a supported standard inventory query", () => {
  assert.deepEqual(validateInventoryQuery({ locale: "US", duration: "sixMonths" }), {
    locale: "US", duration: "sixMonths", carrier: "", instant: "false"
  });
});

test("enforces the documented US4 locale and duration constraints", () => {
  assert.throws(() => validateInventoryQuery({ locale: "UK", duration: "oneMonth", carrier: "US4" }));
  assert.throws(() => validateInventoryQuery({ locale: "US", duration: "sixMonths", carrier: "US4" }));
  assert.doesNotThrow(() => validateInventoryQuery({ locale: "US", duration: "threeMonths", carrier: "US4", instant: "true" }));
});

test("rejects unsupported locale and duration values", () => {
  assert.throws(() => validateInventoryQuery({ locale: "ZZ", duration: "oneMonth" }));
  assert.throws(() => validateInventoryQuery({ locale: "US", duration: "forever" }));
});

test("mock mode never claims live inventory or supplier balance", async () => {
  const inventory = await getInventory({ locale: "US", duration: "oneMonth", carrier: "US4", instant: "true" });
  const balance = await getBalance();
  assert.equal(inventory.mock, true);
  assert.equal(inventory.inventory, 0);
  assert.equal(balance.mock, true);
  assert.equal(balance.balance, null);
});
