import test from "node:test";
import assert from "node:assert/strict";
import { samePayload } from "../src/samePayload.ts";

const order = { id: 1, items: [{ id: 2, quantity: 3, photos: ["a"] }, { id: 3 }], note: null };
test("identical polls, including reordered object properties", () => {
  assert.ok(samePayload(order, { note: null, items: structuredClone(order.items), id: 1 }));
});
test("changes to order lines, photos, order and optional fields must reach the screen", () => {
  for (const change of [
    o => o.items[0].quantity++,
    o => o.items[0].photos[0] = "b",
    o => o.items.reverse(),
    o => o.items.pop(),
    o => delete o.note,
    o => o.note = "",
    o => o.status = "exported",
  ]) {
    const next = structuredClone(order);
    change(next);
    assert.equal(samePayload(order, next), false);
  }
  assert.equal(samePayload([], {}), false);
  assert.equal(samePayload({ a: undefined }, { b: undefined }), false);
});
