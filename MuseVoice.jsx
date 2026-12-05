/**
 * MuseVoice — Persistent voice + text interface for the MUSE AI team.
 *
 * Uses the browser's Web Speech API (SpeechRecognition) for STT.
 * Responses from Agnes AI are read aloud via SpeechSynthesis (TTS).
 * Never fakes speech or AI — all states are honest.
 *
 * Permissions required: microphone (requested on first use).
 * Falls back to text-only if SpeechRecognition is not supported.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Square, Send, VolumeX, Volume2, Sparkles, X, MessageCircle, Lightbulb } from 'lucide-react';
import clsx from 'clsx';
import { useBusiness } from '../context/BusinessContext';
import { useAuth } from '../context/AuthContext';
import { addIdea } from '../pages/IdeasLibrary';

// ─── Browser API detection ───────────────────────────────────────────────────
const SpeechRecognition =
  typeof window !== 'undefined' &&
  (window.SpeechRecognition || window.webkitSpeechRecognition);

const hasSpeechSynthesis =
  typeof window !== 'undefined' && 'speechSynthesis' in window;

// ─── Agnes AI via /api/chat (proxied to backend) ─────────────────────────────
// Sends the correct payload shape that /api/chat expects.
async function askAgnes({ userMessage, systemPrompt }) {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agentId: 'muse',
      agentName: 'MUSE',
      agentRole: 'AI Marketing Assistant',
      agentPersonality: 'Friendly, concise, practical — focused on actionable marketing advice',
      userMessage,
      campaignContext: systemPrompt || null,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.reply || '(no response)';
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function MuseVoice() {
  const { profile } = useBusiness();
  const { user } = useAuth();

  // UI state
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [savedIds, setSavedIds] = useState(new Set());

  // Voice state
  const [listening, setListening] = useState(false);
  const [micBlocked, setMicBlocked] = useState(false);
  const [speechSupported] = useState(!!SpeechRecognition);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const recognitionRef = useRef(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  // Auto-scroll to latest message
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150);
  }, [open]);

  // Build system prompt from business profile
  const buildSystemPrompt = useCallback(() => {
    const base = `You are MUSE, a friendly AI marketing assistant for small businesses. Keep responses concise and practical (2-4 sentences for voice, a bit more for complex questions).`;
    if (!profile?.businessName) return base;
    return `${base}

Business context:
- Name: ${profile.businessName}
- Industry: ${profile.industry || 'not specified'}
- Stage: ${profile.businessStage || 'not specified'}
- Location: ${profile.location || 'not specified'}
- Monthly budget: ${profile.monthlyBudget || 'not specified'}
- Goals: ${Array.isArray(profile.goals) ? profile.goals.join(', ') : (profile.goals || 'not specified')}

Tailor your advice to this specific business. Never fabricate metrics or claim integrations are live.`;
  }, [profile]);

  // ── TTS helper ──────────────────────────────────────────────────────────────
  const speak = useCallback((text) => {
    if (!hasSpeechSynthesis || !ttsEnabled) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = 1.0;
    utt.pitch = 1.0;
    utt.onstart = () => setSpeaking(true);
    utt.onend = () => setSpeaking(false);
    utt.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utt);
  }, [ttsEnabled]);

  const stopSpeaking = useCallback(() => {
    if (hasSpeechSynthesis) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  // ── Send message ─────────────────────────────────────────────────────────────
  const send = useCallback(async (content) => {
    const trimmed = (content || text).trim();
    if (!trimmed || loading) return;
    setText('');
    setError(null);

    const userMsg = { role: 'user', content: trimmed };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const reply = await askAgnes({
        userMessage: trimmed,
        systemPrompt: buildSystemPrompt(),
      });
      const assistantMsg = { role: 'assistant', content: reply };
      setMessages(prev => [...prev, assistantMsg]);
      speak(reply);
    } catch (err) {
      const errMsg = err.message.includes('not configured') || err.message.includes('AGNES')
        ? 'Agnes AI is not connected. Check your API key in server/.env.'
        : `Error: ${err.message}`;
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [text, loading, messages, buildSystemPrompt, speak]);

  // ── Speech recognition ────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    if (!SpeechRecognition) return;

    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-IN';

    rec.onstart = () => setListening(true);

    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript || '';
      if (transcript.trim()) {
        send(transcript.trim());
      }
    };

    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'permission-denied') {
        setMicBlocked(true);
      }
      // 'no-speech' is normal — ignore silently
    };

    rec.onend = () => setListening(false);

    try {
      rec.start();
      recognitionRef.current = rec;
    } catch {
      setListening(false);
    }
  }, [send]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  // Stop recognition + TTS when panel closes
  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
    }
  }, [open, stopListening, stopSpeaking]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Floating trigger button */}
      <motion.button
        onClick={() => setOpen(v => !v)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className={clsx(
          'fixed bottom-6 right-6 z-[70] w-14 h-14 rounded-2xl shadow-lg flex items-center justify-center transition-all duration-300',
          open
            ? 'bg-slate-700 text-slate-300'
            : 'bg-gradient-to-br from-violet-600 to-cyan-600 text-white'
        )}
        aria-label={open ? 'Close MUSE Voice' : 'Open MUSE Voice'}
      >
        {open ? <X size={20} /> : <Sparkles size={20} />}
        {/* Pulse ring when speaking */}
        {speaking && !open && (
          <span className="absolute inset-0 rounded-2xl ring-2 ring-violet-400 animate-ping opacity-50 pointer-events-none" />
        )}
      </motion.button>

      {/* Voice panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="fixed bottom-24 right-6 z-[70] w-80 sm:w-96 rounded-2xl glass-strong border border-white/10 flex flex-col overflow-hidden shadow-2xl"
            style={{ maxHeight: 'calc(100vh - 7rem)' }}
          >
            {/* Panel header */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-white/8 shrink-0">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-500 flex items-center justify-center">
                <Sparkles size={13} className="text-white" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-200">MUSE Voice</div>
                <div className="text-xs text-slate-600">
                  {listening ? (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
                      Listening…
                    </span>
                  ) : speaking ? (
                    <span className="text-violet-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse inline-block" />
                      Speaking…
                    </span>
                  ) : loading ? (
                    <span className="text-cyan-400">Thinking…</span>
                  ) : (
                    'Ask anything about your marketing'
                  )}
                </div>
              </div>

              {/* TTS mute toggle */}
              {hasSpeechSynthesis && (
                <button
                  onClick={() => { setTtsEnabled(v => !v); if (speaking) stopSpeaking(); }}
                  className={clsx(
                    'p-1.5 rounded-lg transition-colors',
                    ttsEnabled ? 'text-violet-400 hover:bg-violet-500/10' : 'text-slate-600 hover:bg-white/5'
                  )}
                  title={ttsEnabled ? 'Mute voice responses' : 'Enable voice responses'}
                >
                  {ttsEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
              )}

              {/* Stop speaking */}
              {speaking && (
                <button
                  onClick={stopSpeaking}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 transition-colors"
                  title="Stop speaking"
                >
                  <Square size={14} />
                </button>
              )}
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar min-h-[200px]"
            >
              {messages.length === 0 && !loading && (
                <div className="text-center py-8">
                  <MessageCircle size={24} className="text-slate-700 mx-auto mb-3" />
                  <p className="text-sm text-slate-600">
                    {profile?.businessName
                      ? `Ask me anything about marketing for ${profile.businessName}`
                      : 'Ask me anything about your marketing strategy'}
                  </p>
                  <p className="text-xs text-slate-700 mt-2">
                    {speechSupported ? 'Type or tap the mic to speak' : 'Type your question below'}
                  </p>
                </div>
              )}

              {messages.map((msg, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={clsx(
                    'text-sm rounded-xl px-3 py-2.5 max-w-[85%] group/msg relative',
                    msg.role === 'user'
                      ? 'bg-violet-600/20 text-violet-100 ml-auto'
                      : 'bg-white/5 text-slate-300'
                  )}
                >
                  {msg.content}
                  {/* Save to Ideas button — only on assistant messages */}
                  {msg.role === 'assistant' && user && (
                    <button
                      onClick={() => {
                        if (savedIds.has(i)) return;
                        addIdea(user.id, {
                          title: msg.content.slice(0, 60) + (msg.content.length > 60 ? '…' : ''),
                          content: msg.content,
                          source: 'chat',
                          tags: profile?.industry ? [profile.industry.toLowerCase()] : [],
                        });
                        setSavedIds(prev => new Set([...prev, i]));
                      }}
                      title={savedIds.has(i) ? 'Saved!' : 'Save to Ideas Library'}
                      className={clsx(
                        'absolute -bottom-2 -right-1 opacity-0 group-hover/msg:opacity-100 p-1 rounded-lg transition-all duration-150',
                        savedIds.has(i)
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-white/10 text-slate-400 hover:text-amber-400 hover:bg-amber-500/10'
                      )}
                    >
                      <Lightbulb size={11} />
                    </button>
                  )}
                </motion.div>
              ))}

              {loading && (
                <div className="flex gap-1.5 px-3 py-2.5 bg-white/5 rounded-xl w-fit">
                  {[0, 1, 2].map(i => (
                    <span
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
              )}

              {error && (
                <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                  {error}
                </div>
              )}
            </div>

            {/* Microphone blocked warning */}
            {micBlocked && (
              <div className="px-4 py-2 bg-amber-500/10 border-t border-amber-500/20 text-xs text-amber-400 text-center shrink-0">
                Microphone access denied. Please allow it in your browser settings.
              </div>
            )}

            {/* Input row */}
            <div className="flex items-center gap-2 px-3 py-3 border-t border-white/8 shrink-0">
              {/* Mic button */}
              {speechSupported && (
                <button
                  onClick={listening ? stopListening : startListening}
                  disabled={loading}
                  className={clsx(
                    'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200',
                    listening
                      ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40'
                      : 'bg-white/5 text-slate-500 hover:text-slate-300 hover:bg-white/10',
                    loading && 'opacity-40 pointer-events-none'
                  )}
                  aria-label={listening ? 'Stop listening' : 'Start voice input'}
                >
                  {listening ? <MicOff size={15} /> : <Mic size={15} />}
                </button>
              )}

              <input
                ref={inputRef}
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
                placeholder="Ask MUSE…"
                className="flex-1 bg-white/5 border border-white/8 rounded-xl px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-violet-500/50 focus:bg-white/8 transition-colors"
                disabled={loading}
              />

              <button
                onClick={() => send()}
                disabled={!text.trim() || loading}
                className={clsx(
                  'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200',
                  text.trim() && !loading
                    ? 'bg-violet-600 text-white hover:bg-violet-500'
                    : 'bg-white/5 text-slate-600 pointer-events-none'
                )}
                aria-label="Send message"
              >
                <Send size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
