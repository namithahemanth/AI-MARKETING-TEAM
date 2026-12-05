import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, XCircle, DollarSign, History, ShieldCheck, ClipboardList } from 'lucide-react';
import { AgentAvatar, StatusBadge } from '../components/ui';
import { useCurrency } from '../context/CurrencyContext';
import { useBusiness } from '../context/BusinessContext';
import clsx from 'clsx';

export default function ControlCentre() {
  const { fmt } = useCurrency();
  const { profile } = useBusiness();
  const [queue, setQueue] = useState([]);         // real queue — starts empty
  const [history, setHistory] = useState([]);     // real history — starts empty

  const approve = (id) => {
    const item = queue.find(q => q.id === id);
    setQueue(q => q.filter(x => x.id !== id));
    setHistory(h => [{ ...item, action: 'approved', date: 'Just now', by: 'You' }, ...h]);
  };

  const reject = (id) => {
    const item = queue.find(q => q.id === id);
    setQueue(q => q.filter(x => x.id !== id));
    setHistory(h => [{ ...item, action: 'rejected', date: 'Just now', by: 'You' }, ...h]);
  };

  const budgetRange = profile?.budgetRange;
  const budgetLabel = {
    under_500: '< ₹40,000/mo',
    '500_2000': '₹40k–₹1.6L/mo',
    '2000_5000': '₹1.6L–₹4.2L/mo',
    '5000_15000': '₹4.2L–₹12.5L/mo',
    over_15000: '₹12.5L+/mo',
  }[budgetRange] || 'Not set';

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      <div>
        <div className="section-label mb-2">Owner Dashboard</div>
        <h1 className="font-display text-2xl lg:text-3xl font-800 text-slate-100">
          Control <span className="text-gradient-violet">Centre</span>
        </h1>
      </div>

      {/* Budget overview — from business profile, not fake campaign data */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card">
          <DollarSign size={16} className="text-violet-400 mb-3" />
          <div className="font-display text-lg font-800 text-violet-400">{budgetLabel}</div>
          <div className="text-xs text-slate-500 mt-1">Monthly marketing budget</div>
          {!budgetRange && <div className="text-xs text-amber-400/70 mt-1">Set during onboarding</div>}
        </div>
        <div className="card">
          <ShieldCheck size={16} className="text-slate-500 mb-3" />
          <div className="font-display text-lg font-800 text-slate-600">—</div>
          <div className="text-xs text-slate-600 mt-1">Total spent to date</div>
          <div className="text-xs text-slate-700 mt-0.5">No campaigns launched</div>
        </div>
        <div className="card">
          <CheckCircle2 size={16} className="text-slate-500 mb-3" />
          <div className="font-display text-lg font-800 text-slate-600">—</div>
          <div className="text-xs text-slate-600 mt-1">Remaining budget</div>
          <div className="text-xs text-slate-700 mt-0.5">No campaigns launched</div>
        </div>
      </div>

      {/* Approval Queue */}
      <div>
        <div className="flex items-center gap-3 mb-4">
          <div className="section-label">Approval Queue</div>
          {queue.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-semibold">{queue.length}</span>
          )}
        </div>

        <AnimatePresence>
          {queue.length === 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="card text-center py-12">
              <CheckCircle2 size={28} className="text-slate-700 mx-auto mb-3" />
              <div className="text-sm text-slate-500">No pending approvals</div>
              <div className="text-xs text-slate-600 mt-1">Items submitted by your AI team will appear here</div>
            </motion.div>
          )}

          {queue.map((item) => (
            <motion.div key={item.id} layout
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 100, height: 0, marginBottom: 0 }}
              transition={{ duration: 0.3 }} className="card mb-4">
              <div className="flex items-start gap-4">
                <AgentAvatar agentId={item.agentId} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap mb-1">
                    <span className="font-medium text-slate-200">{item.title}</span>
                    <StatusBadge status={item.priority} />
                  </div>
                  <div className="text-xs text-slate-500 mb-2">
                    {item.type} · Submitted by {item.submittedBy} · {item.submittedAt}
                  </div>
                  <p className="text-sm text-slate-400 leading-relaxed mb-3">{item.description}</p>
                  {item.budget > 0 && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-1">
                      <DollarSign size={11} /> Budget: {fmt(item.budget)}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex gap-3 mt-4 pt-4 border-t border-white/5">
                <button onClick={() => reject(item.id)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-rose-400 border border-rose-500/20 hover:bg-rose-500/10 transition-colors">
                  <XCircle size={14} /> Reject
                </button>
                <button onClick={() => approve(item.id)}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors">
                  <CheckCircle2 size={14} /> Approve
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Execution History */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <History size={14} className="text-slate-500" />
          <div className="section-label">Execution History</div>
        </div>
        {history.length === 0 ? (
          <div className="card text-center py-10">
            <ClipboardList size={28} className="text-slate-700 mx-auto mb-3" />
            <div className="text-sm text-slate-500">No history yet</div>
            <div className="text-xs text-slate-600 mt-1">Approved and rejected items will appear here</div>
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((item, i) => (
              <motion.div key={item.id + i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }}
                className="card flex items-center gap-4">
                <div className={clsx('w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                  item.action === 'approved' ? 'bg-emerald-500/10' : 'bg-rose-500/10')}>
                  {item.action === 'approved'
                    ? <CheckCircle2 size={14} className="text-emerald-400" />
                    : <XCircle size={14} className="text-rose-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-200 truncate">{item.title}</div>
                  <div className="text-xs text-slate-500">{item.type} · {item.date} · by {item.by}</div>
                </div>
                {item.budget > 0 && (
                  <div className="text-xs text-slate-500">{fmt(item.budget)}</div>
                )}
                <div className={clsx('text-xs font-medium px-2 py-0.5 rounded-full border',
                  item.action === 'approved'
                    ? 'text-emerald-400 border-emerald-500/20 bg-emerald-500/10'
                    : 'text-rose-400 border-rose-500/20 bg-rose-500/10')}>
                  {item.action}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
