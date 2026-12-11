import { useEffect, useState } from 'react';
import { apiFetch, subscribeSyncStatus } from '../lib/apiClient';
import { useOnlineStatus } from './usePWA';

export interface RealtimeSyncState {
  isOnline: boolean;
  isSynced: boolean;
  hasPendingWrites: boolean;
  lastSyncedAt: Date | null;
}

export function useRealtimeSync(enabled: boolean): RealtimeSyncState {
  const isOnline = useOnlineStatus();
  const [connected, setConnected] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  useEffect(() => {
    if (!enabled) {
      let active = true;
      apiFetch<{ ok: boolean }>('/api/health')
        .then((res) => {
          if (active) {
            setConnected(Boolean(res.ok));
            if (res.ok) setLastSyncedAt(new Date());
          }
        })
        .catch(() => {
          if (active) setConnected(false);
        });
      return () => {
        active = false;
      };
    }

    return subscribeSyncStatus((status) => {
      setConnected(status.connected);
      setSyncing(status.syncing);
      setLastSyncedAt(status.lastSyncedAt);
    });
  }, [enabled, isOnline]);

  return {
    isOnline,
    isSynced: isOnline && connected,
    hasPendingWrites: syncing,
    lastSyncedAt,
  };
}
