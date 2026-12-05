import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Loader2, AlertTriangle, MessageSquare, X, ChevronDown } from 'lucide-react';
import { AGENTS } from '../data/agents';
import { AgentAvatar } from './ui';
import { useBusiness } from '../context/BusinessContext';
import clsx from 'clsx';

/**
 * CampaignAssistant
 *
 * Sends messages to POST /api/chat (Express backend) which proxies securely
 * to Agnes AI. The API key never leaves the server.
 *
 * Props:
 *   agentId         — which MUSE agent persona to use (defaults to 'sage')
 *   campaignContext — optional extra context string (merged with business profile)
 *   className       — extra wrapper classes
 */
export default function CampaignAssistant({ agentId = 'sage', campaignContext, className }) {
  // Pull in the confirmed business profile so agents get real context
  const { profile } = useBusiness();
  const agent = AGENTS.find(a => a.id === agentId) || AGENTS[2]; // fallback to sage

  const [messages, setMessages] = useState([]); // { role: 'user'|'assistant', content: string }
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [serverStatus, setServerStatus] = useState(null); // null | { ok, agnesConfigured }
  const [collapsed, setCollapsed] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  // Check server health once on mount
  useEffect(() => {
    fetch('/api/health')
      .then(r => r.json())
      .then(data => setServerStatus(data))
      .catch(() => setServerStatus({ ok: false, agnesConfigured: false }));
  }, []);

  // Auto-scroll to latest message
  useEffect(() => {
    if (!collapsed) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, collapsed]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;

    setError(null);
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setLoading(true);

    try {
      // Build rich context from the confirmed business profile + any extra context passed as prop
      const profileContext = profile
        ? [
            `Business: ${profile.businessName || 'Unknown'} (${profile.industry || 'unknown industry'}, ${profile.businessStage || 'unknown stage'})`,
            profile.description ? `Description: ${profile.description}` : null,
            profile.targetMarket ? `Target market: ${profile.targetMarket}` : null,
            profile.productsServices ? `Products/services: ${profile.productsServices}` : null,
            profile.budgetRange ? `Marketing budget: ${profile.budgetRange}` : null,
            (profile.primaryGoals || []).length ? `Goals: ${profile.primaryGoals.join(', ')}` : null,
            profile.location?.city ? `Location: ${[profile.location.city, profile.location.country].filter(Boolean).join(', ')}` : null,
            profile.analysis?.analysisStatus === 'complete' ? '(Profile confirmed via Agnes AI analysis)' : '(Profile from manual entry)',
          ].filter(Boolean).join('\n')
        : null;

      const fullContext = [profileContext, campaignContext].filter(Boolean).join('\n\n') || null;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: agent.id,
          agentName: agent.name,
          agentRole: agent.role,
          agentPersonality: agent.personality,
          userMessage: text,
          campaignContext: fullContext,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        // Surface the real error from the server — no fabrication
        setError(data.error || `Server returned HTTP ${res.status}`);
        return;
      }

      setMessages(prev => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      setError(`Could not reach the backend server. Is it running? (${err.message})`);
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const clearChat = () => {
    setMessages([]);
    setError(null);
    inputRef.current?.focus();
  };

  // Render the server/key status banner
  const renderStatusBanner = () => {
    if (serverStatus === null) return null; // still checking

    if (!serverStatus.ok) {
      return (
        <div className="flex items-start gap-2 px-4 py-3 bg-rose-500/10 border-b border-rose-500/20 text-rose-400 text-xs">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          <span>Backend server is not reachable. Run <code className="font-mono bg-white/10 px-1 rounded">npm run dev:server</code> in a separate terminal.</span>
        </div>
      );
    }

    if (!serverStatus.agnesConfigured) {
      return (
        <div className="flex items-start gap-2 px-4 py-3 bg-amber-500/10 border-b border-amber-500/20 text-amber-400 text-xs">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          <span>
            <strong>AGNES_API_KEY not set.</strong> Create <code className="font-mono bg-white/10 px-1 rounded">server/.env</code> with your key, then restart the backend.
          </span>
        </div>
      );
    }

    return null; // all good — no banner needed
  };

  return (
    <div className={clsx('flex flex-col rounded-2xl overflow-hidden glass border border-white/8', className)}>
      {/* Header */}
      <button
        onClick={() => setCollapsed(c => !c)}
        className="flex items-center gap-3 px-4 py-3.5 border-b border-white/5 hover:bg-white/3 transition-colors w-full text-left"
      >
        <AgentAvatar agentId={agent.id} size="sm" />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-slate-200">{agent.name}</div>
          <div className="text-xs text-slate-500">{agent.role} · Campaign Assistant</div>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && !collapsed && (
            <button
              onClick={e => { e.stopPropagation(); clearChat(); }}
              className="text-slate-600 hover:text-slate-400 transition-colors p-1"
              title="Clear chat"
            >
              <X size={13} />
            </button>
          )}
          <ChevronDown
            size={16}
            className={clsx('text-slate-500 transition-transform duration-200', collapsed && '-rotate-90')}
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden flex flex-col"
          >
            {/* Status banners */}
            {renderStatusBanner()}

            {/* Message list */}
            <div className="flex-1 overflow-y-auto max-h-80 p-4 space-y-3 no-scrollbar">
              {messages.length === 0 && !loading && (
                <div className="text-center py-6">
                  <MessageSquare size={24} className="text-slate-700 mx-auto mb-2" />
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Ask {agent.name} anything about your campaign.
                    <br />Responses come live from Agnes AI.
                  </p>
                </div>
              )}

              {messages.map((msg, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={clsx(
                    'flex gap-2',
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  )}
                >
                  {msg.role === 'assistant' && (
                    <AgentAvatar agentId={agent.id} size="sm" showStatus={false} />
                  )}
                  <div
                    className={clsx(
                      'max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                      msg.role === 'user'
                        ? 'bg-violet-600/25 text-slate-200 border border-violet-500/20 rounded-tr-sm'
                        : 'bg-white/5 text-slate-300 border border-white/5 rounded-tl-sm'
                    )}
                  >
                    {msg.content}
                  </div>
                </motion.div>
              ))}

              {/* Loading indicator */}
              {loading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex gap-2 items-center"
                >
                  <AgentAvatar agentId={agent.id} size="sm" showStatus={false} />
                  <div className="bg-white/5 border border-white/5 rounded-2xl rounded-tl-sm px-4 py-2.5 flex items-center gap-2">
                    <Loader2 size={13} className="text-slate-400 animate-spin" />
                    <span className="text-xs text-slate-500">{agent.name} is thinking…</span>
                  </div>
                </motion.div>
              )}

              {/* Error state */}
              {error && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20"
                >
                  <AlertTriangle size={14} className="text-rose-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-rose-400 leading-relaxed">{error}</p>
                </motion.div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Input row */}
            <div className="p-3 border-t border-white/5">
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKey}
                  disabled={loading || serverStatus?.ok === false}
                  rows={1}
                  placeholder={
                    serverStatus?.ok === false
                      ? 'Backend offline…'
                      : !serverStatus?.agnesConfigured
                      ? 'Add AGNES_API_KEY to server/.env…'
                      : `Ask ${agent.name}…`
                  }
                  className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-violet-500/40 resize-none disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ minHeight: '40px', maxHeight: '120px' }}
                />
                <button
                  onClick={send}
                  disabled={!input.trim() || loading || serverStatus?.ok === false}
                  className="p-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors shrink-0"
                  title="Send (Enter)"
                >
                  {loading
                    ? <Loader2 size={15} className="animate-spin" />
                    : <Send size={15} />
                  }
                </button>
              </div>
              <div className="flex items-center justify-between mt-1.5 px-1">
                <span className="text-xs text-slate-700">Enter to send · Shift+Enter for new line</span>
                <span className="text-xs text-slate-700">Agnes AI · {serverStatus?.model || DEFAULT_MODEL}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const DEFAULT_MODEL = 'agnes-2.5-flash';
