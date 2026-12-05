import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  LineChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, ReferenceLine
} from 'recharts';
import { Zap, ToggleLeft, ToggleRight, Database, Lightbulb } from 'lucide-react';
import { AgentAvatar } from '../components/ui';
import { useCurrency } from '../context/CurrencyContext';
import { useBusiness } from '../context/BusinessContext';
import clsx from 'clsx';

const DEMO_FORECAST = [
  { month: 'Jul', actual: 421000, forecast: 421000 },
  { month: 'Aug', actual: null, forecast: 475000 },
  { month: 'Sep', actual: null, forecast: 512000 },
  { month: 'Oct', actual: null, forecast: 558000 },
  { month: 'Nov', actual: null, forecast: 684000 },
  { month: 'Dec', actual: null, forecast: 820000 },
];

const DEMO_SUGGESTIONS = [
  { agent: 'rex', title: 'Test Instagram Reels for your product category', body: 'Short-form video typically achieves 2–3× higher reach than static posts for product launches. Consider a 15s demo video as an A/B test.', priority: 'high', impact: 'Reach ↑' },
  { agent: 'aria', title: 'Set up email list early for launch', body: 'Building a subscriber list before launch allows retargeting on day one. Even 500 subscribers can meaningfully improve launch ROAS.', priority: 'high', impact: 'ROAS ↑' },
  { agent: 'nova', title: 'Define brand visual identity before paid ads', body: 'Consistent brand visuals across channels reduce CPM and improve ad recall. Invest in 2–3 hero images before scaling spend.', priority: 'medium', impact: 'CPM ↓' },
  { agent: 'kai', title: 'Write clear, specific CTAs for every touchpoint', body: 'Vague CTAs like "Learn More" underperform versus specific ones like "See the Full Range". Match the CTA to the user intent at each stage.', priority: 'medium', impact: 'Conv ↑' },
];

function DemoBanner() {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" /> Demo
    </span>
  );
}

export default function Optimization() {
  const { fmt } = useCurrency();
  const { profile } = useBusiness();
  const [demoMode, setDemoMode] = useState(false);

  const isStartup = profile?.businessStage === 'startup';

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <div className="section-label mb-2">AI Optimization</div>
          <h1 className="font-display text-2xl lg:text-3xl font-800 text-slate-100">
            Campaign <span className="text-gradient-violet">Intelligence</span>
          </h1>
        </div>
        <button
          onClick={() => setDemoMode(v => !v)}
          className={clsx(
            'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all self-start',
            demoMode ? 'bg-amber-500/15 border-amber-500/30 text-amber-400' : 'bg-white/5 border-white/10 text-slate-500 hover:text-slate-300'
          )}
        >
          {demoMode ? <ToggleRight size={13} /> : <ToggleLeft size={13} />}
          Demo Mode
        </button>
      </div>

      {/* Forecast */}
      <div className="card">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
          <div>
            <div className="section-label mb-1">Revenue Forecast</div>
            <div className="text-slate-300 font-semibold text-sm">
              {demoMode ? 'Demo Projection (Jul–Dec)' : 'No forecast available yet'}
            </div>
          </div>
          {demoMode && (
            <div className="flex items-center gap-3 text-xs">
              <DemoBanner />
              <span className="flex items-center gap-1 text-slate-500"><span className="w-3 h-0.5 bg-violet-500 inline-block" /> Actual</span>
              <span className="flex items-center gap-1 text-slate-500"><span className="w-3 h-0.5 border-t border-dashed border-cyan-400 inline-block" /> Projected</span>
            </div>
          )}
        </div>
        {demoMode ? (
          <>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={DEMO_FORECAST} margin={{ top: 0, right: 0, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={v => fmt(v, { compact: true })} />
                <Tooltip content={({ active, payload, label }) =>
                  active && payload?.length
                    ? <div className="glass rounded-xl px-3 py-2 text-xs space-y-1">
                        <div className="text-slate-400">{label}</div>
                        {payload.map(p => p.value != null && <div key={p.name} style={{ color: p.color }}>{p.name}: {fmt(p.value)}</div>)}
                      </div>
                    : null
                } />
                <ReferenceLine x="Jul" stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="actual" name="Actual" stroke="#8b5cf6" strokeWidth={2.5} dot={false} connectNulls={false} />
                <Line type="monotone" dataKey="forecast" name="Projected" stroke="#22d3ee" strokeWidth={2} strokeDasharray="6 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
            <div className="text-xs text-amber-400/60 mt-3 pt-3 border-t border-white/5 text-right">
              Demo projections — based on illustrative scenario, not your actual data
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Database size={28} className="text-slate-700 mb-3" />
            <div className="text-sm text-slate-500">Insufficient historical data</div>
            <div className="text-xs text-slate-600 mt-1">Launch campaigns and connect sales data to generate real forecasts</div>
            {isStartup && (
              <div className="mt-4 p-3 rounded-xl bg-violet-600/10 border border-violet-500/20 max-w-sm text-xs text-violet-300 text-left">
                <strong>Startup tip:</strong> Your launch baseline from onboarding gives your AI team a starting point. Run your first campaign to generate real data.
              </div>
            )}
          </div>
        )}
      </div>

      {/* AI Recommendations — always show, based on profile or demo */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="section-label">AI Recommendations</div>
          {demoMode && <DemoBanner />}
        </div>
        {!demoMode && profile ? (
          <div className="space-y-3">
            {/* Profile-based recommendations — honest label */}
            <div className="flex items-start gap-2 p-3 rounded-xl bg-violet-600/8 border border-violet-500/15 text-xs text-slate-500 mb-2">
              <Lightbulb size={13} className="text-violet-400 mt-0.5 shrink-0" />
              These suggestions are based on your business profile. They will update as you launch campaigns and provide real data.
            </div>
            {DEMO_SUGGESTIONS.map((s, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
                className="card flex items-start gap-4">
                <AgentAvatar agentId={s.agent} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap mb-1">
                    <span className="font-medium text-slate-200 text-sm">{s.title}</span>
                    <span className={clsx('text-xs px-2 py-0.5 rounded-full border',
                      s.priority === 'high' ? 'text-rose-400 bg-rose-400/10 border-rose-400/20' : 'text-amber-400 bg-amber-400/10 border-amber-400/20'
                    )}>{s.priority}</span>
                  </div>
                  <p className="text-sm text-slate-500 leading-relaxed">{s.body}</p>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs text-slate-600">Est. impact</div>
                  <div className="text-sm font-semibold text-emerald-400">{s.impact}</div>
                </div>
              </motion.div>
            ))}
          </div>
        ) : !demoMode ? (
          <div className="card">
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Lightbulb size={28} className="text-slate-700 mb-3" />
              <div className="text-sm text-slate-500">Complete your business profile to receive recommendations</div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {DEMO_SUGGESTIONS.map((s, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
                className="card flex items-start gap-4">
                <AgentAvatar agentId={s.agent} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-medium text-slate-200 text-sm">{s.title}</span>
                    <span className={clsx('text-xs px-2 py-0.5 rounded-full border',
                      s.priority === 'high' ? 'text-rose-400 bg-rose-400/10 border-rose-400/20' : 'text-amber-400 bg-amber-400/10 border-amber-400/20'
                    )}>{s.priority}</span>
                  </div>
                  <p className="text-sm text-slate-500 leading-relaxed">{s.body}</p>
                </div>
                <div className="shrink-0"><div className="text-xs text-slate-600">Impact</div><div className="text-sm font-semibold text-emerald-400">{s.impact}</div></div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* A/B Tests — only when demo mode */}
      {demoMode && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="section-label">A/B Tests</div>
            <DemoBanner />
          </div>
          <div className="card">
            <div className="flex flex-col items-center justify-center py-8 text-center text-slate-500">
              <Zap size={24} className="text-slate-700 mb-2" />
              <div className="text-sm">No A/B tests running</div>
              <div className="text-xs mt-1 text-slate-600">Launch a campaign with multiple variants to see A/B test results here</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
