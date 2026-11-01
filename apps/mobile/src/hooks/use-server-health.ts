import type { HealthResponse } from '@echo/shared';
import { useEffect, useState } from 'react';

import { fetchHealth } from '@/lib/api';

type ServerHealth =
  { state: 'loading' } | { state: 'unreachable' } | { state: 'loaded'; health: HealthResponse };

export function useServerHealth(): ServerHealth {
  const [result, setResult] = useState<ServerHealth>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((health) => setResult({ state: 'loaded', health }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ state: 'unreachable' });
      });
    return () => controller.abort();
  }, []);

  return result;
}
