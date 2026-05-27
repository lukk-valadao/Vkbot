import { useCallback, useEffect, useMemo, useState } from 'react';
import { API_URL, fetchWithAuth } from '../../../api';

export function useSecurityEvents() {
  const [events, setEvents] = useState([]);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);

  const refreshEvents = useCallback(async () => {
    try {
      const response = await fetchWithAuth(`${API_URL}/api/security/events?limit=100`);
      const data = await response.json();
      setEvents(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('[ShadowSec] events fetch failed:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshModules = useCallback(async () => {
    try {
      const response = await fetchWithAuth(`${API_URL}/api/security/modules`);
      const data = await response.json();
      setModules(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('[ShadowSec] modules fetch failed:', error);
    }
  }, []);

  useEffect(() => {
    refreshEvents();
    refreshModules();
  }, [refreshEvents, refreshModules]);

  const addLiveEvent = useCallback((event) => {
    setEvents(current => {
      if (current.some(item => item.id === event.id)) return current;
      return [event, ...current].slice(0, 100);
    });
  }, []);

  const chartData = useMemo(() => {
    const counts = events.reduce((acc, event) => {
      acc[event.severity] = (acc[event.severity] || 0) + 1;
      return acc;
    }, {});

    return ['low', 'medium', 'high', 'critical'].map(severity => ({
      severity: severity.toUpperCase(),
      count: counts[severity] || 0,
    }));
  }, [events]);

  return {
    events,
    modules,
    loading,
    chartData,
    addLiveEvent,
    refreshEvents,
    refreshModules,
  };
}
