import { expect, it } from "vitest";
import { BAR_COUNT, voiceEnvelope } from "./types";
it("keeps peaks at their time positions in a bounded message", () => {
  const values = Array(BAR_COUNT * 10).fill(0);
  values[14] = 0.25;
  values[352] = 1;
  const bars = voiceEnvelope(values);
  expect(bars).toHaveLength(BAR_COUNT);
  expect(bars?.slice(0, 3)).toEqual([3,14,3]);
  expect(bars?.at(-1)).toBe(25);
});
it("handles silence and short recordings", () => {
  expect(voiceEnvelope([])).toBeUndefined();
  expect(voiceEnvelope([0,0])).toBeUndefined();
  expect(voiceEnvelope([0.5])).toEqual(Array(BAR_COUNT).fill(25));
});
