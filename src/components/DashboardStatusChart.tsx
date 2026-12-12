import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type ChartEntry = { name: string; count: number; color: string };

export default function DashboardStatusChart({ data, mode, total }: { data: ChartEntry[]; mode: 'bars' | 'donut'; total: number }) {
  if (mode === 'donut') {
    return (
      <div className="donut-wrap">
        <ResponsiveContainer width="100%" height={185}>
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={49} outerRadius={72} paddingAngle={4} stroke="var(--surface-solid)" strokeWidth={3} isAnimationActive animationDuration={750}>
              {data.map(entry => <Cell key={entry.name} fill={entry.color} />)}
            </Pie>
            <Tooltip contentStyle={{ background: 'var(--surface-solid)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} />
          </PieChart>
        </ResponsiveContainer>
        <span className="donut-total"><strong>{total}</strong><small>items</small></span>
      </div>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={185}>
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
        <CartesianGrid stroke="var(--chart-grid)" vertical={false} strokeDasharray="3 5" />
        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
        <Tooltip cursor={{ fill: 'var(--chart-hover)' }} contentStyle={{ background: 'var(--surface-solid)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} />
        <Bar dataKey="count" radius={[7, 7, 2, 2]} maxBarSize={40} isAnimationActive animationDuration={750}>
          {data.map(entry => <Cell key={entry.name} fill={entry.color} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
