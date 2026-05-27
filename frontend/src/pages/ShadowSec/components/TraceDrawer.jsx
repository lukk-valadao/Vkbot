import { X } from 'lucide-react';

function formatJson(value) {
  return JSON.stringify(value || {}, null, 2);
}

export function TraceDrawer({ traceId, events, onClose }) {
  if (!traceId) return null;

  const traceEvents = events.filter(event => event.traceId === traceId);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
      <aside className="w-full max-w-xl h-full bg-[#0A0A0A] border-l border-[#262626] p-6 overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-[#262626] pb-5">
          <div className="min-w-0">
            <p className="text-xs uppercase font-bold tracking-widest text-neutral-500">Trace</p>
            <h2 className="text-xl font-semibold text-white truncate mt-1">{traceId}</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300" title="Fechar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          {traceEvents.map(event => (
            <div key={event.id} className="border border-[#262626] rounded-lg p-4 bg-white/[0.03]">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-white font-semibold">{event.type}</h3>
                <span className="text-xs uppercase text-neutral-400">{event.severity}</span>
              </div>
              <p className="text-xs text-neutral-500 mt-1">{new Date(event.timestamp).toLocaleString('pt-BR')}</p>
              <pre className="mt-4 text-xs text-neutral-300 bg-black/40 border border-[#262626] rounded-lg p-3 overflow-x-auto">
                {formatJson(event.metadata)}
              </pre>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
