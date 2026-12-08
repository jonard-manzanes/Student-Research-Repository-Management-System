export const AUTH_SESSION_EXPIRED_EVENT = "auth:session-expired";

export function notifyAuthSessionExpired(response?: Response) {
  const dispatch = () => window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT));
  if (response && typeof response.clone === 'function') {
    void response.clone().json().then((body: { code?: string; message?: string }) => {
      if (body.code?.startsWith('ENROLLMENT_') && body.message) {
        try { window.localStorage.setItem('enrollmentRestrictionMessage',body.message); } catch { /* Storage can be disabled. */ }
      }
    }).catch(() => {}).finally(dispatch);
  } else dispatch();
}
