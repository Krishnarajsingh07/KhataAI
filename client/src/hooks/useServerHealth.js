// Why: proactively pings /health so the banner can show "Online" vs
// "Starting…" state independently of user-triggered requests.
import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

const POLL_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

export function useServerHealth() {
  const [status, setStatus] = useState('unknown'); // 'unknown' | 'online' | 'starting'

  const ping = useCallback(async () => {
    setStatus('starting');
    try {
      await api.get('/health', { timeout: 65000 });
      setStatus('online');
    } catch {
      setStatus('starting');
    }
  }, []);

  useEffect(() => {
    ping();
    const id = setInterval(ping, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [ping]);

  return status;
}
