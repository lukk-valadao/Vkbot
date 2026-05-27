const severityClass = {
  low: 'text-blue-300',
  medium: 'text-yellow-300',
  high: 'text-orange-300',
  critical: 'text-red-300',
};

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('pt-BR');
}

export function SecurityEventsTable({ events, onSelectTrace }) {
  return (
    <div className="bg-[#0A0A0A] border border-[#262626] rounded-lg overflow-hidden">
      <div className="p-5 border-b border-[#262626]">
        <h2 className="text-lg font-semibold text-white">Security Events</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-white/[0.03] text-neutral-500 uppercase text-[10px] tracking-widest">
            <tr>
              <th className="text-left p-4">Quando</th>
              <th className="text-left p-4">Tipo</th>
              <th className="text-left p-4">Severidade</th>
              <th className="text-left p-4">Origem</th>
              <th className="text-left p-4">Trace ID</th>
            </tr>
          </thead>
          <tbody>
            {events.map(event => (
              <tr key={event.id} className="border-t border-[#262626] hover:bg-white/[0.03]">
                <td className="p-4 text-neutral-400">{formatDate(event.timestamp)}</td>
                <td className="p-4 text-white font-medium">{event.type}</td>
                <td className={`p-4 font-bold uppercase ${severityClass[event.severity] || severityClass.low}`}>{event.severity}</td>
                <td className="p-4 text-neutral-300">{event.source}</td>
                <td className="p-4">
                  <button onClick={() => onSelectTrace(event.traceId)} className="text-emerald-300 hover:text-emerald-200 max-w-64 truncate block">
                    {event.traceId}
                  </button>
                </td>
              </tr>
            ))}
            {events.length === 0 && (
              <tr>
                <td colSpan="5" className="p-10 text-center text-neutral-500">Nenhum evento encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
