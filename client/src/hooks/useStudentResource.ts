import { useCallback, useEffect, useRef, useState } from "react";
import { MANUSCRIPTS_CHANGED_EVENT } from "../services/manuscriptService";

// No cached private data: refresh on mount, mutations, and return to this tab.
export function useStudentResource<T>(load: (signal: AbortSignal) => Promise<T>, preserveDataOnRefresh = false) {
  const previousLoad = useRef(load);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    const changedResource = previousLoad.current !== load;
    previousLoad.current = load;
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      setIsLoading(true);
      setError("");
      if (!preserveDataOnRefresh || changedResource) setData(null);
      try {
        const result = await load(controller.signal);
        if (!controller.signal.aborted) setData(result);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unable to load manuscript data.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    });
    return () => controller.abort();
  }, [load, refreshKey, preserveDataOnRefresh]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener(MANUSCRIPTS_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener(MANUSCRIPTS_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);
  return { data, error, isLoading, refresh };
}
