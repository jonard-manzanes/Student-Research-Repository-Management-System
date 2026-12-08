import { notifyAuthSessionExpired } from '../contexts/sessionEvents';

// Private, session-only bytes. Every new consumer request rechecks server authorization.
// HTTP caches remain disabled; only an authenticated 304 may reuse an earlier Blob.
const TTL = 10 * 60 * 1000;
const MAX_BYTES = 100 * 1024 * 1024;
const MAX_ENTRIES = 8;
type Resource = { url: string; users: number; cached: boolean };
type Entry = { blob: Blob; etag: string; expires: number };
type Pending = { controller: AbortController; promise: Promise<Blob>; users: number };
const entries = new Map<string, Entry>();
const pending = new Map<string, Pending>();
const resources = new WeakMap<Blob, Resource>();
const liveResources = new Set<Resource>();
let session: string | null = null;

function releaseResource(resource: Resource) {
  if (!resource.cached && resource.users === 0) {
    URL.revokeObjectURL(resource.url);
    liveResources.delete(resource);
  }
}
function remove(key: string) {
  const entry = entries.get(key);
  entries.delete(key);
  const resource = entry && resources.get(entry.blob);
  if (resource) { resource.cached = false; releaseResource(resource); }
}
function prune() {
  let bytes = 0, count = 0;
  for (const [key, entry] of [...entries].reverse()) {
    if (entry.expires <= Date.now() || bytes + entry.blob.size > MAX_BYTES || count >= MAX_ENTRIES) remove(key);
    else { bytes += entry.blob.size; count++; }
  }
}
export function clearPrivatePdfCache() {
  session = null;
  for (const request of pending.values()) request.controller.abort();
  pending.clear();
  entries.clear();
  // Logout invalidates even a currently displayed private preview.
  for (const resource of liveResources) { resource.cached = false; URL.revokeObjectURL(resource.url); }
  liveResources.clear();
}
export function retainPdfUrl(blob: Blob) {
  let resource = resources.get(blob);
  if (!resource || !liveResources.has(resource)) {
    resource = { url: URL.createObjectURL(blob), users: 0, cached: [...entries.values()].some(entry => entry.blob === blob) };
    resources.set(blob, resource); liveResources.add(resource);
  }
  resource.users++;
  const held = resource; let released = false;
  return { url: held.url, release() {
    if (released) return;
    released = true; held.users--; releaseResource(held);
  } };
}
function subscribe(request: Pending, signal?: AbortSignal): Promise<Blob> {
  request.users++;
  return new Promise((resolve, reject) => {
    let finished = false;
    const finish = (callback: () => void) => {
      if (finished) return;
      finished = true; signal?.removeEventListener('abort', abort);
      if (--request.users === 0) request.controller.abort();
      callback();
    };
    const abort = () => finish(() => reject(new DOMException('PDF request cancelled.', 'AbortError')));
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) { abort(); return; }
    request.promise.then(blob => finish(() => resolve(blob)), error => finish(() => reject(error)));
  });
}
export function getPrivatePdf(url: string, token: string | null, signal?: AbortSignal, version?: number, versionKind: 'number' | 'id' = 'number'): Promise<Blob> {
  if (!token) return Promise.reject(new Error('Please sign in again.'));
  if (signal?.aborted) return Promise.reject(new DOMException('PDF request cancelled.', 'AbortError'));
  if (session !== token) { clearPrivatePdfCache(); session = token; }
  prune();
  const key = JSON.stringify([url, versionKind, version ?? null]);
  const existing = pending.get(key);
  if (existing && !existing.controller.signal.aborted) return subscribe(existing, signal);
  const cached = entries.get(key);
  const controller = new AbortController();
  const request: Pending = { controller, users: 0, promise: Promise.resolve(new Blob()) };
  request.promise = (async () => {
    let response: Response;
    try {
      response = await fetch(url, { cache: 'no-store', signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, ...(cached ? { 'If-None-Match': cached.etag } : {}) } });
    } catch (error) {
      if (controller.signal.aborted) throw error;
      throw new Error('Could not connect to the backend while loading the PDF.', { cause: error });
    }
    if (controller.signal.aborted || session !== token) throw new DOMException('PDF request cancelled.', 'AbortError');
    const returnedVersion = response.headers.get(versionKind === 'id' ? 'X-Manuscript-Version-Id' : 'X-Manuscript-Version');
    if (version !== undefined && returnedVersion !== null && Number(returnedVersion) !== version) {
      remove(key);
      await response.body?.cancel();
      throw new Error('The manuscript PDF version changed. Reload the manuscript before opening its PDF.');
    }
    if (response.status === 304 && cached) {
      cached.expires = Date.now() + TTL;
      entries.delete(key); entries.set(key, cached); prune();
      return cached.blob;
    }
    if (!response.ok) {
      remove(key);
      if (response.status === 401) { clearPrivatePdfCache(); notifyAuthSessionExpired(response); }
      const error = await response.json().catch(() => null) as { message?: string } | null;
      throw new Error(error?.message || 'Unable to load the manuscript PDF.');
    }
    const blob = await response.blob();
    if (controller.signal.aborted || session !== token) throw new DOMException('PDF request cancelled.', 'AbortError');
    if (blob.type !== 'application/pdf') throw new Error('The file response is not a PDF. Please try again.');
    remove(key);
    const etag = response.headers.get('ETag');
    // Without a validator, reuse only inside the current mounted hook.
    if (etag && blob.size <= MAX_BYTES) entries.set(key, { blob, etag, expires: Date.now() + TTL });
    prune();
    return blob;
  })().finally(() => { if (pending.get(key) === request) pending.delete(key); });
  pending.set(key, request);
  return subscribe(request, signal);
}
if (typeof window !== 'undefined' && typeof window.setInterval === 'function') window.setInterval(prune, 60_000);
