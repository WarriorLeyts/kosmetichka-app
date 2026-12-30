export type Activation = { id: string; at: number };

// An OTA becomes active on launch, never on download or publication.
export function activationForLaunch(previous: Activation | null, id: string | null, embedded: boolean, now: number) {
  if (embedded || !id) return previous;
  if (previous?.id === id && Number.isFinite(previous.at) && previous.at > 0) return previous;
  return { id, at: now };
}
