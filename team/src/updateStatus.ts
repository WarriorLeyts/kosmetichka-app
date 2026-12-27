export type Activation = { id: string; at: number };

// An OTA becomes active on launch, never on download or publication.
export function activationForLaunch(previous: Activation | null, id: string | null, embedded: boolean, now: number) {
  if (embedded || !id) return previous;
  if (previous?.id === id && Number.isFinite(previous.at) && previous.at > 0) return previous;
  return { id, at: now };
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
