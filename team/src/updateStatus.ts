export type Activation = { id: string; at: number; number?: string; notes?: string };

// An OTA becomes active on launch, never on download or publication.
export function activationForLaunch(previous: Activation | null, id: string | null, embedded: boolean, now: number, release?: { number: string; notes: string }) {
  if (embedded || !id) return previous;
  if (previous?.id === id && Number.isFinite(previous.at) && previous.at > 0) return previous;
  return { id, at: now, ...release };
}

export function updateStatus(s: {
  build: number | null; pending: boolean; checking: boolean; downloading: boolean;
  failed: boolean; available: boolean; checked: boolean; enabled: boolean;
}) {
  if (s.build) return ["Требуется версия 1.0." + s.build, "#EA8500", "install"] as const;
  if (s.pending) return ["Обновление готово", "#9747FF", "restart"] as const;
  if (s.downloading) return ["Загружается обновление…", "#3185F7", "wait"] as const;
  if (s.checking) return ["Проверяем обновления…", "#3185F7", "wait"] as const;
  if (!s.enabled) return ["Обновления по воздуху недоступны", "#86868B", "wait"] as const;
  if (s.failed) return ["Не удалось проверить обновления", "#EF4444", "check"] as const;
  if (s.available) return ["Доступно обновление", "#9747FF", "download"] as const;
  if (s.checked) return ["Установлена последняя версия", "#22B960", "check"] as const;
  return ["Обновления ещё не проверены", "#86868B", "check"] as const;
}

// Match previously recorded launches by the actual Expo ID, never by date.
export function readActivation(saved: unknown): Activation | null {
  if (!saved || typeof saved !== "object") return null;
  const { id, at, number, notes } = saved as Partial<Activation>;
  if (!id || typeof id !== "string" || typeof at !== "number" || !Number.isFinite(at) || at <= 0) return null;
  if (typeof number === "string" && typeof notes === "string") return { id, at, number, notes };
  switch (id.toLowerCase()) {
    case "01a2c6eb-c059-7abe-a07b-452905aeb38a":
    case "01a2c6eb-c059-7442-9164-bb9b6e5257c9":
      return { id, at, number: "9", notes: "Исправлен сбой в чате с голосовыми сообщениями." };
    default: return { id, at };
  }
}
