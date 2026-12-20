import { expect, it } from "vitest";
import { night, nightAmount } from "./nightPrices";

function luminance(hex: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const channel = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + weight * linear;
  }, 0);
}

it("keeps all price tiers, labels and savings readable on the dark panel", () => {
  for (const bg of night.gradient) {
    for (const fg of [night.label, night.old, night.saving, ...[0, 1, 2, 3].map(nightAmount)]) {
      expect((luminance(fg) + 0.05) / (luminance(bg) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect((luminance(night.saving) + 0.05) / (luminance(night.savingBg) + 0.05)).toBeGreaterThanOrEqual(4.5);
});
