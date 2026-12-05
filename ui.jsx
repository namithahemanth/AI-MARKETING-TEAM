import clsx from 'clsx';
import { AGENTS, AGENT_STATUS } from '../data/agents';

const AVATAR_COLORS = {
  violet: 'from-violet-600 to-violet-900',
  rose: 'from-rose-600 to-rose-900',
  cyan: 'from-cyan-600 to-cyan-900',
  amber: 'from-amber-500 to-amber-800',
  emerald: 'from-emerald-600 to-emerald-900',
};

export function AgentAvatar({ agentId, size = 'md', showStatus = true }) {
  const agent = AGENTS.find(a => a.id === agentId);
  if (!agent) return null;
  const sz = { sm: 'w-7 h-7 text-xs', md: 'w-9 h-9 text-sm', lg: 'w-12 h-12 text-base' }[size];
  const statusColor = {
    active: 'bg-emerald-400',
    idle: 'bg-amber-400',
    reviewing: 'bg-cyan-400',
    paused: 'bg-slate-500',
  }[agent.status];

  return (
    <div className="relative inline-block">
      <div className={clsx('rounded-full bg-gradient-to-br flex items-center justify-center font-bold text-white', sz, AVATAR_COLORS[agent.accent])}>
        {agent.avatar}
      </div>
      {showStatus && (
        <div className={clsx('absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-ink-900', statusColor)} />
      )}
    </div>
  );
}

export function AgentBadge({ agentId }) {
  const agent = AGENTS.find(a => a.id === agentId);
  if (!agent) return null;
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border"
      style={{ color: agent.color, borderColor: `${agent.color}30`, backgroundColor: `${agent.color}15` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: agent.color }} />
      {agent.name}
    </span>
  );
}

export function StatusBadge({ status }) {
  const config = {
    active: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
    pending: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
    completed: 'text-slate-400 bg-slate-400/10 border-slate-400/20',
    approved: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
    revision: 'text-rose-400 bg-rose-400/10 border-rose-400/20',
    high: 'text-rose-400 bg-rose-400/10 border-rose-400/20',
    medium: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
    low: 'text-slate-400 bg-slate-400/10 border-slate-400/20',
  }[status] || 'text-slate-400 bg-slate-400/10 border-slate-400/20';

  const labels = {
    active: 'Active',
    pending: 'Pending',
    completed: 'Completed',
    approved: 'Approved',
    revision: 'Needs Revision',
    high: 'High Priority',
    medium: 'Medium',
    low: 'Low',
  };

  return (
    <span className={clsx('inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border', config)}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {labels[status] || status}
    </span>
  );
}

export function MetricCard({ label, value, sub, trend, color = 'violet' }) {
  const colors = {
    violet: 'text-violet-400',
    rose: 'text-rose-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    cyan: 'text-cyan-400',
  };
  const trendPositive = trend > 0;
  return (
    <div className="card">
      <div className="section-label mb-2">{label}</div>
      <div className={clsx('font-display text-3xl font-800 leading-none', colors[color])}>{value}</div>
      {(sub || trend !== undefined) && (
        <div className="flex items-center gap-2 mt-2">
          {sub && <span className="text-xs text-slate-500">{sub}</span>}
          {trend !== undefined && (
            <span className={clsx('text-xs font-medium', trendPositive ? 'text-emerald-400' : 'text-rose-400')}>
              {trendPositive ? '↑' : '↓'} {Math.abs(trend)}%
            </span>
          )}
        </div>
      )}
    </div>
  );
}
