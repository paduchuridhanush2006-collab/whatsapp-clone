import { useEffect, useState } from 'react';

import { apiUrl } from '../services/config.js';

/**
 * useApiHealth — polls GET <api>/health and reports liveness.
 *
 * Returns:
 *   status: 'checking' | 'ok' | 'offline'
 *   data:   parsed JSON body when status === 'ok', otherwise null
 */
export default function useApiHealth() {
  const [status, setStatus] = useState('checking');
  const [data, setData] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function check() {
      try {
        const res = await fetch(apiUrl('health'), {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        setData(body);
        setStatus('ok');
      } catch (err) {
        if (err.name === 'AbortError') return;
        setData(null);
        setStatus('offline');
      }
    }

    check();
    return () => controller.abort();
  }, []);

  return { status, data };
}
