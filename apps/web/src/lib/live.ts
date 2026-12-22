'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL } from './api';
import { useAuth } from './auth';

/**
 * Listens for live request changes from the API (socket.io at `/live`).
 * The server only says which request changed; callers reload it over HTTP.
 * Returns whether the live connection is up.
 */
export function useRequestChanges(onChange: (requestId: string) => void): boolean {
  const { status, getAccessToken } = useAuth();
  const [connected, setConnected] = useState(false);
  const handle = useEffectEvent(onChange);

  useEffect(() => {
    if (status !== 'signed-in') return;
    const socket = io(`${API_URL}/live`, {
      // Called on every (re)connect, so a reconnect after 15 minutes still sends a valid token.
      auth: (cb) => {
        getAccessToken().then((token) => cb({ token }));
      },
      transports: ['websocket'],
    });
    socket.on('ready', () => setConnected(true));
    socket.on('request.changed', (e: { id: string }) => handle(e.id));
    socket.on('disconnect', (reason) => {
      setConnected(false);
      // The server closed it (for example an expired token): try again with a fresh one.
      if (reason === 'io server disconnect') setTimeout(() => socket.connect(), 3000);
    });
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [status, getAccessToken]);

  return connected;
}
