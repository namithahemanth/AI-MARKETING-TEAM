import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, Users, PlusCircle, Images, TrendingUp,
  Zap, CalendarDays, ShieldCheck, Sparkles, Menu, X,
  LogOut, Settings, ChevronRight, Lightbulb
} from 'lucide-react';
import { useState } from 'react';
import clsx from 'clsx';
import { useAuth } from '../context/AuthContext';
import { useBusiness } from '../context/BusinessContext';
import MuseVoice from './MuseVoice';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/team', label: 'AI Team', icon: Users },
  { to: '/campaigns/new', label: 'New Campaign', icon: PlusCircle },
  { to: '/gallery', label: 'Asset Gallery', icon: Images },
  { to: '/revenue', label: 'Revenue Intel', icon: TrendingUp },
  { to: '/optimize', label: 'Optimization', icon: Zap },
  { to: '/schedule', label: 'Schedule', icon: CalendarDays },
  { to: '/ideas', label: 'Ideas Library', icon: Lightbulb },
  { to: '/control', label: 'Control Centre', icon: ShieldCheck },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { profile } = useBusiness();

  // Derive display info from the real business profile (falls back gracefully)
  const businessName = profile?.businessName || user?.name || 'Your Business';
  const businessInitial = businessName.charAt(0).toUpperCase();
  // No campaigns launched yet — real count will come with campaign persistence
  const activeCampaigns = 0;

  const handleSignOut = () => {
    setUserMenuOpen(false);
    signOut();
    navigate('/signin');
  };

  const handleEditProfile = () => {
    setUserMenuOpen(false);
    // Allow re-entering onboarding to update profile
    navigate('/onboarding');
  };

  return (
    <div className="flex h-screen overflow-hidden bg-ink-950">
      {/* Sidebar */}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 w-64 flex flex-col glass border-r border-white/5 transition-transform duration-300 lg:relative lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-6 py-6 border-b border-white/5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-cyan-500 flex items-center justify-center">
            <Sparkles size={16} className="text-white" />
          </div>
          <div>
            <div className="font-display font-700 text-slate-100 text-sm leading-none">MUSE</div>
            <div className="text-xs text-slate-500 mt-0.5">AI Marketing Studio</div>
          </div>
          <button
            className="ml-auto lg:hidden text-slate-400 hover:text-slate-200"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        {/* Business card — now uses real profile */}
        <div className="px-4 py-3 mx-4 mt-4 rounded-xl bg-white/5 border border-white/8">
          <div className="text-xs text-slate-500 mb-1">Active Business</div>
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-slate-200 truncate">{businessName}</div>
            {profile?.businessStage && (
              <span className="text-xs text-slate-600 capitalize ml-2 shrink-0">{profile.businessStage}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-slow" />
            <span className="text-xs text-emerald-400">{activeCampaigns} campaigns active</span>
          </div>
          {profile?.industry && (
            <div className="text-xs text-slate-600 mt-1">{profile.industry}</div>
          )}
        </div>

        {/* Onboarding progress indicator */}
        {profile && (profile.onboardingStep ?? 0) < 5 && (
          <button
            onClick={() => { setSidebarOpen(false); navigate('/onboarding'); }}
            className="mx-4 mt-3 px-3 py-2 rounded-xl bg-violet-600/15 border border-violet-500/20 text-xs text-violet-300 flex items-center gap-2 hover:bg-violet-600/25 transition-colors"
          >
            <div className="flex-1 text-left">
              <div className="font-medium">Complete setup</div>
              <div className="text-violet-400/70">Step {(profile.onboardingStep ?? 0) + 1} of 5</div>
            </div>
            <ChevronRight size={12} />
          </button>
        )}

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto no-scrollbar">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group',
                  isActive
                    ? 'bg-violet-600/20 text-violet-300 border border-violet-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    size={16}
                    className={clsx(
                      'transition-colors',
                      isActive ? 'text-violet-400' : 'text-slate-500 group-hover:text-slate-300'
                    )}
                  />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Demo badge */}
        <div className="px-4 pb-4">
          <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-400 text-center">
            ✦ Demo Data — Not Live
          </div>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="h-14 flex items-center gap-4 px-6 border-b border-white/5 glass shrink-0">
          <button
            className="lg:hidden text-slate-400 hover:text-slate-200"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="flex-1" />

          {/* User menu */}
          <div className="relative">
            <button
              onClick={() => setUserMenuOpen(v => !v)}
              className="flex items-center gap-2 hover:bg-white/5 rounded-xl px-2 py-1.5 transition-colors"
            >
              <div className="text-xs text-slate-500 hidden sm:block">{businessName}</div>
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-rose-500 flex items-center justify-center text-xs font-bold text-white">
                {businessInitial}
              </div>
            </button>

            <AnimatePresence>
              {userMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full mt-2 w-52 glass-strong rounded-2xl py-2 z-[60] border border-white/10"
                >
                  <div className="px-4 py-2 border-b border-white/5 mb-1">
                    <div className="text-sm font-medium text-slate-200">{user?.name}</div>
                    <div className="text-xs text-slate-500 truncate">{user?.email}</div>
                  </div>
                  <button
                    onClick={handleEditProfile}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-colors"
                  >
                    <Settings size={14} /> Edit Business Profile
                  </button>
                  <button
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-400 hover:text-rose-300 hover:bg-rose-500/5 transition-colors"
                  >
                    <LogOut size={14} /> Sign Out
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        {/* Click-outside to close user menu — sits below the dropdown (z-[59]) so it catches outside clicks */}
        {userMenuOpen && (
          <div className="fixed inset-0 z-[59]" onClick={() => setUserMenuOpen(false)} />
        )}

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="min-h-full"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Persistent MUSE Voice — available on every studio page */}
      <MuseVoice />
    </div>
  );
}
