export type Activation = { id: string; at: number; number?: string; notes?: string };

// An OTA becomes active on launch, never on download or publication.
export function activationForLaunch(previous: Activation | null, id: string | null, embedded: boolean, now: number, release?: { number: string; notes: string }) {
  if (embedded || !id) return previous;
  if (previous?.id === id && Number.isFinite(previous.at) && previous.at > 0) return previous;
  return { id, at: now, ...release };
}

// Match previously recorded launches by the actual Expo ID, never by date.
export function readActivation(saved: unknown): Activation | null {
  if (!saved || typeof saved !== "object") return null;
  const { id, at, number, notes } = saved as Partial<Activation>;
  if (!id || typeof id !== "string" || typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null;
  if (typeof number === "string" && typeof notes === "string") return { id, at, number, notes };
  switch (id.toLowerCase()) {
    case "01a2c6eb-8d9f-74b7-988f-36a005617989":
    case "01a2c6eb-8d9f-775e-96d2-1841bf050c47":
      return { id, at, number: "263", notes: "Исправлен сбой в чате с голосовыми сообщениями." };
    case "01a2c6e2-7427-7652-b025-7b854040c822":
    case "01a2c6e2-7427-7db4-bd9b-ed006fe5a86f":
      return { id, at, number: "262", notes: "В профиле можно проверить обновления и перезапустить приложение." };
    case "01a2c6cc-8580-7e75-844e-ee62a7745d43":
    case "01a2c6cc-8580-7901-a822-52202d787ee5":
      return { id, at, number: "261", notes: "В профиле появились версия приложения и дата обновления." };
    default: return { id, at };
  }
}
