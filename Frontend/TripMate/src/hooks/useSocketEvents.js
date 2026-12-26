import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { backendOrigin } from '../api/backend';
import { useAuth } from '../context/authHelpers';

export function useSocketEvents(handlers, { onConnect, enabled = true } = {}) {
  const { isAuthenticated, getToken } = useAuth();
  const [status, setStatus] = useState('disconnected');
  const handlersRef = useRef(handlers);
  const onConnectRef = useRef(onConnect);
  const socketRef = useRef(null);

  useEffect(() => {
    handlersRef.current = handlers;
    onConnectRef.current = onConnect;
  });

  useEffect(() => {
    if (!isAuthenticated || !enabled) return undefined;

    let socket = null;
    let cancelled = false;

    getToken()
      .then((token) => {
        if (cancelled || !token) return;
        setStatus('connecting');
        socket = io(backendOrigin, { auth: { token }, transports: ['websocket'] });
        socketRef.current = socket;

        socket.on('connect', () => {
          if (cancelled) return;
          setStatus('connected');
          onConnectRef.current?.(socket);
        });
        socket.on('disconnect', () => !cancelled && setStatus('disconnected'));
        socket.on('connect_error', () => !cancelled && setStatus('disconnected'));
        socket.onAny((event, payload) => {
          if (!cancelled) handlersRef.current?.[event]?.(payload);
        });
      })
      .catch(() => !cancelled && setStatus('disconnected'));

    return () => {
      cancelled = true;
      socketRef.current = null;
      if (socket) socket.disconnect();
    };
  }, [isAuthenticated, getToken, enabled]);

  return { status: isAuthenticated && enabled ? status : 'disconnected', socketRef };
}
