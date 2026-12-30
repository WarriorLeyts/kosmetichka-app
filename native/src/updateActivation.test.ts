import { expect, it } from "vitest";
import { activationForLaunch } from "./updateActivation";

it("records first activation, preserves it on relaunch and ignores embedded bundles", () => {
  expect(activationForLaunch(null, "bundle", true, 10)).toBeNull();
  const first = activationForLaunch(null, "a", false, 20);
  expect(first).toEqual({ id: "a", at: 20 });
  expect(activationForLaunch(first, "a", false, 30)).toBe(first);
  expect(activationForLaunch(first, "bundle", true, 40)).toBe(first);
  expect(activationForLaunch(first, null, false, 45)).toBe(first);
  expect(activationForLaunch(first, "b", false, 50)).toEqual({ id: "b", at: 50 });
});
