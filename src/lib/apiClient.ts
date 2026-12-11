import {
  attachLocalRealtimeListener,
  handleLocalFallbackRequest,
} from './localFallbackBackend';

// In-memory session token store and real-time SSE + REST client
let memoryToken: string | null = null;
let activeEventSource: EventSource | null = null;
let useLocalFallback = false;

export interface RealtimeStatus {
  connected: boolean;
  syncing: boolean;
  lastSyncedAt: Date | null;
}

export interface RealtimeEventPayload {
  scope: string;
  targetUid: string | null;
  ts: number;
}

let currentStatus: RealtimeStatus = {
  connected: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncing: false,
  lastSyncedAt: null,
};

const statusListeners = new Set<(status: RealtimeStatus) => void>();
const eventListeners = new Set<(payload: RealtimeEventPayload) => void>();

function notifyStatus(patch: Partial<RealtimeStatus>) {
  currentStatus = { ...currentStatus, ...patch };
  for (const listener of statusListeners) {
    listener(currentStatus);
  }
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function isLocalFallbackActive(): boolean {
  return useLocalFallback;
}

export function setSyncingState(syncing: boolean): void {
  notifyStatus({
    syncing,
    ...(syncing ? {} : { lastSyncedAt: new Date() }),
  });
}

export function subscribeSyncStatus(listener: (status: RealtimeStatus) => void): () => void {
  statusListeners.add(listener);
  listener(currentStatus);
  return () => {
    statusListeners.delete(listener);
  };
}

export function subscribeRealtimeMessages(listener: (payload: RealtimeEventPayload) => void): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

function enableLocalFallbackMode() {
  useLocalFallback = true;
  attachLocalRealtimeListener((scope) => {
    notifyStatus({ connected: true, lastSyncedAt: new Date() });
    for (const listener of eventListeners) {
      listener({ scope, targetUid: null, ts: Date.now() });
    }
  });
  notifyStatus({ connected: true, syncing: false, lastSyncedAt: new Date() });
}

export function startRealtimeStream(): void {
  stopRealtimeStream();
  if (!memoryToken) return;

  if (useLocalFallback || memoryToken.startsWith('local.')) {
    enableLocalFallbackMode();
    return;
  }

  if (typeof EventSource === 'undefined') return;

  const url = `/api/realtime/stream?token=${encodeURIComponent(memoryToken)}`;
  const es = new EventSource(url);
  activeEventSource = es;

  es.addEventListener('connected', () => {
    notifyStatus({ connected: true, syncing: false, lastSyncedAt: new Date() });
  });

  es.addEventListener('hrm_update', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as RealtimeEventPayload;
      notifyStatus({ connected: true, lastSyncedAt: new Date() });
      for (const listener of eventListeners) {
        listener(parsed);
      }
    } catch {
      // Ignore malformed event payload
    }
  });

  es.onopen = () => {
    notifyStatus({ connected: true, lastSyncedAt: new Date() });
  };

  es.onerror = () => {
    notifyStatus({ connected: false });
  };
}

export function stopRealtimeStream(): void {
  if (activeEventSource) {
    activeEventSource.close();
    activeEventSource = null;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (useLocalFallback) {
    return handleLocalFallbackRequest<T>(path, options, memoryToken);
  }

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  try {
    const res = await fetch(path, {
      ...options,
      headers,
    });

    // Static hosting platforms (e.g. Vercel without Express backend) return 404/405 for /api/*
    if ((res.status === 404 || res.status === 405) && path.startsWith('/api/')) {
      enableLocalFallbackMode();
      return handleLocalFallbackRequest<T>(path, options, memoryToken);
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json') && path.startsWith('/api/')) {
      enableLocalFallbackMode();
      return handleLocalFallbackRequest<T>(path, options, memoryToken);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg =
        typeof (data as { error?: unknown }).error === 'string'
          ? (data as { error: string }).error
          : `Permintaan gagal (${res.status})`;
      throw new Error(errMsg);
    }
    return data as T;
  } catch (err) {
    if (err instanceof TypeError && path.startsWith('/api/')) {
      enableLocalFallbackMode();
      return handleLocalFallbackRequest<T>(path, options, memoryToken);
    }
    throw err;
  }
}
