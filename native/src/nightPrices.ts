export const night = {
  gradient: ["#46233f", "#3b285e"] as const,
  pink: "#ff89be",
  lilac: "#cbafff",
  label: "#e3cce9",
  old: "#cfbbda",
  divider: "#80628e",
  saving: "#89efbc",
  savingBg: "#213b36",
};

export function nightAmount(index: number) {
  return [night.pink, night.lilac, "#ffffff", "#f7d8ff"][index] ?? night.label;
}
