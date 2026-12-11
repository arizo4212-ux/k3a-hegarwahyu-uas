// In-memory session token store and real-time SSE + REST client
let memoryToken: string | null = null;
let activeEventSource: EventSource | null = null;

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

export function startRealtimeStream(): void {
  stopRealtimeStream();
  if (!memoryToken || typeof EventSource === 'undefined') return;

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
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Permintaan gagal (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}
