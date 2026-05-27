import { AlertTriangle, Ban, KeyRound, Radio, ShieldCheck } from 'lucide-react';

const severityWeight = {
  low: 1,
  medium: 5,
  high: 15,
  critical: 40,
};

function calculateRisk(summary) {
  const bySeverity = summary.bySeverity || {};
  const score = Object.entries(bySeverity).reduce((total, [severity, count]) => {
    return total + (severityWeight[severity] || 0) * count;
  }, 0);
  return Math.min(score, 100);
}

function countType(events, type) {
  return events.filter(event => event.type === type).length;
}

export function SecurityCards({ summary, events, modules }) {
  const bySeverity = summary.bySeverity || {};
  const onlineModules = modules.filter(module => module.status === 'online').length;
  const riskScore = calculateRisk(summary);

  const cards = [
    { label: 'Risk Score', value: riskScore, suffix: '/100', icon: ShieldCheck, tone: riskScore >= 70 ? 'text-red-400 bg-red-400/10' : riskScore >= 30 ? 'text-yellow-400 bg-yellow-400/10' : 'text-emerald-400 bg-emerald-400/10' },
    { label: 'Eventos 24h', value: summary.last24h || 0, icon: Radio, tone: 'text-blue-400 bg-blue-400/10' },
    { label: 'High/Critical', value: (bySeverity.high || 0) + (bySeverity.critical || 0), icon: AlertTriangle, tone: 'text-red-400 bg-red-400/10' },
    { label: 'Prompts Bloqueados', value: countType(events, 'PROMPT_BLOCKED'), icon: Ban, tone: 'text-orange-400 bg-orange-400/10' },
    { label: 'Falhas Auth', value: countType(events, 'JWT_FAILED') + countType(events, 'JWT_EXPIRED'), icon: KeyRound, tone: 'text-violet-400 bg-violet-400/10' },
    { label: 'Módulos Online', value: `${onlineModules}/${modules.length || 0}`, icon: ShieldCheck, tone: 'text-emerald-400 bg-emerald-400/10' },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {cards.map(card => (
        <div key={card.label} className="bg-[#0A0A0A] border border-[#262626] rounded-lg p-5 min-h-28">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">{card.label}</p>
              <div className="mt-3 flex items-end gap-1">
                <span className="text-3xl font-bold text-white leading-none">{card.value}</span>
                {card.suffix && <span className="text-sm text-neutral-500">{card.suffix}</span>}
              </div>
            </div>
            <div className={`p-3 rounded-lg ${card.tone}`}>
              <card.icon className="w-5 h-5" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
