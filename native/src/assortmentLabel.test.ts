import { expect, it } from "vitest";
import { assortmentLabel } from "./assortmentLabel";

it("inflects perfume counts from the category or name", () => {
  expect(assortmentLabel(69, "Парфюм Турция Ассортимент 25мл/24")).toBe("69 ароматов");
  expect(assortmentLabel(21, "Набор", "Парфюм Люкс")).toBe("21 аромат");
  expect(assortmentLabel(33, "Духи")).toBe("33 аромата");
  expect(assortmentLabel(12, "Туалетная вода")).toBe("12 ароматов");
});
it("handles non-fragrances and missing counts", () => {
  expect(assortmentLabel(4, "Парфюмированный крем")).toBe("4 варианта");
  expect(assortmentLabel(0, "Парфюм")).toBe("Выбор аромата");
  expect(assortmentLabel(0, "Помада")).toBe("Выбор варианта");
});
