import { samePayload } from "@/samePayload";
import { useResume, useReadRecovery } from "./useReadRecovery";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { lastLiveHintAt, onLiveHint } from "./live";
import { lastWriteAt } from "./api";

/** offset/page based endless list with a debounced query */
export function usePaged<T>(
  fetchPage: (offset: number) => Promise<{ items: T[]; hasMore: boolean }>,
  deps: unknown[],
  /** poll: refresh the first page every N ms; live: also at once when the site says an order changed */
  opts: { poll?: number; live?: boolean; search?: string } = {}
) {
  const [items, setItems] = useState<T[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const seq = useRef(0);
  const busy = useRef(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fp = useCallback(fetchPage, deps);

  const loadedAt = useRef(0);
  const recover = useReadRecovery();
  const reload = useCallback(async () => {
    const my = ++seq.current;
    recover.record();
    setError("");
    try {
      const r = await fp(0);
      if (my !== seq.current) return;
      loadedAt.current = Date.now();
      setItems(r.items);
      setHasMore(r.hasMore);
    } catch (e) {
      if (my === seq.current) {
        recover.record(e);
        setError(e instanceof Error ? e.message : "Ошибка загрузки");
      }
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [fp, recover]);
  useResume(recover, reload);

  const previousSearch = useRef(opts.search);
  useEffect(() => {
    setLoading(true);
    // Only debounce typing. Initial loads and status/date taps start immediately.
    const typing = opts.search === undefined || previousSearch.current !== opts.search;
    previousSearch.current = opts.search;
    const t = setTimeout(reload, typing ? 300 : 0);
    return () => clearTimeout(t);
  }, [reload, opts.search]);

  const more = useCallback(async () => {
    if (!hasMore || busy.current || loading) return;
    busy.current = true;
    setLoadingMore(true);
    const my = seq.current;
    try {
      const r = await fp(items.length);
      if (my !== seq.current) return;
      // new rows added on top meanwhile shift the pages: rows already shown are not added twice
      setItems((p) => {
        const key = (x: T) => (x as { id?: number }).id;
        const have = new Set(p.map(key));
        return [...p, ...r.items.filter((x) => key(x) === undefined || !have.has(key(x)))];
      });
      setHasMore(r.hasMore);
    } catch {
      /* keep the list; the user can scroll again */
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [fp, hasMore, items.length, loading]);

  // while the list is open: the first page again every `poll` ms — new statuses in place, new rows on top,
  // pages already scrolled to are kept; a failed refresh changes nothing
  // the first page again — new statuses in place, new rows on top, pages already scrolled to are kept;
  // a failed refresh changes nothing
  const refreshFirst = useCallback(async () => {
    if (busy.current) return;
    const my = seq.current;
    try {
      const r = await fp(0);
      if (my !== seq.current) return;
      recover.record();
      setError("");
      loadedAt.current = Date.now();
      const key = (x: T) => (x as { id?: number }).id;
      const fresh = new Map(r.items.map((x) => [key(x), x]));
      setItems((prev) => {
        const known = new Set(prev.map(key));
        const added = r.items.filter(x => !known.has(key(x)));
        let changed = false;
        const rows = prev.map(x => {
          const next = fresh.get(key(x));
          if (!next || samePayload(x, next)) return x;
          changed = true;
          return next;
        });
        return added.length ? [...added, ...rows] : changed ? rows : prev;
      });
    } catch {
      /* keep the list */
    }
  }, [fp, recover]);

  // back on the list after changing something (a customer, a product, an order): the rows shown are stale
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      // something was changed here, or the site reported a change while this list was hidden
      if (lastWriteAt() > loadedAt.current || (opts.live && lastLiveHintAt() > loadedAt.current)) {
        loadedAt.current = Date.now();
        refreshFirst();
      }
    }, [refreshFirst, opts.live])
  );

  useFocusEffect(
    useCallback(() => {
      if (!opts.poll) return;
      const t = setInterval(() => {
        if (AppState.currentState === "active") refreshFirst();
      }, opts.poll);
      return () => clearInterval(t);
    }, [refreshFirst, opts.poll])
  );

  useFocusEffect(
    useCallback(() => {
      if (!opts.live) return;
      let t: ReturnType<typeof setTimeout> | null = null;
      const off = onLiveHint((h) => {
        if (h.t !== "order") return;
        if (t) clearTimeout(t);
        t = setTimeout(() => refreshFirst(), 150);
      });
      return () => {
        off();
        if (t) clearTimeout(t);
      };
    }, [refreshFirst, opts.live])
  );

  return { items, hasMore, loading, loadingMore, error, reload, more, setItems };
}
