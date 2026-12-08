import { notifyAuthSessionExpired } from '../contexts/sessionEvents';
import { API_ORIGIN } from '../config/api';

export const PRESENCE_HEARTBEAT_MS = 60_000;

// Presence failures are silent; a rejected heartbeat ends only this browser session.
function post(path: 'heartbeat' | 'offline', token: string, signal?: AbortSignal) {
  return fetch(API_ORIGIN + '/api/presence/' + path, {
    signal, method: 'POST', cache: 'no-store', keepalive: true, headers: { Authorization: 'Bearer ' + token },
  }).then(response => {
    if (path === 'heartbeat' && response.status === 401 && !signal?.aborted) {
      // A delayed response from an old login must not clear a newer session.
      try { if (window.localStorage.getItem('authToken') === token) notifyAuthSessionExpired(response); }
      catch { /* Browser storage is unavailable; expiry still runs in AuthProvider. */ }
    }
  }, () => undefined);
}

export const sendPresenceHeartbeat = (token: string, signal?: AbortSignal) => post('heartbeat', token, signal);
export const markPresenceOffline = (token: string) => post('offline', token);
