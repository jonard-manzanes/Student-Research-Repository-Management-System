import { API_ORIGIN } from '../config/api';

export const PRESENCE_HEARTBEAT_MS = 60_000;

// Best-effort and silent: presence must never interrupt the session or trigger sign-out handling.
function post(path: 'heartbeat' | 'offline', token: string) {
  return fetch(API_ORIGIN + '/api/presence/' + path, {
    method: 'POST', cache: 'no-store', keepalive: true, headers: { Authorization: 'Bearer ' + token },
  }).then(() => undefined, () => undefined);
}

export const sendPresenceHeartbeat = (token: string) => post('heartbeat', token);
export const markPresenceOffline = (token: string) => post('offline', token);
