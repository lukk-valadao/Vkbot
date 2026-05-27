import { useCallback, useEffect, useState } from 'react';
import { API_URL, fetchWithAuth } from '../../../api';

export function useSecuritySummary() {
  const [summary, setSummary] = useState({ total: 0, last24h: 0, bySeverity: {} });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await fetchWithAuth(`${API_URL}/api/security/summary`);
      const data = await response.json();
      setSummary(data);
    } catch (error) {
      console.error('[ShadowSec] summary fetch failed:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { summary, loading, refresh };
}
