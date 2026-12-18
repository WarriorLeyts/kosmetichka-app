import { useCallback, useMemo, useRef } from "react";
import { AppState, Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import { ApiError } from "./api";

// Only retry a failed screen read when it is visible and safe to refresh.
export function useReadRecovery() {
  const failed = useRef(false);
  const record = useCallback((error?: unknown) => {
    failed.current = error instanceof ApiError && [0, 502, 503, 504].includes(error.status);
  }, []);
  return useMemo(() => ({ failed, record }), [record]);
}

export function useResume({ failed }: ReturnType<typeof useReadRecovery>, reload: () => Promise<void>, paused = false) {
  const blocked = useRef(paused);
  blocked.current = paused;
  useFocusEffect(useCallback(() => {
    const resume = () => {
      if (!failed.current || blocked.current || AppState.currentState !== "active") return;
      failed.current = false;
      void reload();
    };
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") resume();
    });
    const web = Platform.OS === "web" && typeof window !== "undefined";
    if (web) window.addEventListener("online", resume);
    resume();
    return () => {
      sub.remove();
      if (web) window.removeEventListener("online", resume);
    };
  }, [reload, failed]));
}
