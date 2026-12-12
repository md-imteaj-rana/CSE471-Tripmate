import { useEffect, useReducer, useState } from 'react';
import { useTripsRealtime } from './useTripsRealtime';

// Pass a stable loader, or null when this user does not need the data.
export function useRemoteData(load, refreshKey) {
  const [revision, refresh] = useReducer((value) => value + 1, 0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!load) return;
    let current = true;
    load().then(
      (data) => {
        if (current) setResult({ load, revision, refreshKey, data });
      },
      (error) => {
        if (current) setResult({ load, revision, refreshKey, error: error.message || 'Failed to load data.' });
      }
    );

    // Ignore older responses after navigation, filter changes or a newer refresh.
    return () => {
      current = false;
    };
  }, [load, revision, refreshKey]);

  const matching = result && result.load === load;
  const loading = Boolean(load) &&
    (!matching || revision !== result.revision || refreshKey !== result.refreshKey);
  return {
    data: matching ? result.data : undefined,
    error: loading || !matching ? '' : result.error,
    loading,
    refresh,
  };
}

export function useLiveTrips(load) {
  const query = useRemoteData(load);
  const realtimeStatus = useTripsRealtime(query.refresh);
  return { ...query, realtimeStatus };
}
