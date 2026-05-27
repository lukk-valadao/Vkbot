import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from 'recharts';

const colors = {
  LOW: '#60a5fa',
  MEDIUM: '#facc15',
  HIGH: '#fb923c',
  CRITICAL: '#f87171',
};

export function SeverityChart({ data }) {
  return (
    <div className="bg-[#0A0A0A] border border-[#262626] rounded-lg p-5 h-full">
      <h2 className="text-lg font-semibold text-white mb-5">Severity Distribution</h2>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <XAxis dataKey="severity" stroke="#9ca3af" fontSize={12} />
            <YAxis stroke="#9ca3af" fontSize={12} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.05)' }}
              contentStyle={{ backgroundColor: '#1a1d24', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {data.map(item => (
                <Cell key={item.severity} fill={colors[item.severity]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
