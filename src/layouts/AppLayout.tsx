import React, {useState} from 'react';
import {Link, NavLink, Outlet, useLocation} from 'react-router-dom';
import {
  Bell,
  Compass,
  Home,
  CircleDot,
  Trophy,
  User,
  Database,
} from 'lucide-react';
import {BrandLogo} from '../components/BrandLogo';
import {Avatar} from '../components/Avatar';
import {SetupGuideModal} from '../components/SetupGuideModal';
import {useApp} from '../contexts/AppContext';

export const AppLayout: React.FC = () => {
  const {profile, unreadCount, isDemoMode, isSupabaseConfigured} = useApp();
  const location = useLocation();
  const [setupOpen, setSetupOpen] = useState(false);

  const navItems = [
    {to: '/home', label: 'Home', icon: Home},
    {to: '/explore', label: 'Explore', icon: Compass},
    {to: '/record', label: 'Record', icon: CircleDot, primary: true},
    {to: '/challenges', label: 'Challenges', icon: Trophy},
    {to: '/profile', label: 'Profile', icon: User},
  ];

  const isRecordRoute = location.pathname === '/record';

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-zinc-200 z-30">
        <div className="h-16 px-6 flex items-center border-b border-zinc-100">
          <Link to="/home" aria-label="PULSERA Home">
            <BrandLogo size="md" />
          </Link>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1.5" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.primary) {
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({isActive}) =>
                    `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#E04402] text-white shadow-sm'
                        : 'bg-[#FC4C02] text-white hover:bg-[#E04402]'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>Record Activity</span>
                </NavLink>
              );
            }
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({isActive}) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950'
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <NavLink
            to="/notifications"
            className={({isActive}) =>
              `flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950'
              }`
            }
          >
            <span className="flex items-center gap-3">
              <Bell className="w-5 h-5 shrink-0" />
              <span>Notifications</span>
            </span>
            {unreadCount > 0 && (
              <span className="font-mono-num text-xs font-semibold text-[#FC4C02]">
                {unreadCount}
              </span>
            )}
          </NavLink>
        </nav>

        {/* Bottom Profile & Mode Box */}
        <div className="p-4 border-t border-zinc-100 space-y-3">
          {isDemoMode && !isSupabaseConfigured && (
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-left hover:bg-zinc-100 transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
                <Database className="w-3.5 h-3.5 text-[#FC4C02] shrink-0" />
                <span>Demo Mode · Local Data</span>
              </div>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Connect Supabase for live sync
              </p>
            </button>
          )}

          {profile && (
            <Link
              to="/profile"
              className="flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-50 transition-colors"
            >
              <Avatar
                src={profile.avatar_url}
                name={profile.full_name || profile.username}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-950 truncate">
                  {profile.full_name || profile.username}
                </p>
                <p className="text-[11px] text-zinc-500 truncate">@{profile.username}</p>
              </div>
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-zinc-200 px-4 flex items-center justify-between">
        <Link to="/home" aria-label="PULSERA Home">
          <BrandLogo size="sm" />
        </Link>

        <div className="flex items-center gap-2">
          {isDemoMode && !isSupabaseConfigured && (
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="min-h-[40px] px-2.5 text-xs font-medium text-zinc-600 hover:text-zinc-950"
            >
              Demo Mode
            </button>
          )}

          <Link
            to="/notifications"
            className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-700 hover:bg-zinc-100"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FC4C02] text-white font-mono-num text-[10px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-10 min-w-0">
        <div
          className={
            isRecordRoute || location.pathname === '/explore'
              ? 'w-full'
              : 'max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8'
          }
        >
          <Outlet />
        </div>
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-zinc-200 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.primary) {
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className="flex flex-col items-center justify-center -mt-3"
                  aria-label="Record GPS Activity"
                >
                  {({isActive}) => (
                    <>
                      <span
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-md transition-transform active:scale-95 ${
                          isActive
                            ? 'bg-zinc-950 text-white'
                            : 'bg-[#FC4C02] text-white'
                        }`}
                      >
                        <Icon className="w-6 h-6" />
                      </span>
                      <span className="text-[10px] font-semibold text-zinc-900 mt-0.5 whitespace-nowrap">
                        {item.label}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            }

            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({isActive}) =>
                  `min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    isActive ? 'text-[#FC4C02]' : 'text-zinc-500 hover:text-zinc-900'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium whitespace-nowrap">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <SetupGuideModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
};
