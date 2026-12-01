import { describe, expect, it } from "vitest";
import { cartSyncSignature as sig } from "./cartSyncSignature";
const card = { id: 2, name: "Карта Косметичка", cartKey: "2", quantity: 1, cardRegistration: { fullName: "Анна Иванова", birthDate: "", free: true as const } };
describe("shared card registration", () => {
  it("syncs saved owner details and gift changes without quantity changes", () => {
    expect(sig([card], "")).not.toBe(sig([{ ...card, cardRegistration: { ...card.cardRegistration, birthDate: "01.01.1990" } }], ""));
    expect(sig([card], "")).not.toBe(sig([{ ...card, cardRegistration: { ...card.cardRegistration, free: undefined } }], ""));
  });
  it("ignores background price/photo refreshes", () => {
    expect(sig([card], "")).toBe(sig([{ ...card, retailPrice: 990 }], ""));
  });
});
