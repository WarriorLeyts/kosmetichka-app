import { useSyncExternalStore } from "react";

let rate = 1;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const snapshot = () => rate;

export function useVoiceRate() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function cycleVoiceRate() {
  rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
  listeners.forEach(listener => listener());
}
