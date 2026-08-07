import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

// Web-only connectivity signal (navigator.onLine); on native we infer offline
// state from failed fetches + the stale banner instead of adding a native dep.
const WEB_ONLINE = typeof navigator !== 'undefined' && 'onLine' in navigator;

export function useIsOnline(): boolean {
  const [online, setOnline] = useState<boolean>(() => (WEB_ONLINE ? navigator.onLine : true));

  useEffect(() => {
    if (!WEB_ONLINE) return undefined;
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return online;
}

export function useRefetchOnForeground(refetch: () => Promise<unknown>, enabled = true): void {
  const wasActiveRef = useRef(AppState.currentState === 'active');

  useEffect(() => {
    if (!enabled) return undefined;
    const onChange = (next: AppStateStatus) => {
      const wasBackground = !wasActiveRef.current;
      wasActiveRef.current = next === 'active';
      if (next === 'active' && wasBackground) {
        void refetch();
      }
    };
    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, [enabled, refetch]);
}

export function useRefetchOnReconnect(refetch: () => Promise<unknown>, enabled = true): void {
  const onlineRef = useRef(WEB_ONLINE ? navigator.onLine : true);

  useEffect(() => {
    if (!enabled || !WEB_ONLINE) return undefined;
    const handleOnline = () => {
      if (!onlineRef.current) {
        void refetch();
      }
      onlineRef.current = true;
    };
    const handleOffline = () => {
      onlineRef.current = false;
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [enabled, refetch]);
}

// Combines foreground + reconnect refetch into one hook.
export function useRefreshTriggers(refetch: () => Promise<unknown>, enabled = true): void {
  useRefetchOnForeground(refetch, enabled);
  useRefetchOnReconnect(refetch, enabled);
}

export function usePullRefresh(
  refetch: () => Promise<unknown>,
  enabled = true,
): { refreshing: boolean; handleRefresh: () => Promise<unknown> } {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    return Promise.resolve(refetch()).finally(() => setRefreshing(false));
  }, [refetch]);

  useRefreshTriggers(handleRefresh, enabled);

  return { refreshing, handleRefresh };
}
