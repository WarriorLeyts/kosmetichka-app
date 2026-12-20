import { plural } from "./format";

const perfume = /(?:^|[^а-яёa-z])(?:парфюм(?:ы|ерия)?|духи|парфюм(?:ерн|ированн)ая вода|туалетная вода|perfumes?|eau de (?:parfum|toilette))(?:$|[^а-яёa-z])/i;

export function assortmentLabel(count: number, name: string, category?: string) {
  const fragrance = perfume.test(category ?? "") || perfume.test(name);
  if (!count) return fragrance ? "Выбор аромата" : "Выбор варианта";
  const unit = fragrance
    ? plural(count, "аромат", "аромата", "ароматов")
    : plural(count, "вариант", "варианта", "вариантов");
  return `${count} ${unit}`;
}
