import { Platform } from "react-native";

/** React Native defines `window` too, but only browsers provide window events. */
export function onBrowserOnline(listener: () => void): () => void {
  if (Platform.OS !== "web" || typeof window === "undefined") return () => {};
  window.addEventListener("online", listener);
  return () => window.removeEventListener("online", listener);
}
