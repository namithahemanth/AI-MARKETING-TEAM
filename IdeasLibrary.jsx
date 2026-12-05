/**
 * Ideas Library — P5
 * Saved marketing ideas from MUSE conversations.
 * Stored in localStorage under `muse_ideas_${userId}_v1`.
 * Searchable, editable, deletable.
 */

import { useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lightbulb, Search, Trash2, Edit3, CheckCircle2, Plus, BookOpen, X, Save } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '../context/AuthContext';

// ─── Storage helpers ──────────────────────────────────────────────────────────
function ideasKey(userId) {
  return `muse_ideas_${userId}_v1`;
}

export function loadIdeas(userId) {
  try {
    return JSON.parse(localStorage.getItem(ideasKey(userId)) || '[]');
  } catch {
    return [];
  }
}

export function saveIdeas(userId, ideas) {
  localStorage.setItem(ideasKey(userId), JSON.stringify(ideas));
}

export function addIdea(userId, idea) {
  const ideas = loadIdeas(userId);
  const entry = {
    id: `idea-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: idea.title || 'Untitled Idea',
    content: idea.content || '',
    tags: idea.tags || [],
    source: idea.source || 'manual', // 'voice' | 'chat' | 'manual'
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'saved', // 'saved' | 'used'
  };
  const updated = [entry, ...ideas];
  saveIdeas(userId, updated);
  return updated;
}

// ─── Tag colour map ───────────────────────────────────────────────────────────
const TAG_COLOURS = [
  'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
];
function tagColour(tag) {
  let hash = 0;
  for (const ch of tag) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffff;
  return TAG_COLOURS[hash % TAG_COLOURS.length];
}

// ─── IdeaCard ─────────────────────────────────────────────────────────────────
function IdeaCard({ idea, onEdit, onDelete, onToggleUsed }) {
  const relTime = useMemo(() => {
    const diff = Date.now() - new Date(idea.createdAt).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return mins <= 1 ? 'Just now' : `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  }, [idea.createdAt]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      className={clsx(
        'card group relative',
        idea.status === 'used' && 'opacity-60'
      )}
    >
      {/* Used badge */}
      {idea.status === 'used' && (
        <div className="absolute top-3 right-3 flex items-center gap-1 text-xs text-emerald-400">
          <CheckCircle2 size={12} /> Used
        </div>
      )}

      <div className="flex items-start gap-3">
        <div className={clsx(
          'w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5',
          idea.source === 'voice' ? 'bg-violet-500/15' : idea.source === 'chat' ? 'bg-cyan-500/15' : 'bg-white/8'
        )}>
          <Lightbulb size={14} className={
            idea.source === 'voice' ? 'text-violet-400' : idea.source === 'chat' ? 'text-cyan-400' : 'text-amber-400'
          } />
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-slate-200 mb-1 pr-16">{idea.title}</div>
          {idea.content && (
            <div className="text-xs text-slate-500 line-clamp-3 mb-2">{idea.content}</div>
          )}

          {idea.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {idea.tags.map(tag => (
                <span
                  key={tag}
                  className={clsx('px-2 py-0.5 rounded-full text-xs border', tagColour(tag))}
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span>{relTime}</span>
            {idea.source !== 'manual' && (
              <span className="capitalize">via {idea.source}</span>
            )}
          </div>
        </div>
      </div>

      {/* Actions — show on hover */}
      <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
        {idea.status !== 'used' && (
          <button
            onClick={() => onToggleUsed(idea.id)}
            title="Mark as used"
            className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors"
          >
            <CheckCircle2 size={13} />
          </button>
        )}
        <button
          onClick={() => onEdit(idea)}
          title="Edit"
          className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/10 transition-colors"
        >
          <Edit3 size={13} />
        </button>
        <button
          onClick={() => onDelete(idea.id)}
          title="Delete"
          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </motion.div>
  );
}

// ─── Edit / Add modal ─────────────────────────────────────────────────────────
function IdeaModal({ idea, onSave, onClose }) {
  const [title, setTitle] = useState(idea?.title || '');
  const [content, setContent] = useState(idea?.content || '');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState(idea?.tags || []);

  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags(prev => [...prev, t]);
    setTagInput('');
  };

  const removeTag = (t) => setTags(prev => prev.filter(x => x !== t));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.97, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97, y: 12 }}
        className="w-full max-w-md glass-strong rounded-2xl border border-white/10 p-6 space-y-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display font-700 text-slate-100">
            {idea?.id ? 'Edit Idea' : 'Add Idea'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/5 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div>
          <label className="text-xs text-slate-500 mb-1 block">Title</label>
          <input
            autoFocus
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Campaign idea title…"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-violet-500/50 transition-colors"
          />
        </div>

        <div>
          <label className="text-xs text-slate-500 mb-1 block">Details</label>
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="Describe the idea, target audience, channels…"
            rows={3}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-violet-500/50 transition-colors resize-none"
          />
        </div>

        <div>
          <label className="text-xs text-slate-500 mb-1 block">Tags</label>
          <div className="flex gap-2">
            <input
              value={tagInput}
              onChange={e => setTagInput(e.target.value)}
              onKeyDown={e => (e.key === 'Enter' || e.key === ',') && (e.preventDefault(), addTag())}
              placeholder="Add tag + Enter"
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-violet-500/50 transition-colors"
            />
            <button
              onClick={addTag}
              className="px-3 py-2 rounded-xl bg-white/5 text-slate-400 hover:text-slate-200 text-sm transition-colors"
            >
              Add
            </button>
          </div>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {tags.map(t => (
                <button
                  key={t}
                  onClick={() => removeTag(t)}
                  className={clsx('px-2 py-0.5 rounded-full text-xs border flex items-center gap-1', tagColour(t))}
                >
                  {t} <X size={10} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-1">
          <button onClick={onClose} className="btn-ghost text-sm">Cancel</button>
          <button
            onClick={() => {
              if (title.trim()) onSave({ ...idea, title: title.trim(), content, tags });
            }}
            disabled={!title.trim()}
            className="btn-primary text-sm flex items-center gap-2"
          >
            <Save size={13} /> Save Idea
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function IdeasLibrary() {
  const { user } = useAuth();
  const [ideas, setIdeas] = useState(() => user ? loadIdeas(user.id) : []);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'saved' | 'used'
  const [editingIdea, setEditingIdea] = useState(null);
  const [showModal, setShowModal] = useState(false);

  const persist = useCallback((updated) => {
    if (user) saveIdeas(user.id, updated);
    setIdeas(updated);
  }, [user]);

  const handleSave = useCallback((ideaData) => {
    const now = new Date().toISOString();
    if (ideaData.id) {
      // Update existing
      const updated = ideas.map(i => i.id === ideaData.id
        ? { ...i, ...ideaData, updatedAt: now }
        : i
      );
      persist(updated);
    } else {
      // New idea
      const entry = {
        id: `idea-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...ideaData,
        source: 'manual',
        createdAt: now,
        updatedAt: now,
        status: 'saved',
      };
      persist([entry, ...ideas]);
    }
    setShowModal(false);
    setEditingIdea(null);
  }, [ideas, persist]);

  const handleDelete = useCallback((id) => {
    persist(ideas.filter(i => i.id !== id));
  }, [ideas, persist]);

  const handleToggleUsed = useCallback((id) => {
    persist(ideas.map(i => i.id === id
      ? { ...i, status: i.status === 'used' ? 'saved' : 'used', updatedAt: new Date().toISOString() }
      : i
    ));
  }, [ideas, persist]);

  const handleEdit = useCallback((idea) => {
    setEditingIdea(idea);
    setShowModal(true);
  }, []);

  const filtered = useMemo(() => {
    let result = ideas;
    if (filterStatus !== 'all') result = result.filter(i => i.status === filterStatus);
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(i =>
        i.title.toLowerCase().includes(q) ||
        i.content.toLowerCase().includes(q) ||
        i.tags.some(t => t.includes(q))
      );
    }
    return result;
  }, [ideas, search, filterStatus]);

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="section-label mb-2">Creative Intelligence</div>
          <h1 className="font-display text-3xl lg:text-4xl font-800 text-slate-100">
            Ideas <span className="text-gradient-violet">Library</span>
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {ideas.length} {ideas.length === 1 ? 'idea' : 'ideas'} saved
          </p>
        </div>
        <button
          onClick={() => { setEditingIdea(null); setShowModal(true); }}
          className="btn-primary flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus size={15} /> Add Idea
        </button>
      </div>

      {/* Search + filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search ideas, tags…"
            className="w-full bg-white/5 border border-white/8 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-violet-500/50 transition-colors"
          />
        </div>
        <div className="flex gap-2">
          {['all', 'saved', 'used'].map(s => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={clsx(
                'px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200',
                filterStatus === s
                  ? 'bg-violet-600 text-white'
                  : 'bg-white/5 text-slate-400 hover:text-slate-200'
              )}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Ideas grid */}
      {filtered.length > 0 ? (
        <motion.div layout className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence>
            {filtered.map(idea => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onToggleUsed={handleToggleUsed}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center justify-center py-24 gap-4 text-center"
        >
          <div className="w-20 h-20 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center">
            <BookOpen size={32} className="text-slate-600" />
          </div>
          <div className="max-w-xs">
            <div className="text-lg font-semibold text-slate-300 mb-1">
              {search || filterStatus !== 'all' ? 'No ideas match' : 'Your ideas library is empty'}
            </div>
            <div className="text-sm text-slate-600">
              {search || filterStatus !== 'all'
                ? 'Try a different search or filter.'
                : 'Save marketing ideas from your MUSE conversations or add them manually. They\'ll inform future campaign recommendations.'}
            </div>
          </div>
          {!search && filterStatus === 'all' && (
            <button
              onClick={() => { setEditingIdea(null); setShowModal(true); }}
              className="btn-primary text-sm flex items-center gap-2 mt-2"
            >
              <Plus size={14} /> Add Your First Idea
            </button>
          )}
        </motion.div>
      )}

      {/* Modal */}
      <AnimatePresence>
        {showModal && (
          <IdeaModal
            idea={editingIdea}
            onSave={handleSave}
            onClose={() => { setShowModal(false); setEditingIdea(null); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
