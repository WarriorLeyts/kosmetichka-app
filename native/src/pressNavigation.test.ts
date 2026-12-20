import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { navigateAfterPress, withPress } from "./pressNavigation";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); });

it("counts the 120 ms from touch down, not release, and merges a double tap", () => {
  const open = vi.fn();
  const down = Date.now();
  vi.advanceTimersByTime(35);
  withPress(down, () => navigateAfterPress(open));
  withPress(Date.now(), () => navigateAfterPress(open));
  vi.advanceTimersByTime(84);
  expect(open).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(open).toHaveBeenCalledOnce();
  vi.runAllTimers();
  expect(open).toHaveBeenCalledOnce();
});

it("does not delay cart changes, held buttons or reduced motion", () => {
  const act = vi.fn();
  withPress(Date.now(), act);
  withPress(Date.now() - 150, () => navigateAfterPress(act));
  withPress(null, () => navigateAfterPress(act));
  expect(act).toHaveBeenCalledTimes(3);
});

it("a redirect supersedes a pending tap", () => {
  const open = vi.fn();
  const redirect = vi.fn();
  withPress(Date.now(), () => navigateAfterPress(open));
  navigateAfterPress(redirect);
  vi.runAllTimers();
  expect(redirect).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
});
