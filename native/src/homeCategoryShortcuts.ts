import type { Category } from "./types";
import { topCategories } from "./store/catalog";

/** The owner's six home shortcuts, in reading order; GUIDs retain the complete 1C branches. */
const SHORTCUTS = [
  { guid: "ac86778c-04db-48ca-8b34-72f8da2109d1", name: "Декоративная косметика" },
  { guid: "72237d6a-dd48-4555-9713-9251841da837", name: "Парфюмерия" },
  { guid: "e2d5a9bc-be70-4e5f-ab3c-5ba39305c7e9", name: "Уход за лицом" },
  { guid: "218b6d09-5836-4939-be1d-53224e88c374", name: "Уход за телом", aliases: ["Уход па телом"] },
  { guid: "08526cfb-6553-41b9-a640-5dd5219ea608", name: "Уход за волосами" },
  { guid: "ed1a673f-fb5c-48f5-9859-c7dd55730da5", name: "Гигиенические средства" },
];

export function homeCategoryShortcuts(categories: Category[]): Category[] {
  const visible = topCategories(categories);
  const norm = (name: string) => name.trim().toLocaleLowerCase("ru");
  return SHORTCUTS.flatMap(shortcut => {
    const category = visible.find(c => c.guid === shortcut.guid)
      ?? visible.find(c => [shortcut.name, ...(shortcut.aliases ?? [])].some(name => norm(name) === norm(c.name)));
    // Missing or hidden categories never get a synthetic link.
    return category ? [{ ...category, name: shortcut.name }] : [];
  });
}
