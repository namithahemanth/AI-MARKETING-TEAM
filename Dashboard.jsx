import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Zap, TrendingUp, Users, CheckCircle2, Clock,
  Database, BarChart2, ToggleLeft, ToggleRight, Lightbulb
} from 'lucide-react';
import { AGENTS } from '../data/agents';
import { DEMO_CAMPAIGNS, DEMO_MONTHLY_REVENUE } from '../data/campaigns';
import { AgentAvatar, StatusBadge } from '../components/ui';
import { useBusiness } from '../context/BusinessContext';
import { useCurrency } from '../context/CurrencyContext';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer
} from 'recharts';
import clsx from 'clsx';

const stagger = { visible: { transition: { staggerChildren: 0.07 } } };
const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

function DemoBanner() {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
      DEMO MODE — sample data, not your business
    </div>
  );
}

function EmptySpotlight({ businessName }) {
  return (
    <div className="relative overflow-hidden rounded-3xl min-h-[220px] flex flex-col items-center justify-center p-8 border border-white/8 bg-white/2">
      <div className="absolute inset-0 bg-gradient-to-br from-violet-900/20 to-ink-950" />
      <div className="relative z-10 text-center max-w-md">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-violet-600/15 border border-violet-500/20 flex items-center justify-center">
          <Zap size={28} className="text-violet-400" />
        </div>
        <h2 className="font-display text-xl font-800 text-slate-200 mb-2">No campaigns yet</h2>
        <p className="text-sm text-slate-500 mb-5">
          {businessName
            ? `Start your first campaign for ${businessName}`
            : 'Create your first campaign to see it spotlighted here'}
        </p>
        <Link to="/campaigns/new" className="btn-primary mx-auto w-fit">
          <Zap size={14} /> Create First Campaign
        </Link>
      </div>
    </div>
  );
}

function DemoSpotlight({ campaign, fmt }) {
  return (
    <div className="relative overflow-hidden rounded-3xl min-h-[260px] flex flex-col justify-end p-6 sm:p-8">
      <div className={`absolute inset-0 bg-gradient-to-br ${campaign.coverGradient}`} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
      <div className="absolute top-4 left-4 z-20">
        <DemoBanner />
      </div>
      <div className="relative z-10">
        <div className="flex items-start justify-between gap-4 mb-3 flex-wrap">
          <div>
            <div className="section-label text-white/50 mb-1">Demo Campaign Spotlight</div>
            <h2 className="font-display text-xl lg:text-2xl font-800 text-white">{campaign.name}</h2>
            <p className="text-sm text-white/50 mt-1 max-w-lg">{campaign.brief}</p>
          </div>
          <StatusBadge status={campaign.status} />
        </div>
        <div className="flex flex-wrap gap-4 mt-3 text-sm">
          <div><div className="text-white/40 text-xs mb-0.5">Revenue</div><div className="font-700 text-white">{fmt(campaign.kpis.revenue, { compact: true })}</div></div>
          <div><div className="text-white/40 text-xs mb-0.5">ROAS</div><div className="font-700 text-white">{campaign.kpis.roas}×</div></div>
          <div><div className="text-white/40 text-xs mb-0.5">Conversions</div><div className="font-700 text-white">{campaign.kpis.conversions.toLocaleString()}</div></div>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { profile } = useBusiness();
  const { fmt } = useCurrency();
  const [demoMode, setDemoMode] = useState(false);

  const businessName = profile?.businessName || 'Your Business';
  const activeAgents = AGENTS.filter(a => a.status === 'active').length;

  // Get today greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const demoRevTotal = DEMO_MONTHLY_REVENUE.reduce((s, m) => s + m.revenue, 0);
  const demoSpendTotal = DEMO_MONTHLY_REVENUE.reduce((s, m) => s + m.adSpend, 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div>
          <div className="section-label mb-1">{greeting}</div>
          <h1 className="font-display text-2xl lg:text-3xl font-800 text-slate-100">
            {businessName}, <span className="text-gradient-violet">Let's build.</span>
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Demo mode toggle */}
          <button
            onClick={() => setDemoMode(v => !v)}
            className={clsx(
              'flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-200',
              demoMode
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                : 'bg-white/5 border-white/10 text-slate-500 hover:text-slate-300'
            )}
          >
            {demoMode ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
            Demo Mode
          </button>
          <Link to="/campaigns/new" className="btn-primary">
            <Zap size={14} /> New Campaign
          </Link>
        </div>
      </motion.div>

      {/* Campaign spotlight */}
      <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}>
        {demoMode
          ? <DemoSpotlight campaign={DEMO_CAMPAIGNS[0]} fmt={fmt} />
          : <EmptySpotlight businessName={businessName} />}
      </motion.div>

      {/* Metric cards */}
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {demoMode ? (
          <>
            <motion.div variants={fadeUp} className="card">
              <div className="section-label mb-2">Revenue YTD</div>
              <div className="font-display text-2xl font-800 text-emerald-400">{fmt(demoRevTotal, { compact: true })}</div>
              <div className="text-xs text-amber-400/70 mt-1">Demo data</div>
            </motion.div>
            <motion.div variants={fadeUp} className="card">
              <div className="section-label mb-2">Ad Spend YTD</div>
              <div className="font-display text-2xl font-800 text-rose-400">{fmt(demoSpendTotal, { compact: true })}</div>
              <div className="text-xs text-amber-400/70 mt-1">Demo data</div>
            </motion.div>
            <motion.div variants={fadeUp} className="card">
              <div className="section-label mb-2">Blended ROAS</div>
              <div className="font-display text-2xl font-800 text-violet-400">8.1×</div>
              <div className="text-xs text-amber-400/70 mt-1">Demo data</div>
            </motion.div>
            <motion.div variants={fadeUp} className="card">
              <div className="section-label mb-2">Active Agents</div>
              <div className="font-display text-2xl font-800 text-cyan-400">{activeAgents}</div>
              <div className="text-xs text-slate-500 mt-1">of {AGENTS.length} total</div>
            </motion.div>
          </>
        ) : (
          <>
            <EmptyMetric label="Revenue" icon={<TrendingUp size={16} />} />
            <EmptyMetric label="Ad Spend" icon={<BarChart2 size={16} />} />
            <EmptyMetric label="ROAS" icon={<Database size={16} />} />
            <motion.div variants={fadeUp} className="card">
              <div className="section-label mb-2">Active Agents</div>
              <div className="font-display text-2xl font-800 text-cyan-400">{activeAgents}</div>
              <div className="text-xs text-slate-500 mt-1">of {AGENTS.length} ready</div>
            </motion.div>
          </>
        )}
      </motion.div>

      {/* Chart + Agent Activity */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Revenue chart or empty */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="lg:col-span-2 card"
        >
          <div className="flex items-center justify-between mb-5">
            <div>
              <div className="section-label mb-1">Revenue Trend</div>
              <div className="text-slate-300 font-semibold text-sm">Monthly Performance</div>
            </div>
            {demoMode && <DemoBanner />}
          </div>
          {demoMode ? (
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={DEMO_MONTHLY_REVENUE} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={v => fmt(v, { compact: true })} />
                <Tooltip content={({ active, payload, label }) =>
                  active && payload?.length
                    ? <div className="glass rounded-xl px-3 py-2 text-xs"><div className="text-slate-400">{label}</div><div className="text-emerald-400">{fmt(payload[0]?.value)}</div></div>
                    : null
                } />
                <Area type="monotone" dataKey="revenue" stroke="#8b5cf6" strokeWidth={2} fill="url(#revGrad)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <BarChart2 size={32} className="text-slate-700 mb-3" />
              <div className="text-sm text-slate-500">No sales data connected</div>
              <div className="text-xs text-slate-600 mt-1">Connect your store or upload a sales report to see trends</div>
              <button
                onClick={() => setDemoMode(true)}
                className="mt-4 text-xs text-violet-400 hover:text-violet-300 transition-colors underline underline-offset-2"
              >
                View demo data instead
              </button>
            </div>
          )}
        </motion.div>

        {/* Agent Activity */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="card flex flex-col"
        >
          <div className="section-label mb-4">Agent Activity</div>
          <div className="space-y-3 flex-1">
            {AGENTS.slice(0, 5).map((agent) => (
              <div key={agent.id} className="flex items-start gap-3">
                <AgentAvatar agentId={agent.id} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-200">{agent.name}</span>
                    <span className="text-xs text-slate-600">● {agent.role.split(' ')[0]}</span>
                  </div>
                  <p className="text-xs text-slate-600 truncate mt-0.5">Awaiting campaign brief</p>
                </div>
              </div>
            ))}
          </div>
          <Link to="/team" className="flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 mt-4 transition-colors">
            View all agents →
          </Link>
        </motion.div>
      </div>

      {/* Quick actions — real counts only */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {[
          { label: 'Approvals pending', value: '0', icon: CheckCircle2, color: 'text-slate-400', to: '/control', bg: 'from-slate-900/30 to-slate-950/50' },
          { label: 'Scheduled events', value: '0', icon: Clock, color: 'text-slate-400', to: '/schedule', bg: 'from-slate-900/30 to-slate-950/50' },
          { label: 'Campaigns launched', value: '0', icon: TrendingUp, color: 'text-slate-400', to: '/revenue', bg: 'from-slate-900/30 to-slate-950/50' },
          { label: 'Team specialists', value: AGENTS.length, icon: Users, color: 'text-violet-400', to: '/team', bg: 'from-violet-900/20 to-violet-950/40' },
        ].map((item) => (
          <Link key={item.label} to={item.to}
            className={`card bg-gradient-to-br ${item.bg} hover:scale-[1.02] transition-transform duration-200`}
          >
            <item.icon size={18} className={`${item.color} mb-3`} />
            <div className={`font-display text-2xl font-800 ${item.color}`}>{item.value}</div>
            <div className="text-xs text-slate-600 mt-1">{item.label}</div>
          </Link>
        ))}
      </motion.div>

      {/* Ideas prompt */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="card flex items-center gap-4 cursor-pointer hover:bg-white/5 transition-colors"
        onClick={() => document.getElementById('muse-voice-btn')?.click()}
      >
        <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/20 flex items-center justify-center shrink-0">
          <Lightbulb size={18} className="text-violet-400" />
        </div>
        <div>
          <div className="text-sm font-medium text-slate-200">Got a campaign idea?</div>
          <div className="text-xs text-slate-500">Talk to MUSE or type your idea — it'll be saved to your Idea Library</div>
        </div>
        <div className="ml-auto text-xs text-violet-400 shrink-0">Open MUSE →</div>
      </motion.div>
    </div>
  );
}

function EmptyMetric({ label, icon }) {
  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0, transition: { duration: 0.4 } } }}
      className="card"
    >
      <div className="section-label mb-2">{label}</div>
      <div className="font-display text-2xl font-800 text-slate-700">—</div>
      <div className="text-xs text-slate-700 mt-1">No data connected</div>
    </motion.div>
  );
}
