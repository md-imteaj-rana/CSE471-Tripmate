import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/authHelpers';

export function useTripsRealtime(onTripsChanged) {
  const { isAuthenticated, getToken } = useAuth();
  const [realtimeStatus, setRealtimeStatus] = useState('disconnected');
  const callbackRef = useRef(onTripsChanged);

  useEffect(() => {
    callbackRef.current = onTripsChanged;
  }, [onTripsChanged]);

  useEffect(() => {
    if (!isAuthenticated) {
      return undefined;
    }

    let socket = null;
    let cancelled = false;
    let debounceTimer = null;

    getToken().then((token) => {
      if (cancelled || !token) return;

      setRealtimeStatus('connecting');
      socket = io({
        auth: { token },
        transports: ['websocket', 'polling'],
      });

      socket.on('connect', () => {
        if (!cancelled) setRealtimeStatus('connected');
      });

      socket.on('disconnect', () => {
        if (!cancelled) setRealtimeStatus('disconnected');
      });

      socket.on('connect_error', () => {
        if (!cancelled) setRealtimeStatus('disconnected');
      });

      socket.on('trips:changed', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          callbackRef.current?.();
        }, 150);
      });
    });

    return () => {
      cancelled = true;
      clearTimeout(debounceTimer);
      if (socket) socket.disconnect();
    };
  }, [isAuthenticated, getToken]);

  return isAuthenticated ? realtimeStatus : 'disconnected';
}
