import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { backendOrigin } from '../api/backend';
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
    let connectedBefore = false;
    const refresh = () => callbackRef.current?.();
    window.addEventListener('focus', refresh);

    getToken().then((token) => {
      if (cancelled || !token) return;

      setRealtimeStatus('connecting');
      socket = io(backendOrigin, {
        auth: { token },
        transports: ['websocket'],
      });

      socket.on('connect', () => {
        if (cancelled) return;
        setRealtimeStatus('connected');
        if (connectedBefore) refresh();
        connectedBefore = true;
      });

      socket.on('disconnect', () => {
        if (!cancelled) setRealtimeStatus('disconnected');
      });

      socket.on('connect_error', () => {
        if (!cancelled) setRealtimeStatus('disconnected');
      });

      socket.on('trips:changed', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(refresh, 150);
      });
    }).catch(() => {
      if (!cancelled) setRealtimeStatus('disconnected');
    });

    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      clearTimeout(debounceTimer);
      if (socket) socket.disconnect();
    };
  }, [isAuthenticated, getToken]);

  return isAuthenticated ? realtimeStatus : 'disconnected';
}
