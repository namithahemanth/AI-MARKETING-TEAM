/**
 * CampaignCreation — intent-locked campaign creation flow.
 *
 * State flow:
 *   Step 0 (Brief) — user fills structured form fields; these become formValues.
 *                    "Brief the Team" calls lockIntent() — a snapshot is written
 *                    to lockedIntent in CampaignContext. formValues remain editable
 *                    (user can go back and change them, which re-locks on next submit).
 *
 *   Step 1 (Creatives) — image generation placeholder (not yet connected).
 *
 *   Step 2 (Copy) — calls POST /api/generate-copy with lockedIntent.
 *                   Generated copy is stored in generatedContent and is editable.
 *                   Per-field edit tracking: editedFields[] records which fields
 *                   the user has manually changed vs. what Agnes AI produced.
 *                   Violation flags from the backend are surfaced to the user.
 *                   Regeneration is allowed; it always re-reads lockedIntent.
 *
 *   Step 3 (Approval) — review summary from lockedIntent + generated copy.
 *                       "Save Campaign Brief" calls approveCampaign().
 *
 * Intent-locking rules (enforced here and in server/index.js):
 *   • offer / price / numeric values — must appear verbatim in generated copy
 *   • product / service name — significant words must appear in generated copy
 *   • CTA — key words must appear in generated cta field (word-level match)
 *   • requiredWording — phrase must appear verbatim in generated copy
 *   • explicitConstraints — highest-priority instructions passed directly to Agnes
 *   • startDate / endDate — injected as date constraints; AI must not invent others
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronRight, CheckCircle2, Send, Eye, Info, AlertCircle,
  Lock, Edit3, RefreshCw, Loader2, AlertTriangle, X, Unlock,
  ShieldAlert, Cloud, MapPin, Thermometer, Wind, Droplets,
  ToggleLeft, ToggleRight, Search,
} from 'lucide-react';
import { AgentAvatar } from '../components/ui';
import { useBusiness } from '../context/BusinessContext';
import { useCampaign, BLANK_FORM } from '../context/CampaignContext';
import clsx from 'clsx';

const STEPS = ['Brief', 'Creatives', 'Copy', 'Approval'];

const CHANNELS = ['Instagram', 'Facebook', 'Email', 'Google', 'Pinterest', 'SMS', 'WhatsApp'];

const TONES = ['Professional', 'Playful', 'Urgent', 'Inspirational', 'Conversational', 'Bold'];

const COPY_LANGUAGES = [
  { code: 'English', label: 'English', flag: '🇬🇧' },
  { code: 'Hindi', label: 'Hindi', flag: '🇮🇳' },
  { code: 'Tamil', label: 'Tamil', flag: '🇮🇳' },
  { code: 'Marathi', label: 'Marathi', flag: '🇮🇳' },
];

const ASSIGNED_AGENTS = [
  { id: 'nova', role: 'Visual concepts & artwork' },
  { id: 'rex',  role: 'Paid media strategy' },
  { id: 'sage', role: 'Copy & messaging' },
  { id: 'leo',  role: 'Social content calendar' },
  { id: 'zara', role: 'Campaign orchestration' },
];

// ─── Conflict detector ────────────────────────────────────────────────────────
// Returns an array of human-readable conflict strings that the user should
// resolve before locking the brief. These are suggestions, not hard blocks.
function detectConflicts(form) {
  const conflicts = [];
  const obj = (form.objective || '').toLowerCase();

  // Awareness objective + offer present is likely unintentional
  if (form.offer?.trim()) {
    const awarenessKeywords = ['awareness', 'brand awareness', 'reach', 'impressions', 'visibility'];
    if (awarenessKeywords.some(k => obj.includes(k))) {
      conflicts.push({
        id: 'awareness-with-offer',
        message: `Your objective mentions brand awareness, but you've also specified an offer ("${form.offer}"). Awareness campaigns typically don't include transactional offers. Did you mean a sales or conversion campaign?`,
        suggestion: 'If this is a sales campaign, update your objective. If you want an awareness campaign, consider leaving the Offer field empty.',
      });
    }
  }

  // No CTA specified but offer is set
  if (form.offer?.trim() && !form.cta?.trim()) {
    conflicts.push({
      id: 'offer-no-cta',
      message: `You've specified an offer but no Call to Action. Agnes will invent one — set the CTA field to control it exactly.`,
      suggestion: 'Add a CTA like "Shop Now", "Claim Offer", or "Book Now".',
    });
  }

  return conflicts;
}

// ─── Violation banner ─────────────────────────────────────────────────────────

function ViolationBanner({ violations, onDismiss, onRetry, retrying }) {
  if (!violations || violations.length === 0) return null;
  const errors = violations.filter(v => v.severity === 'error');
  const warnings = violations.filter(v => v.severity === 'warning');

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="rounded-xl border border-rose-500/30 bg-rose-500/8 p-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium text-rose-400">
          <ShieldAlert size={14} />
          {errors.length > 0
            ? `${errors.length} constraint ${errors.length === 1 ? 'violation' : 'violations'} detected`
            : `${warnings.length} constraint ${warnings.length === 1 ? 'warning' : 'warnings'}`
          }
        </div>
        <button onClick={onDismiss} className="text-slate-600 hover:text-slate-400 transition-colors">
          <X size={14} />
        </button>
      </div>

      <div className="space-y-2">
        {violations.map((v, i) => (
          <div key={i} className="flex items-start gap-2 text-xs">
            <span className={clsx(
              'inline-block px-1.5 py-0.5 rounded font-medium shrink-0 mt-0.5',
              v.severity === 'error'
                ? 'bg-rose-500/20 text-rose-400'
                : 'bg-amber-500/15 text-amber-400'
            )}>
              {v.field}
            </span>
            <div className="text-slate-400 leading-relaxed">
              Expected <span className="text-slate-200 font-medium">"{v.expected}"</span>
              {v.found && v.found !== v.expected && (
                <> — {v.found}</>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between pt-1">
        <p className="text-xs text-slate-600">
          Your locked brief is unchanged. Edit the copy below or regenerate.
        </p>
        {errors.length > 0 && (
          <button
            onClick={onRetry}
            disabled={retrying}
            className="flex items-center gap-1.5 text-xs text-violet-400 hover:text-violet-300 transition-colors disabled:opacity-50"
          >
            {retrying ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
            Regenerate with corrections
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ─── Conflict advisory ────────────────────────────────────────────────────────

function ConflictAdvisory({ conflicts, onDismiss }) {
  if (!conflicts || conflicts.length === 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="rounded-xl border border-amber-500/25 bg-amber-500/6 p-4 space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
          <AlertTriangle size={13} />
          {conflicts.length === 1 ? 'Possible conflict detected' : `${conflicts.length} possible conflicts`}
          <span className="text-slate-600 font-normal">— optional, not a block</span>
        </div>
        <button onClick={onDismiss} className="text-slate-600 hover:text-slate-400 transition-colors">
          <X size={13} />
        </button>
      </div>
      {conflicts.map(c => (
        <div key={c.id} className="space-y-1">
          <p className="text-xs text-slate-400 leading-relaxed">{c.message}</p>
          <p className="text-xs text-amber-500/70 italic">{c.suggestion}</p>
        </div>
      ))}
    </motion.div>
  );
}

// ─── Editable copy field ─────────────────────────────────────────────────────

function CopyField({ label, value, multiline, onEdit, isEdited }) {
  const [editing, setEditing] = useState(false);
  const [localValue, setLocalValue] = useState(value);

  // Keep localValue in sync when value changes from outside (e.g. regeneration)
  useEffect(() => {
    if (!editing) setLocalValue(value);
  }, [value, editing]);

  const handleSave = () => {
    onEdit(localValue);
    setEditing(false);
  };

  const handleCancel = () => {
    setLocalValue(value);
    setEditing(false);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="section-label">{label}</span>
        <div className="flex items-center gap-2">
          {isEdited && (
            <span className="text-xs text-amber-400 flex items-center gap-1">
              <Edit3 size={10} /> Edited
            </span>
          )}
          {!editing && (
            <button
              onClick={() => { setLocalValue(value); setEditing(true); }}
              className="text-slate-600 hover:text-slate-300 transition-colors p-1"
              title="Edit this field"
            >
              <Edit3 size={12} />
            </button>
          )}
        </div>
      </div>
      {editing ? (
        <div className="space-y-1.5">
          {multiline ? (
            <textarea
              autoFocus
              value={localValue}
              onChange={e => setLocalValue(e.target.value)}
              rows={3}
              className="w-full bg-white/5 border border-violet-500/40 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none resize-none"
            />
          ) : (
            <input
              autoFocus
              value={localValue}
              onChange={e => setLocalValue(e.target.value)}
              className="w-full bg-white/5 border border-violet-500/40 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none"
            />
          )}
          <div className="flex gap-2">
            <button onClick={handleSave} className="btn-primary py-1 text-xs">Save</button>
            <button onClick={handleCancel} className="btn-ghost py-1 text-xs">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="text-sm text-slate-300 bg-white/4 rounded-lg px-3 py-2 leading-relaxed min-h-[2.25rem]">
          {value || <span className="text-slate-600 italic">—</span>}
        </div>
      )}
    </div>
  );
}

// ─── Form field helpers ───────────────────────────────────────────────────────

function FieldLabel({ children, required }) {
  return (
    <label className="section-label block mb-2">
      {children}{required && <span className="text-rose-400 ml-0.5">*</span>}
    </label>
  );
}

function TextInput({ value, onChange, placeholder, className = '' }) {
  return (
    <input
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={clsx(
        'w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-violet-500/50',
        className
      )}
    />
  );
}

// ─── Weather condition → emoji/icon hint ─────────────────────────────────────
function conditionIcon(code) {
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code === 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code <= 57) return '🌦️';
  if (code <= 67) return '🌧️';
  if (code <= 77) return '🌨️';
  if (code <= 82) return '🌧️';
  if (code <= 86) return '🌨️';
  return '⛈️';
}

// ─── WeatherContext panel ─────────────────────────────────────────────────────
/**
 * Self-contained weather context section for the Campaign Brief step.
 *
 * State machine:
 *   idle       — toggle off, or not yet fetched
 *   searching  — fetching geocode + weather
 *   ambiguous  — multiple candidates returned; user must pick one
 *   ok         — weather successfully fetched and displayed
 *   error      — fetch failed; error message shown with retry option
 *
 * Constraints:
 *   - Never uses browser geolocation.
 *   - Never fabricates or caches weather data.
 *   - Never silently picks an ambiguous location.
 *   - Only fetches when the user explicitly triggers a fetch.
 *   - Location is always the business location or a user-typed override.
 */
function WeatherContextPanel({ businessLocation, onWeatherChange }) {
  const [enabled, setEnabled] = useState(false);
  const [locationInput, setLocationInput] = useState(businessLocation || '');
  const [units, setUnits] = useState('metric');

  // Fetch state machine
  const [fetchState, setFetchState] = useState('idle'); // idle | searching | ambiguous | ok | error
  const [weather, setWeather] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  const inputRef = useRef(null);

  // Keep locationInput in sync when the business profile location changes,
  // but only if the user hasn't typed anything different yet.
  useEffect(() => {
    if (businessLocation && locationInput === '') {
      setLocationInput(businessLocation);
    }
  }, [businessLocation]); // eslint-disable-line react-hooks/exhaustive-deps

  // When enabled, auto-fetch if we have a location pre-filled from profile
  useEffect(() => {
    if (enabled && businessLocation && fetchState === 'idle') {
      handleFetch(businessLocation);
    }
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notify parent whenever weather changes
  useEffect(() => {
    onWeatherChange(enabled && fetchState === 'ok' ? weather : null);
  }, [enabled, fetchState, weather]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFetch = useCallback(async (locationOverride) => {
    const query = (locationOverride || locationInput).trim();
    if (!query) {
      inputRef.current?.focus();
      return;
    }

    setFetchState('searching');
    setWeather(null);
    setCandidates([]);
    setErrorMessage('');

    try {
      const params = new URLSearchParams({ location: query, units });
      const res = await fetch(`/api/weather?${params}`);
      const data = await res.json();

      if (!res.ok) {
        setFetchState('error');
        setErrorMessage(data.message || `Server error (HTTP ${res.status})`);
        return;
      }

      if (data.status === 'ok') {
        setWeather(data.weather);
        setFetchState('ok');
      } else if (data.status === 'ambiguous') {
        setCandidates(data.candidates);
        setFetchState('ambiguous');
      } else if (data.status === 'not_found') {
        setFetchState('error');
        setErrorMessage(`No locations found for "${query}". Try a city name, e.g. "Mumbai" or "Mumbai, Maharashtra".`);
      } else {
        setFetchState('error');
        setErrorMessage(data.message || 'Unexpected response from server.');
      }
    } catch (err) {
      setFetchState('error');
      setErrorMessage(`Could not reach the server: ${err.message}`);
    }
  }, [locationInput, units]);

  const handleSelectCandidate = useCallback(async (c) => {
    setFetchState('searching');
    setCandidates([]);
    setErrorMessage('');

    try {
      const params = new URLSearchParams({
        lat: c.latitude,
        lon: c.longitude,
        locationName: c.name,
        admin1: c.admin1,
        country: c.country,
        units,
      });
      const res = await fetch(`/api/weather?${params}`);
      const data = await res.json();

      if (!res.ok || data.status !== 'ok') {
        setFetchState('error');
        setErrorMessage(data.message || 'Weather fetch failed for selected location.');
        return;
      }
      setWeather(data.weather);
      setFetchState('ok');
    } catch (err) {
      setFetchState('error');
      setErrorMessage(`Could not reach the server: ${err.message}`);
    }
  }, [units]);

  const handleToggle = useCallback(() => {
    const next = !enabled;
    setEnabled(next);
    if (!next) {
      // Disabling — reset to idle, preserve last fetched weather in state
      // but notify parent it's disabled
      setFetchState('idle');
      setWeather(null);
      setCandidates([]);
      setErrorMessage('');
    }
  }, [enabled]);

  const handleReset = useCallback(() => {
    setFetchState('idle');
    setWeather(null);
    setCandidates([]);
    setErrorMessage('');
  }, []);

  // Format observation time — Open-Meteo returns local ISO datetime without 'Z'
  function formatObservedAt(isoStr) {
    if (!isoStr) return null;
    try {
      // Open-Meteo format: "2026-10-09T16:15" (local time, no tz suffix)
      const [datePart, timePart] = isoStr.split('T');
      const [h, m] = timePart.split(':');
      const hour = parseInt(h, 10);
      const ampm = hour >= 12 ? 'pm' : 'am';
      const h12 = ((hour % 12) || 12).toString();
      return `${datePart} at ${h12}:${m} ${ampm} (local time)`;
    } catch {
      return isoStr;
    }
  }

  // Collapsed toggle row — shown even when disabled
  return (
    <div className={clsx(
      'rounded-2xl border transition-all duration-200',
      enabled
        ? 'border-sky-500/25 bg-sky-500/5'
        : 'border-white/8 bg-white/3'
    )}>
      {/* ── Header / Toggle row ───────────────────────────────────────────── */}
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-2.5">
          <Cloud size={14} className={enabled ? 'text-sky-400' : 'text-slate-600'} />
          <div>
            <div className={clsx('text-sm font-medium', enabled ? 'text-slate-200' : 'text-slate-500')}>
              Weather Context
            </div>
            <div className="text-xs text-slate-600">
              {enabled
                ? fetchState === 'ok' && weather
                  ? `${weather.location.name}${weather.location.admin1 ? ', ' + weather.location.admin1 : ''} — ${weather.temperature}${weather.units.temperature}`
                  : 'Fetch live weather for your business location'
                : 'Off — enable to add weather context to your campaign'}
            </div>
          </div>
        </div>
        <button
          onClick={handleToggle}
          className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-200 transition-colors"
          aria-label={enabled ? 'Disable weather context' : 'Enable weather context'}
        >
          {enabled
            ? <ToggleRight size={22} className="text-sky-400" />
            : <ToggleLeft size={22} />
          }
        </button>
      </div>

      {/* ── Expanded content ──────────────────────────────────────────────── */}
      <AnimatePresence>
        {enabled && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3 border-t border-white/6 pt-3">

              {/* Location input + fetch button */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <MapPin size={11} className="text-sky-400 shrink-0" />
                  Business location
                  {businessLocation && (
                    <span className="text-slate-700">· from your profile</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      ref={inputRef}
                      value={locationInput}
                      onChange={e => {
                        setLocationInput(e.target.value);
                        // Reset result when user edits location
                        if (fetchState === 'ok' || fetchState === 'error' || fetchState === 'ambiguous') {
                          handleReset();
                        }
                      }}
                      onKeyDown={e => e.key === 'Enter' && handleFetch()}
                      placeholder="City name, e.g. Mumbai or Delhi, India"
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500/40 pr-8"
                      disabled={fetchState === 'searching'}
                    />
                    {locationInput && (
                      <button
                        onClick={() => { setLocationInput(''); handleReset(); inputRef.current?.focus(); }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-400 transition-colors"
                        tabIndex={-1}
                        aria-label="Clear location"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <button
                    onClick={() => handleFetch()}
                    disabled={fetchState === 'searching' || !locationInput.trim()}
                    className={clsx(
                      'flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border transition-all duration-150 shrink-0',
                      fetchState === 'searching'
                        ? 'border-sky-500/30 bg-sky-500/10 text-sky-400 cursor-not-allowed'
                        : !locationInput.trim()
                          ? 'border-white/8 bg-white/3 text-slate-600 cursor-not-allowed'
                          : 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                    )}
                  >
                    {fetchState === 'searching'
                      ? <><Loader2 size={12} className="animate-spin" /> Fetching</>
                      : <><Search size={12} /> Fetch</>
                    }
                  </button>
                </div>

                {/* Units toggle */}
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-slate-600">Units:</span>
                  {['metric', 'imperial'].map(u => (
                    <button
                      key={u}
                      onClick={() => { setUnits(u); if (fetchState === 'ok') handleReset(); }}
                      className={clsx(
                        'px-2 py-0.5 rounded text-xs transition-colors',
                        units === u ? 'bg-sky-500/20 text-sky-300' : 'text-slate-600 hover:text-slate-400'
                      )}
                    >
                      {u === 'metric' ? '°C / km/h' : '°F / mph'}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── State: ambiguous ─────────────────────────────────────── */}
              {fetchState === 'ambiguous' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs text-amber-400">
                    <AlertTriangle size={12} />
                    Multiple locations match "{locationInput}" — which one?
                  </div>
                  <div className="space-y-1">
                    {candidates.map(c => (
                      <button
                        key={c.id || `${c.latitude}-${c.longitude}`}
                        onClick={() => handleSelectCandidate(c)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 hover:bg-sky-500/10 border border-white/8 hover:border-sky-500/30 transition-all text-left group"
                      >
                        <div>
                          <span className="text-sm text-slate-200 group-hover:text-sky-200 transition-colors">
                            {c.name}
                          </span>
                          {(c.admin1 || c.country) && (
                            <span className="text-xs text-slate-500 ml-1.5">
                              {[c.admin1, c.country].filter(Boolean).join(', ')}
                            </span>
                          )}
                        </div>
                        <MapPin size={11} className="text-slate-600 group-hover:text-sky-400 transition-colors shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ── State: error ─────────────────────────────────────────── */}
              {fetchState === 'error' && (
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/6 p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle size={13} className="text-rose-400 mt-0.5 shrink-0" />
                    <p className="text-xs text-slate-400 leading-relaxed">{errorMessage}</p>
                  </div>
                  <button
                    onClick={() => handleFetch()}
                    className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <RefreshCw size={11} /> Retry
                  </button>
                </div>
              )}

              {/* ── State: ok — weather preview ──────────────────────────── */}
              {fetchState === 'ok' && weather && (
                <div className="rounded-xl border border-sky-500/20 bg-sky-500/6 p-3 space-y-3">
                  {/* Location + condition header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-medium text-slate-200">
                        <span className="text-base leading-none">{conditionIcon(weather.weatherCode)}</span>
                        {weather.location.name}
                        {weather.location.admin1 && (
                          <span className="text-slate-500 font-normal">, {weather.location.admin1}</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{weather.location.country}</div>
                    </div>
                    <button
                      onClick={() => handleFetch()}
                      className="text-slate-600 hover:text-sky-400 transition-colors flex-shrink-0 mt-0.5"
                      title="Refresh weather"
                      aria-label="Refresh weather data"
                    >
                      <RefreshCw size={12} />
                    </button>
                  </div>

                  {/* Weather metrics grid */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <div className="flex items-center gap-2">
                      <Thermometer size={12} className="text-sky-400 shrink-0" />
                      <div>
                        <div className="text-sm font-medium text-slate-200">
                          {weather.temperature}{weather.units.temperature}
                        </div>
                        <div className="text-xs text-slate-600">
                          Feels {weather.apparentTemperature}{weather.units.temperature}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Cloud size={12} className="text-sky-400 shrink-0" />
                      <div>
                        <div className="text-sm text-slate-200">{weather.condition}</div>
                        <div className="text-xs text-slate-600">Conditions</div>
                      </div>
                    </div>

                    {weather.humidity !== null && (
                      <div className="flex items-center gap-2">
                        <Droplets size={12} className="text-sky-400 shrink-0" />
                        <div>
                          <div className="text-sm text-slate-200">{weather.humidity}%</div>
                          <div className="text-xs text-slate-600">Humidity</div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <Wind size={12} className="text-sky-400 shrink-0" />
                      <div>
                        <div className="text-sm text-slate-200">
                          {weather.windSpeed} {weather.units.windSpeed}
                        </div>
                        <div className="text-xs text-slate-600">Wind</div>
                      </div>
                    </div>
                  </div>

                  {/* Observation time + data source */}
                  <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-white/5">
                    <span>
                      {weather.observedAt
                        ? `Observed: ${formatObservedAt(weather.observedAt)}`
                        : `Fetched: ${new Date(weather.fetchedAt).toLocaleTimeString()}`
                      }
                    </span>
                    <span className="text-slate-700">
                      Open-Meteo
                    </span>
                  </div>
                </div>
              )}

              {/* Honest scope note */}
              <p className="text-xs text-slate-700 leading-relaxed">
                When enabled with fresh weather data, context is sent to Agnes AI during copy generation.
                Weather is used only when genuinely relevant — it never changes your locked brief.
                This data is live from Open-Meteo — not fabricated or cached.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Main component ──────────────────────────────────────────────────────────

export default function CampaignCreation() {
  const { profile } = useBusiness();
  const {
    draft,
    startNewCampaign,
    updateFormValues,
    lockIntent,
    unlockIntent,
    setGeneratedContent,
    editGeneratedContent,
    setViolationFlags,
    approveCampaign,
  } = useCampaign();

  const [step, setStep] = useState(0);
  const [selectedLang, setSelectedLang] = useState('English');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState(null);
  const [violations, setViolations] = useState([]);
  const [conflicts, setConflicts] = useState([]);
  const [conflictsDismissed, setConflictsDismissed] = useState(false);
  // Weather context — set by WeatherContextPanel when a live fetch succeeds
  const [weatherContext, setWeatherContext] = useState(null);

  // Derived state from context
  const form = draft?.formValues || BLANK_FORM;
  const lockedIntent = draft?.lockedIntent || null;
  const isLocked = !!lockedIntent;
  const generatedContent = draft?.generatedContent || null;
  const currentCopy = generatedContent?.[selectedLang] || null;
  const isApproved = draft?.status === 'approved';

  // A brief is valid when the objective has at least 20 chars
  const briefFilled = form.objective.trim().length > 20;

  // ── Re-check conflicts whenever the form changes ───────────────────────────
  useEffect(() => {
    if (!conflictsDismissed) {
      setConflicts(detectConflicts(form));
    }
  }, [form, conflictsDismissed]);

  // ── Ensure a draft is initialised on first keystroke ──────────────────────
  // We initialise once and reuse. All subsequent changes go through
  // updateFormValues which is safe to call at any time.
  const ensureDraft = useCallback(() => {
    if (!draft) startNewCampaign();
  }, [draft, startNewCampaign]);

  // Update a single form field — creates a draft if none exists
  const setField = useCallback((key, value) => {
    // updateFormValues handles the case where draft is null (it creates one)
    updateFormValues({ [key]: value });
  }, [updateFormValues]);

  const toggleChannel = useCallback((ch) => {
    ensureDraft();
    const current = form.selectedChannels || [];
    setField('selectedChannels', current.includes(ch)
      ? current.filter(c => c !== ch)
      : [...current, ch]
    );
  }, [ensureDraft, form.selectedChannels, setField]);

  // ── Lock intent and advance to Step 1 ─────────────────────────────────────
  const handleBriefSubmit = useCallback(() => {
    if (!briefFilled) return;
    lockIntent();
    setStep(1);
  }, [briefFilled, lockIntent]);

  // ── Go back to brief, unlocking intent for editing ────────────────────────
  const handleEditBrief = useCallback(() => {
    unlockIntent();
    setConflictsDismissed(false);
    setStep(0);
  }, [unlockIntent]);

  // ── Core copy generation ──────────────────────────────────────────────────
  // weatherOverride: pass null to explicitly skip weather even when weatherContext is set
  const generateCopy = useCallback(async (correctionHint = '', weatherOverride = undefined) => {
    if (!lockedIntent) return;
    setGenerating(true);
    setGenError(null);
    setViolations([]);

    // Decide which weather to send:
    //   - undefined → use current weatherContext (default)
    //   - null → skip weather (user chose "continue without weather")
    //   - object → use this specific weather object (passed explicitly)
    const weatherToSend = weatherOverride !== undefined
      ? weatherOverride
      : weatherContext;

    try {
      const res = await fetch('/api/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lockedIntent,
          language: selectedLang,
          businessProfile: profile || null,
          correctionHint: correctionHint || undefined,
          weatherContext: weatherToSend || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        // Special handling for stale/invalid weather
        if (data.code === 'WEATHER_STALE') {
          setGenError({ type: 'weather_stale', message: data.error });
        } else {
          setGenError(data.error || `HTTP ${res.status}`);
        }
        return;
      }

      // Store the copy plus weatherUsed metadata from the response
      setGeneratedContent(selectedLang, {
        ...data.copy,
        weatherUsed: data.weatherUsed || null,
      });

      // Surface violations from backend
      const backendViolations = data.violations || [];
      setViolations(backendViolations);
      setViolationFlags(backendViolations);
    } catch (err) {
      setGenError(`Could not reach the server: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  }, [lockedIntent, selectedLang, profile, weatherContext, setGeneratedContent, setViolationFlags]);

  const handleGenerateCopy = useCallback(() => generateCopy(), [generateCopy]);

  // Generate without weather — used when weather is stale and user chooses to skip
  const handleGenerateWithoutWeather = useCallback(() => generateCopy('', null), [generateCopy]);

  // Retry with a correction hint built from current violation list
  const handleRetryWithCorrections = useCallback(() => {
    const hint = violations
      .filter(v => v.severity === 'error')
      .map(v => `${v.field}: expected "${v.expected}"`)
      .join('; ');
    generateCopy(hint);
  }, [violations, generateCopy]);

  const handleEditCopyField = useCallback((field, value) => {
    editGeneratedContent(selectedLang, { [field]: value });
  }, [selectedLang, editGeneratedContent]);

  // ── Intent lock summary rows for Step 3 ───────────────────────────────────
  const intentSummary = lockedIntent ? [
    { label: 'Campaign', value: lockedIntent.campaignName || '(unnamed)' },
    { label: 'Objective', value: lockedIntent.objective?.slice(0, 120) + (lockedIntent.objective?.length > 120 ? '…' : '') },
    { label: 'Budget', value: lockedIntent.budget || 'Not set' },
    { label: 'Channels', value: lockedIntent.selectedChannels?.join(', ') || 'Not selected' },
    lockedIntent.product && { label: 'Product', value: lockedIntent.product },
    lockedIntent.offer && { label: 'Offer', value: lockedIntent.offer },
    lockedIntent.audience && { label: 'Audience', value: lockedIntent.audience },
    lockedIntent.cta && { label: 'CTA', value: lockedIntent.cta },
    lockedIntent.startDate && { label: 'Start Date', value: lockedIntent.startDate },
    lockedIntent.endDate && { label: 'End Date', value: lockedIntent.endDate },
    lockedIntent.tone && { label: 'Tone', value: lockedIntent.tone },
    lockedIntent.requiredWording && { label: 'Required Wording', value: lockedIntent.requiredWording },
    profile?.businessName && { label: 'Business', value: profile.businessName },
  ].filter(Boolean) : [];

  // ── Locked constraint summary for Step 2 panel ───────────────────────────
  const constraintRows = lockedIntent ? [
    lockedIntent.campaignName && ['Campaign', lockedIntent.campaignName],
    ['Objective', lockedIntent.objective?.slice(0, 70) + (lockedIntent.objective?.length > 70 ? '…' : '')],
    lockedIntent.product && ['Product', lockedIntent.product],
    lockedIntent.offer && ['Offer', lockedIntent.offer],
    lockedIntent.cta && ['CTA', lockedIntent.cta],
    lockedIntent.audience && ['Audience', lockedIntent.audience],
    lockedIntent.tone && ['Tone', lockedIntent.tone],
    lockedIntent.requiredWording && ['Required Wording', lockedIntent.requiredWording],
  ].filter(Boolean) : [];

  // ── Helper: per-field edit state ──────────────────────────────────────────
  const isFieldEdited = (field) =>
    currentCopy?.editedFields?.includes(field) ?? false;

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* ── Header ────────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="section-label mb-2">Campaign Studio</div>
          <h1 className="font-display text-3xl lg:text-4xl font-800 text-slate-100">
            Create a <span className="text-gradient-violet">New Campaign</span>
          </h1>
          {profile?.businessName && (
            <p className="text-sm text-slate-500 mt-1">for {profile.businessName}</p>
          )}
        </div>
        {isLocked && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/15 border border-violet-500/25 text-xs text-violet-300 shrink-0">
            <Lock size={11} /> Brief locked
          </div>
        )}
      </div>

      {/* ── Step indicator ────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {STEPS.map((s, i) => (
          <button
            key={s}
            onClick={() => {
              // Step 0 requires using "Edit Brief" button (to properly unlock)
              if (i === 0) { handleEditBrief(); return; }
              // Forward navigation only allowed when brief is locked
              if (i > 0 && isLocked) setStep(i);
            }}
            disabled={i > 0 && !isLocked}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all duration-200',
              step === i
                ? 'bg-violet-600 text-white'
                : i < step
                  ? 'bg-white/5 text-slate-300 hover:bg-white/10'
                  : 'text-slate-600 cursor-default'
            )}
          >
            <span className={clsx(
              'w-5 h-5 rounded-full text-xs flex items-center justify-center shrink-0',
              i < step ? 'bg-emerald-500 text-white' : 'bg-white/10'
            )}>
              {i < step ? '✓' : i + 1}
            </span>
            {s}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 0 — BRIEF
      ══════════════════════════════════════════════════════════════════════ */}
      {step === 0 && (
        <motion.div
          key="step0"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid lg:grid-cols-2 gap-6"
        >
          {/* Left — structured brief form */}
          <div className="card space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-700 text-slate-100">Campaign Brief</h2>
              {isLocked && (
                <button
                  onClick={handleEditBrief}
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-violet-400 transition-colors"
                >
                  <Unlock size={11} /> Unlock & re-edit
                </button>
              )}
            </div>

            {/* ── Core fields ───────────────────────────────────────────────── */}
            <div>
              <FieldLabel>Campaign Name</FieldLabel>
              <TextInput
                value={form.campaignName}
                onChange={e => setField('campaignName', e.target.value)}
                placeholder="e.g. Diwali Sale 2025"
                className="px-4 py-3"
              />
            </div>

            <div>
              <FieldLabel>Channels</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {CHANNELS.map(ch => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={clsx(
                      'px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-150',
                      form.selectedChannels?.includes(ch)
                        ? 'border-violet-500/60 bg-violet-500/20 text-violet-200'
                        : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                    )}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Budget</FieldLabel>
                <TextInput
                  value={form.budget}
                  onChange={e => setField('budget', e.target.value)}
                  placeholder="e.g. ₹25,000"
                />
              </div>
              <div>
                <FieldLabel>Tone</FieldLabel>
                <select
                  value={form.tone}
                  onChange={e => setField('tone', e.target.value)}
                  className="w-full bg-ink-800 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                >
                  <option value="">Select tone…</option>
                  {TONES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div>
              <FieldLabel required>Brief / Objective</FieldLabel>
              <textarea
                rows={3}
                value={form.objective}
                onChange={e => setField('objective', e.target.value)}
                placeholder="What is this campaign trying to achieve? e.g. Drive sales of our new summer kurta range targeting women 25–45 in Mumbai during June."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-violet-500/50 resize-none"
              />
              <div className="text-xs text-slate-600 mt-1">
                {form.objective.length} characters
                {form.objective.length > 0 && form.objective.length < 21 && ' — write at least 20 to continue'}
              </div>
            </div>

            {/* ── Conflict advisory (optional, dismissible) ─────────────────── */}
            <AnimatePresence>
              {conflicts.length > 0 && !conflictsDismissed && (
                <ConflictAdvisory
                  conflicts={conflicts}
                  onDismiss={() => setConflictsDismissed(true)}
                />
              )}
            </AnimatePresence>

            {/* ── Locked constraint fields ──────────────────────────────────── */}
            <div className="pt-3 border-t border-white/5 space-y-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Lock size={11} className="text-violet-400" />
                Locked constraints — Agnes AI must honour these exactly
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Product / Service</FieldLabel>
                  <TextInput
                    value={form.product}
                    onChange={e => setField('product', e.target.value)}
                    placeholder="e.g. Summer Kurta Collection"
                  />
                </div>
                <div>
                  <FieldLabel>Offer / Discount</FieldLabel>
                  <TextInput
                    value={form.offer}
                    onChange={e => setField('offer', e.target.value)}
                    placeholder="e.g. 30% off all items"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Target Audience</FieldLabel>
                <TextInput
                  value={form.audience}
                  onChange={e => setField('audience', e.target.value)}
                  placeholder="e.g. Women aged 25–45 in Mumbai"
                />
              </div>

              <div>
                <FieldLabel>Call to Action</FieldLabel>
                <TextInput
                  value={form.cta}
                  onChange={e => setField('cta', e.target.value)}
                  placeholder="e.g. Shop Now"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Start Date</FieldLabel>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={e => setField('startDate', e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                  />
                </div>
                <div>
                  <FieldLabel>End Date</FieldLabel>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={e => setField('endDate', e.target.value)}
                    min={form.startDate || undefined}
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Required Wording</FieldLabel>
                <TextInput
                  value={form.requiredWording}
                  onChange={e => setField('requiredWording', e.target.value)}
                  placeholder="Brand phrase or legal copy Agnes must include verbatim, e.g. T&Cs apply"
                />
              </div>

              <div>
                <FieldLabel>Explicit Constraints</FieldLabel>
                <textarea
                  rows={2}
                  value={form.explicitConstraints}
                  onChange={e => setField('explicitConstraints', e.target.value)}
                  placeholder="Anything Agnes must not change, invent, or omit. e.g. Do not mention competitors. Always use 'kurta' not 'dress'."
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-violet-500/50 resize-none"
                />
              </div>
            </div>

            <button
              onClick={handleBriefSubmit}
              disabled={!briefFilled}
              className={clsx('btn-primary w-full justify-center', !briefFilled && 'opacity-40 cursor-not-allowed')}
            >
              <Lock size={14} /> Lock Brief & Brief the Team
            </button>
          </div>

          {/* Right — agent assignment + context note */}
          <div className="space-y-5">
            <div className="card space-y-4">
              <h2 className="font-display text-xl font-700 text-slate-100">Auto-assigned Agents</h2>
              <p className="text-sm text-slate-500">
                These specialists will receive your locked brief as context.
              </p>
              <div className="space-y-3">
                {ASSIGNED_AGENTS.map(({ id, role }) => (
                  <div key={id} className="flex items-center gap-3 p-3 rounded-xl bg-white/5">
                    <AgentAvatar agentId={id} size="sm" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-slate-200 capitalize">
                        {id.charAt(0).toUpperCase() + id.slice(1)}
                      </div>
                      <div className="text-xs text-slate-500">{role}</div>
                    </div>
                    <CheckCircle2 size={14} className="text-emerald-400" />
                  </div>
                ))}
              </div>
            </div>

            {/* What the lock protects */}
            <div className="card space-y-3">
              <div className="flex items-center gap-2 text-xs font-medium text-violet-400">
                <Lock size={11} /> What Intent Locking Protects
              </div>
              {[
                ['Offer & Price', 'Numeric values must appear exactly in generated copy'],
                ['Product Name', 'Significant words must appear — no substitutions'],
                ['Call to Action', 'Key CTA words must appear in the CTA field'],
                ['Required Wording', 'Verbatim phrases are included unchanged'],
                ['Explicit Rules', 'Your instructions override all AI decisions'],
                ['Dates', 'Only campaign dates are referenced — none are invented'],
              ].map(([title, desc]) => (
                <div key={title} className="flex items-start gap-2 text-xs">
                  <CheckCircle2 size={11} className="text-emerald-400 mt-0.5 shrink-0" />
                  <div>
                    <span className="text-slate-300 font-medium">{title}</span>
                    <span className="text-slate-600 ml-1">— {desc}</span>
                  </div>
                </div>
              ))}
              <p className="text-xs text-slate-600 pt-1 border-t border-white/5 leading-relaxed">
                Best-effort heuristic validation. Semantic guarantees are not possible
                with generative AI — always review generated copy before using it.
              </p>
            </div>

            <div className="flex items-start gap-2 p-3 rounded-xl bg-white/3 border border-white/8 text-xs text-slate-600">
              <Info size={12} className="mt-0.5 shrink-0" />
              No ad accounts are connected — nothing will be published automatically.
              Agnes AI generates copy from your locked constraints only.
            </div>

            {/* ── Context-Aware Dynamic Injection ──────────────────────── */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                <Cloud size={11} className="text-sky-400" />
                Context-Aware Dynamic Injection
              </div>
              <WeatherContextPanel
                businessLocation={
                  profile?.location?.city
                    ? [profile.location.city, profile.location.region, profile.location.country]
                        .filter(Boolean).join(', ')
                    : ''
                }
                onWeatherChange={setWeatherContext}
              />
              {weatherContext && (
                <div className="flex items-center gap-1.5 text-xs text-sky-400/80">
                  <Cloud size={10} />
                  Live weather context active — will be sent to Agnes AI when you generate copy in Step 3.
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 1 — CREATIVES
      ══════════════════════════════════════════════════════════════════════ */}
      {step === 1 && (
        <motion.div
          key="step1"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-700 text-slate-100">Creative Previews</h2>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <AgentAvatar agentId="nova" size="sm" /> Nova · Creative Director
            </div>
          </div>

          <div className="card flex flex-col items-center justify-center py-14 text-center gap-4">
            <AlertCircle size={32} className="text-slate-600" />
            <div className="max-w-sm">
              <div className="text-sm font-semibold text-slate-300 mb-1">Image generation not yet connected</div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Once Agnes image generation is configured, Nova will produce ad creatives based on your locked brief:
                <span className="block mt-1 text-slate-400 italic">
                  "{lockedIntent?.objective?.slice(0, 80)}{(lockedIntent?.objective?.length || 0) > 80 ? '…' : ''}"
                </span>
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={handleEditBrief} className="btn-ghost flex items-center gap-1.5">
              <Edit3 size={13} /> Edit Brief
            </button>
            <button onClick={() => setStep(2)} className="btn-primary">
              Continue to Copy <ChevronRight size={14} />
            </button>
          </div>
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 2 — COPY GENERATION
      ══════════════════════════════════════════════════════════════════════ */}
      {step === 2 && (
        <motion.div
          key="step2"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          {/* Header row */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-xl font-700 text-slate-100">Campaign Copy</h2>
              <AgentAvatar agentId="sage" size="sm" />
              <span className="text-xs text-slate-500">Sage · Content Strategist</span>
            </div>
            {/* Language selector */}
            <div className="flex gap-2 flex-wrap">
              {COPY_LANGUAGES.map(l => (
                <button
                  key={l.code}
                  onClick={() => { setSelectedLang(l.code); setViolations([]); }}
                  className={clsx(
                    'px-3 py-1.5 rounded-lg text-xs font-medium border transition-all',
                    selectedLang === l.code
                      ? 'bg-violet-600/25 border-violet-500/50 text-violet-200'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
                  )}
                >
                  {l.flag} {l.label}
                  {generatedContent?.[l.code] && (
                    <span className="ml-1 text-emerald-400">✓</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Locked intent summary — read-only, always visible */}
          <div className="rounded-xl border border-violet-500/20 bg-violet-600/5 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-violet-400">
                <Lock size={11} /> Locked Brief Constraints
              </div>
              <button
                onClick={handleEditBrief}
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors"
              >
                <Edit3 size={11} /> Edit Brief
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
              {constraintRows.map(([k, v]) => v && (
                <div key={k} className="flex gap-1.5">
                  <span className="text-slate-600 shrink-0">{k}:</span>
                  <span className="text-slate-300 truncate">{v}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Violation banner */}
          <AnimatePresence>
            {violations.length > 0 && (
              <ViolationBanner
                violations={violations}
                onDismiss={() => setViolations([])}
                onRetry={handleRetryWithCorrections}
                retrying={generating}
              />
            )}
          </AnimatePresence>

          {/* Prompt to generate — shown when no copy yet */}
          {!currentCopy && !generating && !genError && (
            <div className="card flex flex-col items-center justify-center py-12 gap-4 text-center">
              <AgentAvatar agentId="sage" size="lg" />
              <div>
                <div className="text-sm font-semibold text-slate-200 mb-1">
                  Ready to generate {selectedLang} copy
                </div>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  Sage will write copy that honours your locked constraints — offer, product, CTA and audience — exactly as specified.
                  Agnes AI will automatically retry once if any constraint is violated.
                </p>
                {weatherContext && (
                  <div className="flex items-center justify-center gap-1.5 mt-2 text-xs text-sky-400">
                    <Cloud size={11} />
                    Weather context active — {weatherContext.location.name}, {weatherContext.temperature}{weatherContext.units.temperature}, {weatherContext.condition}
                  </div>
                )}
              </div>
              <button onClick={handleGenerateCopy} className="btn-primary">
                <Send size={14} />
                {weatherContext ? 'Generate with Context' : 'Generate Copy with Agnes AI'}
              </button>
            </div>
          )}

          {/* Loading state */}
          {generating && (
            <div className="card flex flex-col items-center justify-center py-12 gap-3">
              <Loader2 size={28} className="text-violet-400 animate-spin" />
              <div className="text-sm text-slate-400">
                {weatherContext ? 'Sage is writing context-aware copy…' : 'Sage is writing your copy…'}
              </div>
              <div className="text-xs text-slate-600">
                {weatherContext
                  ? 'Using weather context · Honouring your locked constraints'
                  : 'Honouring your locked constraints'}
              </div>
            </div>
          )}

          {/* Error state — split for weather-stale vs. general errors */}
          {genError && !generating && (
            genError?.type === 'weather_stale' ? (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/6 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <Cloud size={14} className="text-amber-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm text-amber-400 font-medium">Weather context is stale</div>
                    <div className="text-xs text-slate-400 mt-1">{genError.message}</div>
                  </div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={handleGenerateWithoutWeather}
                    className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors px-3 py-1.5 rounded-lg bg-white/5 border border-white/10"
                  >
                    <Send size={11} /> Continue without weather
                  </button>
                  <div className="text-xs text-slate-600 self-center">
                    or refresh the weather panel above and try again
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 p-4 flex items-start gap-3">
                <AlertCircle size={16} className="text-rose-400 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <div className="text-sm text-rose-400 font-medium">Generation failed</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {typeof genError === 'string' ? genError : genError?.message || 'Unknown error'}
                  </div>
                  <button onClick={handleGenerateCopy} className="btn-ghost text-xs mt-3 flex items-center gap-1.5">
                    <RefreshCw size={12} /> Try Again
                  </button>
                </div>
              </div>
            )
          )}

          {/* Generated copy — editable fields */}
          {currentCopy && !generating && (
            <div className="card space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200 flex-wrap">
                  {selectedLang} Copy
                  <span className="text-xs text-emerald-400 font-normal">Generated by Agnes AI</span>
                  {currentCopy.editedFields?.length > 0 && (
                    <span className="text-xs text-amber-400 font-normal">
                      · {currentCopy.editedFields.length} field{currentCopy.editedFields.length > 1 ? 's' : ''} edited
                    </span>
                  )}
                  {currentCopy.weatherUsed && (
                    <span className="flex items-center gap-1 text-xs text-sky-400 font-normal">
                      <Cloud size={10} />
                      {currentCopy.weatherUsed.condition}, {currentCopy.weatherUsed.temperature} · {currentCopy.weatherUsed.location}
                    </span>
                  )}
                </div>
                <button
                  onClick={handleGenerateCopy}
                  disabled={generating}
                  className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors disabled:opacity-50"
                  title="Regenerate — your locked brief will not change"
                >
                  <RefreshCw size={12} /> Regenerate
                </button>
              </div>

              <CopyField
                label="Headline"
                value={currentCopy.headline || ''}
                isEdited={isFieldEdited('headline')}
                onEdit={v => handleEditCopyField('headline', v)}
              />
              <CopyField
                label="Sub-headline"
                value={currentCopy.subheadline || ''}
                isEdited={isFieldEdited('subheadline')}
                onEdit={v => handleEditCopyField('subheadline', v)}
              />
              <CopyField
                label="Body"
                value={currentCopy.body || ''}
                multiline
                isEdited={isFieldEdited('body')}
                onEdit={v => handleEditCopyField('body', v)}
              />
              <div className="grid grid-cols-2 gap-4">
                <CopyField
                  label="CTA"
                  value={currentCopy.cta || ''}
                  isEdited={isFieldEdited('cta')}
                  onEdit={v => handleEditCopyField('cta', v)}
                />
                <CopyField
                  label="Email Subject"
                  value={currentCopy.subject || ''}
                  isEdited={isFieldEdited('subject')}
                  onEdit={v => handleEditCopyField('subject', v)}
                />
              </div>

              {/* Per-field edit notice */}
              {currentCopy.editedAt && (
                <p className="text-xs text-slate-600">
                  Last edited {new Date(currentCopy.editedAt).toLocaleTimeString()}.
                  Regenerating will discard edits and re-generate from your locked brief.
                </p>
              )}
            </div>
          )}

          <div className="flex gap-3">
            <button onClick={() => setStep(1)} className="btn-ghost">Back</button>
            <button
              onClick={() => setStep(3)}
              disabled={!currentCopy}
              className={clsx('btn-primary', !currentCopy && 'opacity-40 cursor-not-allowed')}
            >
              Submit for Approval <ChevronRight size={14} />
            </button>
          </div>
        </motion.div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          STEP 3 — APPROVAL
      ══════════════════════════════════════════════════════════════════════ */}
      {step === 3 && (
        <motion.div
          key="step3"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-2xl mx-auto space-y-6"
        >
          {!isApproved ? (
            <>
              <div className="text-center space-y-2">
                <div className="w-20 h-20 mx-auto rounded-full bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
                  <Eye size={32} className="text-violet-400" />
                </div>
                <h2 className="font-display text-2xl font-700 text-slate-100">Review Your Campaign</h2>
                <p className="text-slate-500 text-sm">
                  Confirm the details below. No ads will be published — this saves your locked brief and generated copy.
                </p>
              </div>

              {/* Locked intent summary */}
              <div className="card space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-violet-400 mb-1">
                  <Lock size={11} /> Locked Brief
                </div>
                {intentSummary.map(({ label, value }) => (
                  <div key={label} className="flex justify-between text-sm gap-4">
                    <span className="text-slate-500 shrink-0">{label}</span>
                    <span className="text-slate-200 text-right">{value}</span>
                  </div>
                ))}
              </div>

              {/* Generated copy summary */}
              {generatedContent && Object.keys(generatedContent).length > 0 && (
                <div className="card space-y-4">
                  <div className="text-xs font-medium text-emerald-400 mb-1">Generated Copy</div>
                  {Object.entries(generatedContent).map(([lang, copy]) => (
                    <div key={lang} className="space-y-1.5 pb-3 border-b border-white/5 last:border-0 last:pb-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500 font-medium">{lang}</span>
                        {copy.editedFields?.length > 0 && (
                          <span className="text-xs text-amber-400">
                            · {copy.editedFields.length} field{copy.editedFields.length > 1 ? 's' : ''} edited
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-slate-200 font-medium">{copy.headline}</div>
                      <div className="text-xs text-slate-500">{copy.subject}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/8 border border-amber-500/20 text-xs text-amber-400/80">
                <Info size={12} className="mt-0.5 shrink-0" />
                No ad platform integrations are connected. Saving stores this brief and copy locally — nothing is published or scheduled.
              </div>

              <div className="flex gap-3 justify-center">
                <button onClick={() => setStep(2)} className="btn-ghost">Back to Copy</button>
                <button
                  onClick={approveCampaign}
                  className="btn-primary bg-emerald-600 hover:bg-emerald-500"
                >
                  <CheckCircle2 size={15} /> Save Campaign Brief
                </button>
              </div>
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center space-y-4"
            >
              <div className="w-20 h-20 mx-auto rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
                <CheckCircle2 size={32} className="text-emerald-400" />
              </div>
              <h2 className="font-display text-2xl font-700 text-emerald-400">Brief Saved</h2>
              <p className="text-slate-400 text-sm">
                Your locked brief and generated copy have been saved to this browser.
                Head to the AI Team to chat with your specialists using this context.
              </p>
              <div className="flex items-start gap-2 p-3 rounded-xl bg-white/5 border border-white/8 text-xs text-slate-600 text-left max-w-sm mx-auto">
                <Info size={12} className="mt-0.5 shrink-0" />
                No ads have been created or published. Campaign persistence beyond this browser session is not yet implemented.
              </div>
            </motion.div>
          )}
        </motion.div>
      )}
    </div>
  );
}
