import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { DEMO_MONTHLY_REVENUE, DEMO_CHANNEL_PERFORMANCE, DEMO_CAMPAIGNS } from '../data/campaigns';
import { TrendingUp, TrendingDown, ToggleLeft, ToggleRight, Database, Link2Off } from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';
import { CURRENCIES } from '../context/CurrencyContext';
import clsx from 'clsx';

function DemoBanner() {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" /> Demo Data
    </span>
  );
}

function EmptyState({ title, desc }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <Database size={32} className="text-slate-700 mb-3" />
      <div className="text-sm font-medium text-slate-500">{title}</div>
      <div className="text-xs text-slate-600 mt-1 max-w-xs">{desc}</div>
    </div>
  );
}

export default function RevenueIntelligence() {
  const { fmt, currency, setCurrency, currencies } = useCurrency();
  const [demoMode, setDemoMode] = useState(false);

  const totalRevenue = DEMO_MONTHLY_REVENUE.reduce((s, m) => s + m.revenue, 0);
  const totalSpend = DEMO_MONTHLY_REVENUE.reduce((s, m) => s + m.adSpend, 0);
  const blendedROAS = (totalRevenue / totalSpend).toFixed(2);
  const totalOrders = DEMO_MONTHLY_REVENUE.reduce((s, m) => s + m.orders, 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <div className="section-label mb-2">Analytics</div>
          <h1 className="font-display text-2xl lg:text-3xl font-800 text-slate-100">
            Revenue <span className="text-gradient-violet">Intelligence</span>
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Currency selector */}
          <select
            value={currency.code}
            onChange={e => setCurrency(e.target.value)}
            className="bg-ink-800 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          >
            {currencies.map(c => (
              <option key={c.code} value={c.code}>{c.symbol} {c.code} — {c.name}</option>
            ))}
          </select>
          {/* Demo toggle */}
          <button
            onClick={() => setDemoMode(v => !v)}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all',
              demoMode ? 'bg-amber-500/15 border-amber-500/30 text-amber-400' : 'bg-white/5 border-white/10 text-slate-500 hover:text-slate-300'
            )}
          >
            {demoMode ? <ToggleRight size={13} /> : <ToggleLeft size={13} />}
            Demo Mode
          </button>
        </div>
      </div>

      {!demoMode ? (
        <>
          {/* Real state — no data connected */}
          <div className="card">
            <div className="flex items-center gap-2 mb-4">
              <Link2Off size={16} className="text-slate-500" />
              <span className="section-label">No sales data connected</span>
            </div>
            <EmptyState
              title="Insufficient historical data"
              desc="Connect your store, payment processor or upload a sales CSV to see revenue analytics. No data will be displayed until a real source is verified."
            />
            <div className="mt-4 flex items-center justify-center">
              <button
                onClick={() => setDemoMode(true)}
                className="text-xs text-violet-400 hover:text-violet-300 transition-colors underline underline-offset-2"
              >
                View demo data to explore what's possible
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {['Total Revenue YTD', 'Total Ad Spend', 'Blended ROAS', 'Total Orders'].map(label => (
              <div key={label} className="card">
                <div className="section-label mb-2">{label}</div>
                <div className="font-display text-2xl font-800 text-slate-700">—</div>
                <div className="text-xs text-slate-700 mt-1">No data connected</div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          {/* Demo KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Revenue YTD', value: fmt(totalRevenue, { compact: true }), color: 'emerald', up: true, trend: '+18%' },
              { label: 'Total Ad Spend', value: fmt(totalSpend, { compact: true }), color: 'rose', up: false, trend: '+4%' },
              { label: 'Blended ROAS', value: `${blendedROAS}×`, color: 'violet', up: true, trend: '+12%' },
              { label: 'Total Orders', value: totalOrders.toLocaleString(), color: 'cyan', up: true, trend: '+22%' },
            ].map(k => (
              <div key={k.label} className="card">
                <div className="section-label mb-2">{k.label}</div>
                <div className={`font-display text-2xl font-800 text-${k.color}-400`}>{k.value}</div>
                <div className="flex items-center gap-2 mt-2">
                  <DemoBanner />
                  <span className={clsx('text-xs font-medium flex items-center gap-0.5', k.up ? 'text-emerald-400' : 'text-rose-400')}>
                    {k.up ? <TrendingUp size={10} /> : <TrendingDown size={10} />} {k.trend}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Area Chart */}
          <div className="card">
            <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
              <div>
                <div className="section-label mb-1">Revenue vs Ad Spend</div>
                <div className="text-slate-300 font-semibold text-sm">Monthly Comparison</div>
              </div>
              <DemoBanner />
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={DEMO_MONTHLY_REVENUE} margin={{ top: 0, right: 0, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="revG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="spendG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={v => fmt(v, { compact: true })} />
                <Tooltip content={({ active, payload, label }) =>
                  active && payload?.length
                    ? <div className="glass rounded-xl px-3 py-2 text-xs space-y-1">
                        <div className="text-slate-400">{label}</div>
                        {payload.map(p => <div key={p.name} style={{ color: p.color }}>{p.name}: {fmt(p.value)}</div>)}
                      </div>
                    : null
                } />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#8b5cf6" strokeWidth={2} fill="url(#revG)" dot={false} />
                <Area type="monotone" dataKey="adSpend" name="Ad Spend" stroke="#f43f5e" strokeWidth={2} fill="url(#spendG)" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Channel + ROAS */}
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <div className="section-label">Channel Performance</div>
                <DemoBanner />
              </div>
              <div className="space-y-2">
                {DEMO_CHANNEL_PERFORMANCE.map((ch) => (
                  <div key={ch.channel} className="flex items-center gap-3 p-3 rounded-xl bg-white/5">
                    <div className="text-sm font-medium text-slate-200 w-20 shrink-0">{ch.channel}</div>
                    <div className="flex-1 space-y-1">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>ROAS: <span className="text-emerald-400 font-semibold">{ch.roas}×</span></span>
                        <span>CTR: <span className="text-cyan-400 font-semibold">{ch.ctr}%</span></span>
                        <span>Rev: <span className="text-violet-400 font-semibold">{fmt(ch.revenue, { compact: true })}</span></span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/5">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-500"
                          style={{ width: `${(ch.revenue / 150000 * 100)}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <div className="section-label">ROAS by Channel</div>
                <DemoBanner />
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={DEMO_CHANNEL_PERFORMANCE} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="channel" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip content={({ active, payload, label }) =>
                    active && payload?.length
                      ? <div className="glass rounded-xl px-3 py-2 text-xs"><div className="text-slate-400">{label}</div><div className="text-violet-400">{payload[0].value}× ROAS</div></div>
                      : null
                  } />
                  <Bar dataKey="roas" fill="#8b5cf6" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Campaign summary */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="section-label">Campaign Breakdown</div>
              <DemoBanner />
            </div>
            <div className="space-y-3">
              {DEMO_CAMPAIGNS.map((c, i) => (
                <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
                  className="card flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${c.coverGradient} shrink-0`} />
                  <div className="flex-1">
                    <div className="font-medium text-slate-200 text-sm">{c.name}</div>
                    <div className="text-xs text-slate-500">{c.channels.join(' · ')}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div><div className="text-xs text-slate-600">Revenue</div><div className="text-sm font-semibold text-emerald-400">{fmt(c.kpis.revenue, { compact: true })}</div></div>
                    <div><div className="text-xs text-slate-600">ROAS</div><div className="text-sm font-semibold text-violet-400">{c.kpis.roas > 0 ? `${c.kpis.roas}×` : '—'}</div></div>
                    <div><div className="text-xs text-slate-600">Spend</div><div className="text-sm font-semibold text-rose-400">{fmt(c.spent, { compact: true })}</div></div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
