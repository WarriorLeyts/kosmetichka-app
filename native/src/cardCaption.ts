/** Keep the original name for navigation and accessibility. Only lift a trailing size
 * out of the visible caption when there is room for it in the brand row. */
export function cardCaption(name: string, brand: string, showSize: boolean) {
  const comma = name.lastIndexOf(",");
  const title = brand && comma > 0 && name.slice(comma + 1).trim().toLowerCase() === brand.trim().toLowerCase()
    ? name.slice(0, comma).trim() : name;
  const match = showSize && /\s+(\d+(?:[.,]\d+)?)\s*(мл|г|кг|л)$/i.exec(title);
  return match ? { title: title.slice(0, match.index), size: match[1] + " " + match[2] } : { title, size: "" };
}

export function sharedPromoPrice(promotion: boolean, retail: number, card: number) {
  return promotion && retail > 0 && retail === card;
}
