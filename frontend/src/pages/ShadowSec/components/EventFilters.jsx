import { Filter } from 'lucide-react';

export function EventFilters({ severity, setSeverity, source, setSource, sources }) {
  return (
    <div className="flex flex-col md:flex-row gap-3">
      <label className="flex items-center gap-2 bg-[#0A0A0A] border border-[#262626] rounded-lg px-3 py-2 text-neutral-400">
        <Filter className="w-4 h-4" />
        <select
          value={severity}
          onChange={(event) => setSeverity(event.target.value)}
          className="bg-transparent outline-none text-sm text-neutral-200"
        >
          <option value="">Todas severidades</option>
          <option value="low">LOW</option>
          <option value="medium">MEDIUM</option>
          <option value="high">HIGH</option>
          <option value="critical">CRITICAL</option>
        </select>
      </label>

      <label className="bg-[#0A0A0A] border border-[#262626] rounded-lg px-3 py-2 text-neutral-400">
        <select
          value={source}
          onChange={(event) => setSource(event.target.value)}
          className="bg-transparent outline-none text-sm text-neutral-200"
        >
          <option value="">Todas origens</option>
          {sources.map(item => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
