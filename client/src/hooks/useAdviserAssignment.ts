import { useCallback, useEffect } from 'react';
import { useAuth } from './useAuth';
import { useStudentResource } from './useStudentResource';
import { getStudentAdviser } from '../services/adviserAssignmentService';

export function useAdviserAssignment() {
  const { token } = useAuth();
  const load = useCallback((signal: AbortSignal) => getStudentAdviser(token, signal), [token]);
  const resource = useStudentResource(load, true);
  const refresh = resource.refresh;
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  return resource;
}
