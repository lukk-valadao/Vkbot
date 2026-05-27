import { CheckCircle2, CircleAlert, CircleDot } from 'lucide-react';

function statusStyle(status) {
  if (status === 'online') return 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20';
  if (status === 'degraded') return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20';
  return 'text-red-400 bg-red-400/10 border-red-400/20';
}

function StatusIcon({ status }) {
  if (status === 'online') return <CheckCircle2 className="w-4 h-4" />;
  if (status === 'degraded') return <CircleAlert className="w-4 h-4" />;
  return <CircleDot className="w-4 h-4" />;
}

export function ModuleStatus({ modules }) {
  return (
    <div className="bg-[#0A0A0A] border border-[#262626] rounded-lg p-5 h-full">
      <h2 className="text-lg font-semibold text-white mb-5">Module Status</h2>
      <div className="space-y-3">
        {modules.map(module => (
          <div key={module.name} className="flex items-center justify-between gap-4 border border-[#262626] rounded-lg p-3 bg-white/[0.03]">
            <span className="text-sm font-medium text-neutral-200">{module.name}</span>
            <span className={`inline-flex items-center gap-2 px-2 py-1 rounded-md border text-[10px] font-black uppercase ${statusStyle(module.status)}`}>
              <StatusIcon status={module.status} />
              {module.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
