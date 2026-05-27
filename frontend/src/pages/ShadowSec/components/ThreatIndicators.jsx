import { Activity, ShieldAlert, Target } from 'lucide-react';

export function ThreatIndicators({ events }) {
  const promptBlocks = events.filter(event => event.type === 'PROMPT_BLOCKED').length;
  const sources = new Set(events.map(event => event.source)).size;
  const critical = events.filter(event => event.severity === 'critical').length;

  const indicators = [
    { label: 'Prompt Blocks', value: promptBlocks, icon: ShieldAlert, color: 'text-orange-300' },
    { label: 'Active Sources', value: sources, icon: Target, color: 'text-blue-300' },
    { label: 'Critical Signals', value: critical, icon: Activity, color: 'text-red-300' },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {indicators.map(item => (
        <div key={item.label} className="border border-[#262626] rounded-lg bg-white/[0.03] p-4 flex items-center gap-3">
          <item.icon className={`w-5 h-5 ${item.color}`} />
          <div>
            <p className="text-xs text-neutral-500 uppercase font-bold tracking-widest">{item.label}</p>
            <p className="text-xl text-white font-semibold">{item.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
