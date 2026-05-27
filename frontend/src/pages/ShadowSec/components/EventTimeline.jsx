import { Clock, Fingerprint } from 'lucide-react';

const severityClass = {
  low: 'bg-blue-400/10 text-blue-300 border-blue-400/20',
  medium: 'bg-yellow-400/10 text-yellow-300 border-yellow-400/20',
  high: 'bg-orange-400/10 text-orange-300 border-orange-400/20',
  critical: 'bg-red-400/10 text-red-300 border-red-400/20',
};

function formatTime(value) {
  if (!value) return '-';
  return new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function EventTimeline({ events, onSelectTrace }) {
  const latest = events.slice(0, 8);

  return (
    <div className="bg-[#0A0A0A] border border-[#262626] rounded-lg p-5 h-full">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-semibold text-white">Live Event Timeline</h2>
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          <Clock className="w-4 h-4" />
          Realtime
        </div>
      </div>

      <div className="space-y-3">
        {latest.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-neutral-500 border border-dashed border-[#262626] rounded-lg">
            Nenhum evento ShadowSec registrado.
          </div>
        ) : latest.map(event => (
          <button
            key={event.id}
            onClick={() => onSelectTrace(event.traceId)}
            className="w-full text-left bg-white/[0.03] hover:bg-white/[0.06] border border-[#262626] rounded-lg p-4 transition-colors"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className={`px-2 py-1 rounded-md border text-[10px] font-black uppercase ${severityClass[event.severity] || severityClass.low}`}>
                {event.severity}
              </span>
              <span className="text-sm font-semibold text-white">{event.type}</span>
              <span className="text-xs text-neutral-500">{formatTime(event.timestamp)}</span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-neutral-400 min-w-0">
              <Fingerprint className="w-4 h-4 shrink-0" />
              <span className="truncate">{event.traceId}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
