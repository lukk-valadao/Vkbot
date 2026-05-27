import { useMemo, useState } from 'react';
import { RefreshCw, Shield } from 'lucide-react';
import { useSecurityEvents } from './hooks/useSecurityEvents';
import { useSecuritySummary } from './hooks/useSecuritySummary';
import { useSecurityStream } from './hooks/useSecurityStream';
import { EventFilters } from './components/EventFilters';
import { EventTimeline } from './components/EventTimeline';
import { ModuleStatus } from './components/ModuleStatus';
import { SecurityCards } from './components/SecurityCards';
import { SecurityEventsTable } from './components/SecurityEventsTable';
import { SeverityChart } from './components/SeverityChart';
import { ThreatIndicators } from './components/ThreatIndicators';
import { TraceDrawer } from './components/TraceDrawer';

export default function ShadowSec() {
  const [severity, setSeverity] = useState('');
  const [source, setSource] = useState('');
  const [selectedTrace, setSelectedTrace] = useState(null);

  const { summary, refresh: refreshSummary } = useSecuritySummary();
  const {
    events,
    modules,
    loading,
    chartData,
    addLiveEvent,
    refreshEvents,
    refreshModules,
  } = useSecurityEvents();
  const { status: streamStatus } = useSecurityStream((event) => {
    addLiveEvent(event);
    refreshSummary();
  });

  const filteredEvents = useMemo(() => {
    return events.filter(event => {
      if (severity && event.severity !== severity) return false;
      if (source && event.source !== source) return false;
      return true;
    });
  }, [events, severity, source]);

  const sources = useMemo(() => {
    return [...new Set(events.map(event => event.source).filter(Boolean))].sort();
  }, [events]);

  const refreshAll = () => {
    refreshSummary();
    refreshEvents();
    refreshModules();
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-[#262626] pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-400/10 text-emerald-300 border border-emerald-400/20">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="text-3xl font-bold text-white">ShadowSec</h1>
          </div>
          <p className="text-neutral-400 mt-2">Observabilidade operacional de segurança do runtime.</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-[#0A0A0A] border border-[#262626] rounded-lg px-4 py-3 flex items-center gap-3">
            <span className={`w-2 h-2 rounded-full ${streamStatus === 'connected' ? 'bg-emerald-400' : streamStatus === 'disabled' ? 'bg-neutral-500' : 'bg-yellow-400'}`} />
            <span className="text-xs font-bold uppercase tracking-widest text-neutral-400">
              Stream {streamStatus}
            </span>
          </div>
          <button
            onClick={refreshAll}
            className="p-3 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-200 border border-[#262626]"
            title="Atualizar"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </header>

      <SecurityCards summary={summary} events={events} modules={modules} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <SeverityChart data={chartData} />
        </div>
        <ModuleStatus modules={modules} />
      </div>

      <div className="bg-[#0A0A0A] border border-[#262626] rounded-lg p-5">
        <ThreatIndicators events={events} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-2">
          <EventTimeline events={filteredEvents} onSelectTrace={setSelectedTrace} />
        </div>
        <div className="xl:col-span-3 space-y-4">
          <EventFilters
            severity={severity}
            setSeverity={setSeverity}
            source={source}
            setSource={setSource}
            sources={sources}
          />
          {loading ? (
            <div className="bg-[#0A0A0A] border border-[#262626] rounded-lg p-10 text-center text-neutral-500">
              Carregando eventos...
            </div>
          ) : (
            <SecurityEventsTable events={filteredEvents} onSelectTrace={setSelectedTrace} />
          )}
        </div>
      </div>

      <TraceDrawer traceId={selectedTrace} events={events} onClose={() => setSelectedTrace(null)} />
    </div>
  );
}
