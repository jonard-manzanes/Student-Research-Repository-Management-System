import { useSyncExternalStore } from "react";
import { getAdminMockState, subscribeAdminMockState } from "../data/mock/admin/store";

// Administrator pages read their records through this hook. It is backed by the
// session mock store today; swap the source here when admin API endpoints exist.
export function useAdminData() {
  return useSyncExternalStore(subscribeAdminMockState, getAdminMockState, getAdminMockState);
}

export { adminMockActions as adminActions } from "../data/mock/admin/store";
