import { assert, expect, it } from "vitest";
import { readActivation, activationForLaunch } from "./updateActivation";

it("records first activation, preserves it on relaunch and ignores embedded bundles", () => {
  expect(activationForLaunch(null, "bundle", true, 10)).toBeNull();
  const first = activationForLaunch(null, "a", false, 20);
  expect(first).toEqual({ id: "a", at: 20 });
  expect(activationForLaunch(first, "a", false, 30)).toBe(first);
  expect(activationForLaunch(first, "bundle", true, 40)).toBe(first);
  expect(activationForLaunch(first, null, false, 45)).toBe(first);
  expect(activationForLaunch(first, "b", false, 50)).toEqual({ id: "b", at: 50 });
});

it("keeps release notes tied to the activated bundle", () => {
  const release = { number: "27", notes: "Исправлен чат" };
  const active = activationForLaunch(null, "first", false, 20, release);
  assert.deepEqual(readActivation(active), { id: "first", at: 20, ...release });
  assert.deepEqual(activationForLaunch(active, "bundle", true, 30, release), active);
  assert.deepEqual(activationForLaunch(active, "second", false, 40, { number: "28", notes: "Новое" }),
    { id: "second", at: 40, number: "28", notes: "Новое" });
  assert.deepEqual(readActivation({ id: "OLD", at: 5 }), { id: "OLD", at: 5 });
  assert.deepEqual(readActivation({ id: "broken", at: -1 }), null);
});
