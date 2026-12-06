import { useCallback, useRef, useState } from 'react';

/** The native refresh indicator belongs to the user's gesture, never background polling. */
export function usePullToRefresh(refresh: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const running = useRef(false);
  const onRefresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      running.current = false;
      setRefreshing(false);
    }
  }, [refresh]);
  return { refreshing, onRefresh };
}
