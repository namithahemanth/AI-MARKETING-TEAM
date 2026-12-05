import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, ChevronRight, Info } from 'lucide-react';
import { AGENTS } from '../data/agents';
import { AgentAvatar, StatusBadge } from '../components/ui';
import CampaignAssistant from '../components/CampaignAssistant';
import { useBusiness } from '../context/BusinessContext';
import clsx from 'clsx';

export default function TeamWorkspace() {
  const [selectedAgent, setSelectedAgent] = useState(null);
  const { profile } = useBusiness();
  const agent = selectedAgent ? AGENTS.find(a => a.id === selectedAgent) : null;
  const activeAgentId = selectedAgent || 'sage';

  // Build live campaign context from the real business profile — never hardcoded
  const liveCampaignContext = profile
    ? [
        `Business: ${profile.businessName || 'Unknown'} (${profile.industry || 'unknown industry'}, ${profile.businessStage || 'unknown stage'})`,
        profile.description ? `Description: ${profile.description}` : null,
        profile.targetMarket ? `Target market: ${profile.targetMarket}` : null,
        profile.productsServices ? `Products/services: ${profile.productsServices}` : null,
        profile.budgetRange ? `Marketing budget range: ${profile.budgetRange}` : null,
        (profile.primaryGoals || []).length ? `Goals: ${profile.primaryGoals.join(', ')}` : null,
        profile.location?.city ? `Location: ${[profile.location.city, profile.location.country].filter(Boolean).join(', ')}` : null,
      ].filter(Boolean).join('\n')
    : null;

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div>
        <div className="section-label mb-2">AI Marketing Team</div>
        <h1 className="font-display text-3xl lg:text-4xl font-800 text-slate-100">
          Your <span className="text-gradient-violet">Seven Specialists</span>
        </h1>
        <p className="text-slate-500 mt-2 text-sm max-w-lg">
          Each agent has a distinct role, expertise and personality. They collaborate autonomously on your campaigns.
        </p>
      </div>

      {/* Agent cards grid */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {AGENTS.map((agent, i) => (
          <motion.div
            key={agent.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            onClick={() => setSelectedAgent(agent.id === selectedAgent ? null : agent.id)}
            className={clsx(
              'card cursor-pointer hover:scale-[1.01] transition-all duration-200 relative overflow-hidden group',
              selectedAgent === agent.id && 'ring-2 ring-offset-1 ring-offset-ink-900'
            )}
            style={selectedAgent === agent.id ? { ringColor: agent.color } : {}}
          >
            {/* Glow */}
            <div
              className="absolute -top-8 -right-8 w-32 h-32 rounded-full blur-2xl opacity-0 group-hover:opacity-20 transition-opacity duration-500"
              style={{ background: agent.color }}
            />

            {/* Top row */}
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <AgentAvatar agentId={agent.id} size="lg" />
                <div>
                  <div className="font-display font-700 text-slate-100 text-lg leading-none">{agent.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{agent.role}</div>
                </div>
              </div>
              <StatusBadge status={agent.status} />
            </div>

            {/* Specialty */}
            <p className="text-xs text-slate-500 leading-relaxed mb-4">{agent.specialty}</p>

            {/* Personality chip */}
            <div className="text-xs text-slate-400 italic mb-4 border-l-2 pl-3" style={{ borderColor: `${agent.color}60` }}>
              "{agent.personality}"
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-white/5">
              <div>
                <div className="text-xs text-slate-500">Model</div>
                <div className="text-xs text-slate-400">{agent.model}</div>
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-1">
                Chat <ChevronRight size={12} />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Agent detail panel */}
      <AnimatePresence>
        {agent && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="card relative overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-gradient-to-br" style={{ background: `linear-gradient(135deg, ${agent.color}30, transparent)` }} />
              <div className="relative z-10">
                <div className="flex items-center gap-4 mb-6">
                  <AgentAvatar agentId={agent.id} size="lg" />
                  <div>
                    <h2 className="font-display text-2xl font-700 text-slate-100">{agent.name} — {agent.role}</h2>
                    <p className="text-sm text-slate-500 mt-1">{agent.currentTask}</p>
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="glass rounded-xl p-4">
                    <div className="section-label mb-2">Specialty</div>
                    <p className="text-sm text-slate-300">{agent.specialty}</p>
                  </div>
                  <div className="glass rounded-xl p-4">
                    <div className="section-label mb-2">Personality</div>
                    <p className="text-sm text-slate-300 italic">{agent.personality}</p>
                  </div>
                  <div className="glass rounded-xl p-4">
                    <div className="section-label mb-2">Model</div>
                    <div className="text-sm font-semibold text-slate-300">{agent.model}</div>
                    <div className="text-xs text-slate-500 mt-1">Powered by Agnes AI</div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Campaign Assistant — live Agnes AI integration */}
      <div>
        <div className="section-label mb-1">Campaign Assistant</div>
        <p className="text-xs text-slate-600 mb-4">
          Chat live with any specialist · Powered by Agnes AI · Context is drawn from your real business profile
        </p>
        <div className="grid lg:grid-cols-2 gap-5">
          <CampaignAssistant
            agentId={activeAgentId}
            campaignContext={liveCampaignContext}
          />
          <CampaignAssistant
            agentId={activeAgentId === 'rex' ? 'aria' : 'rex'}
            campaignContext={liveCampaignContext}
          />
        </div>
      </div>

      {/* Agent collaboration note — replaces fabricated feed */}
      <div className="card flex items-start gap-3 bg-white/3">
        <Info size={16} className="text-slate-600 mt-0.5 shrink-0" />
        <div className="text-xs text-slate-600 leading-relaxed">
          <strong className="text-slate-500">Agent collaboration</strong> — Each specialist uses your business profile as shared context.
          Autonomous cross-agent orchestration is not yet implemented; use the chat panels above to direct each specialist individually.
        </div>
      </div>
    </div>
  );
}
