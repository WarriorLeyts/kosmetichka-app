import { describe, expect, it } from "vitest";
import { cardCaption, sharedPromoPrice } from "./cardCaption";

describe("catalogue captions", () => {
  it("only combines matching positive promotional prices", () => {
    expect(sharedPromoPrice(true, 569, 569)).toBe(true);
    expect(sharedPromoPrice(false, 569, 569)).toBe(false);
    expect(sharedPromoPrice(true, 160, 115)).toBe(false);
    expect(sharedPromoPrice(true, 0, 0)).toBe(false);
  });
  it("keeps the size in the title if a status occupies its place", () => {
    const name = "База 40г, Jomtam";
    expect(cardCaption(name, "JOMTAM", true)).toEqual({ title: "База", size: "40 г" });
    expect(cardCaption(name, "JOMTAM", false).title).toBe("База 40г");
    expect(cardCaption("Помада, 130", "ABC", true).title).toBe("Помада, 130");
  });
});
