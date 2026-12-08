import { useEffect, useState } from 'react';
import { socket } from '../services/signaling.js';

export function useSocket() {
  const [status, setStatus] = useState('connecting');
  const [error, setError] = useState(null);

  useEffect(() => {
    const handleConnect = () => {
      setStatus('connected');
      setError(null);
    };

    const handleDisconnect = () => {
      setStatus('disconnected');
    };

    const handleConnectError = (err) => {
      setStatus('error');
      setError(err.message || 'Unable to reach signaling server.');
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    if (!socket.connected) {
      socket.connect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
    };
  }, []);

  return { socket, status, error };
}