import { useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, CalendarPlus, Sparkles } from 'lucide-react';
import { DEMO_SCHEDULE_EVENTS } from '../data/campaigns';
import { AGENTS } from '../data/agents';
import { AgentAvatar } from '../components/ui';
import clsx from 'clsx';

const EVENT_COLORS = {
  launch: { dot: 'bg-emerald-400', label: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5' },
  publish: { dot: 'bg-violet-400', label: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/5' },
  email: { dot: 'bg-cyan-400', label: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5' },
  test: { dot: 'bg-amber-400', label: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/5' },
  review: { dot: 'bg-slate-400', label: 'text-slate-400', border: 'border-slate-500/30', bg: 'bg-slate-500/5' },
  optimize: { dot: 'bg-rose-400', label: 'text-rose-400', border: 'border-rose-500/30', bg: 'bg-rose-500/5' },
  approval: { dot: 'bg-pink-400', label: 'text-pink-400', border: 'border-pink-500/30', bg: 'bg-pink-500/5' },
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year, month) {
  return new Date(year, month, 1).getDay();
}

export default function ScheduleCalendar() {
  const now = new Date();
  const [currentMonth, setCurrentMonth] = useState(now.getMonth());
  const [currentYear] = useState(now.getFullYear());
  const [selectedDay, setSelectedDay] = useState(null);
  const [demoMode, setDemoMode] = useState(false);

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDay = getFirstDayOfMonth(currentYear, currentMonth);

  const allEvents = demoMode ? DEMO_SCHEDULE_EVENTS : [];

  const eventsForDay = (day) => {
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return allEvents.filter(e => e.date === dateStr);
  };

  const selectedEvents = selectedDay ? eventsForDay(selectedDay) : [];

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="section-label mb-2">Planning</div>
          <h1 className="font-display text-3xl lg:text-4xl font-800 text-slate-100">
            Campaign <span className="text-gradient-violet">Schedule</span>
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setDemoMode(v => !v)}
            className={clsx(
              'px-3 py-1.5 rounded-lg text-xs font-medium border transition-all duration-200',
              demoMode
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                : 'bg-white/5 border-white/10 text-slate-500 hover:text-slate-300'
            )}
          >
            {demoMode ? '✦ Demo Data' : 'Preview Demo'}
          </button>
          <button className="btn-primary text-sm flex items-center gap-2">
            <CalendarPlus size={14} /> Add Event
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Calendar */}
        <div className="lg:col-span-2 card">
          {/* Month nav */}
          <div className="flex items-center justify-between mb-6">
            <button
              onClick={() => setCurrentMonth(m => Math.max(0, m - 1))}
              className="p-2 rounded-xl hover:bg-white/5 text-slate-400 hover:text-slate-200 transition-colors"
            >
              <ChevronLeft size={18} />
            </button>
            <h2 className="font-display text-xl font-700 text-slate-100">
              {MONTHS[currentMonth]} {currentYear}
            </h2>
            <button
              onClick={() => setCurrentMonth(m => Math.min(11, m + 1))}
              className="p-2 rounded-xl hover:bg-white/5 text-slate-400 hover:text-slate-200 transition-colors"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 mb-2">
            {DAYS.map(d => (
              <div key={d} className="text-center text-xs font-medium text-slate-600 py-1">{d}</div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-1">
            {/* Empty cells for first day */}
            {Array.from({ length: firstDay }).map((_, i) => (
              <div key={`empty-${i}`} className="h-12 lg:h-16" />
            ))}

            {/* Days */}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
              const events = eventsForDay(day);
              const hasEvents = events.length > 0;
              const isSelected = selectedDay === day;
              const isToday = day === 1; // Demo

              return (
                <motion.button
                  key={day}
                  whileHover={{ scale: 1.05 }}
                  onClick={() => setSelectedDay(day === selectedDay ? null : day)}
                  className={clsx(
                    'h-12 lg:h-16 rounded-xl flex flex-col items-center justify-start pt-2 transition-all duration-200 relative',
                    isSelected ? 'bg-violet-600/30 ring-1 ring-violet-500/50' :
                    hasEvents ? 'bg-white/5 hover:bg-white/8' :
                    'hover:bg-white/5'
                  )}
                >
                  <span className={clsx(
                    'text-xs font-medium',
                    isToday ? 'text-violet-400' :
                    isSelected ? 'text-violet-300' :
                    hasEvents ? 'text-slate-200' :
                    'text-slate-600'
                  )}>
                    {day}
                  </span>
                  {hasEvents && (
                    <div className="flex gap-0.5 mt-1">
                      {events.slice(0, 3).map((e, i) => (
                        <div
                          key={i}
                          className={`w-1.5 h-1.5 rounded-full ${EVENT_COLORS[e.type]?.dot || 'bg-slate-400'}`}
                        />
                      ))}
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-3 mt-5 pt-5 border-t border-white/5">
            {Object.entries(EVENT_COLORS).map(([type, c]) => (
              <div key={type} className="flex items-center gap-1.5 text-xs text-slate-500">
                <div className={`w-2 h-2 rounded-full ${c.dot}`} />
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </div>
            ))}
          </div>
        </div>

        {/* Sidebar — events */}
        <div className="card flex flex-col">
          <div className="section-label mb-4">
            {selectedDay ? `Events — July ${selectedDay}` : 'All Scheduled Events'}
          </div>

          {/* Empty prompt when no demo and no day selected */}
          {!demoMode && !selectedDay && (
            <div className="flex flex-col items-center justify-center flex-1 gap-3 py-8 text-center">
              <CalendarPlus size={28} className="text-slate-600" />
              <div className="text-sm text-slate-600 max-w-[160px]">
                Schedule campaign events to see them here
              </div>
              <button
                onClick={() => setDemoMode(true)}
                className="btn-ghost text-xs flex items-center gap-1.5 mt-1"
              >
                <Sparkles size={12} /> Preview Demo
              </button>
            </div>
          )}

          <div className="space-y-3 flex-1 overflow-y-auto no-scrollbar">
            {(selectedDay ? selectedEvents : allEvents).map((event, i) => {
              const c = EVENT_COLORS[event.type] || EVENT_COLORS.review;
              const agent = AGENTS.find(a => a.id === event.agentId);
              return (
                <motion.div
                  key={event.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className={`p-3 rounded-xl border ${c.border} ${c.bg}`}
                >
                  <div className="flex items-start gap-2">
                    <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${c.dot}`} />
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs font-medium ${c.label}`}>{event.type.toUpperCase()}</div>
                      <div className="text-sm font-medium text-slate-200 mt-0.5">{event.title}</div>
                      <div className="flex items-center gap-2 mt-2">
                        {agent && <AgentAvatar agentId={event.agentId} size="sm" showStatus={false} />}
                        <span className="text-xs text-slate-500">{event.channel}</span>
                        <span className="text-xs text-slate-600 ml-auto">{event.date.slice(8)}. Jul</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}

            {selectedDay && selectedEvents.length === 0 && (
              <div className="text-sm text-slate-600 text-center py-8">
                No events on this day
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
