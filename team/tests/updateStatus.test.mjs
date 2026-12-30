import test from "node:test";
import assert from "node:assert/strict";
import { readActivation, activationForLaunch, updateStatus } from "../src/updateStatus.ts";

test("only launching a different OTA records a new time", () => {
  assert.equal(activationForLaunch(null, "bundle", true, 10), null);
  const first = activationForLaunch(null, "a", false, 20);
  assert.deepEqual(first, { id: "a", at: 20 });
  assert.equal(activationForLaunch(first, "a", false, 30), first);
  assert.equal(activationForLaunch(first, "bundle", true, 40), first);
  assert.deepEqual(activationForLaunch(first, "b", false, 50), { id: "b", at: 50 });
});

test("update actions follow the active native and OTA states", () => {
  const state = { enabled: true, checked: true };
  const action = patch => updateStatus({ ...state, ...patch })[2];
  assert.equal(action({}), "check");
  assert.equal(action({ checking: true }), "wait");
  assert.equal(action({ downloading: true }), "wait");
  assert.equal(action({ available: true }), "download");
  assert.equal(action({ failed: true }), "check");
  assert.equal(action({ pending: true, failed: true }), "restart");
  assert.equal(action({ pending: true, build: 230 }), "install");
  for (const patch of [{ failed: true }, { checked: false }, { enabled: false }])
    assert.notEqual(updateStatus({ ...state, ...patch })[0], updateStatus(state)[0]);
});

test("keeps release notes tied to the activated bundle", () => {
  const release = { number: "27", notes: "Исправлен чат" };
  const active = activationForLaunch(null, "first", false, 20, release);
  assert.deepEqual(readActivation(active), { id: "first", at: 20, ...release });
  assert.deepEqual(activationForLaunch(active, "bundle", true, 30, release), active);
  assert.deepEqual(activationForLaunch(active, "second", false, 40, { number: "28", notes: "Новое" }),
    { id: "second", at: 40, number: "28", notes: "Новое" });
  assert.deepEqual(readActivation({ id: "OLD", at: 5 }), { id: "OLD", at: 5 });
  assert.deepEqual(readActivation({ id: "broken", at: -1 }), null);
});
