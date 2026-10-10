import { useCallback, useEffect } from "react";
import { useStudentResource } from "./useStudentResource";
import { HEAD_NOTIFICATIONS_CHANGED_EVENT } from "../services/headWorkspaceService";
import type { HeadResource } from "../types/headWorkspace";

export function useHeadResource<T>(load: (signal: AbortSignal) => Promise<T>, supplied?: HeadResource<T>, preserveDataOnRefresh = false): HeadResource<T> {
  const actualLoad = useCallback((signal: AbortSignal) => supplied ? Promise.resolve(supplied.data) : load(signal), [load, supplied]);
  const state = useStudentResource(actualLoad, preserveDataOnRefresh);
  const refresh = state.refresh;
  useEffect(() => {
    if (supplied) return;
    window.addEventListener(HEAD_NOTIFICATIONS_CHANGED_EVENT, refresh);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 60000);
    return () => { window.removeEventListener(HEAD_NOTIFICATIONS_CHANGED_EVENT, refresh); window.clearInterval(timer); };
  }, [supplied, refresh]);
  return supplied ?? { data: state.data ?? undefined, isLoading: state.isLoading && !(preserveDataOnRefresh && state.data), error: state.error, onRetry: refresh };
}
