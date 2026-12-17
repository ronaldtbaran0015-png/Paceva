import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  Compass,
  Home,
  CircleDot,
  Trophy,
  User,
  Settings,
  AlertCircle,
  Loader2,
  Pause,
  Play,
  Radio,
  ArrowRight,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Avatar } from '../components/Avatar';
import { TopSearchBars } from '../components/TopSearchBars';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../contexts/AppContext';
import { useRecording } from '../contexts/RecordingContext';
import { formatDistanceKm, formatDuration } from '../utils/format';

export const AppLayout: React.FC = () => {
  const {
    profile,
    userSettings,
    unreadCount,
    incomingFollowRequests,
    reactivateAccountAction,
    showToast,
  } = useApp();
  const {
    status: recordingStatus,
    elapsedSeconds,
    distanceMeters,
    isActiveWorkout,
    pauseRecording,
    resumeRecording,
  } = useRecording();
  const location = useLocation();
  const [reactivating, setReactivating] = useState(false);
  const prevPathRef = useRef<string>(location.pathname);

  const navItems = [
    { to: '/home', label: 'Home', icon: Home },
    { to: '/explore', label: 'Explore', icon: Compass },
    { to: '/record', label: 'Record', icon: CircleDot, primary: true },
    { to: '/challenges', label: 'Challenges', icon: Trophy },
    { to: '/profile', label: 'Profile', icon: User },
  ];

  const isRecordRoute = location.pathname === '/record';
  const showTopSearchBars =
    location.pathname === '/home' ||
    location.pathname === '/explore' ||
    location.pathname === '/challenges';
  const totalNotifBadge = unreadCount + incomingFollowRequests.length;

  // Warn / notify user immediately when navigating away from Record while a workout is active
  useEffect(() => {
    const prevPath = prevPathRef.current;
    prevPathRef.current = location.pathname;
    if (prevPath === '/record' && location.pathname !== '/record' && isActiveWorkout) {
      showToast(
        'info',
        recordingStatus === 'paused'
          ? 'Workout is paused in the background. Tap the live banner to return.'
          : 'Run timer & GPS are still active in the background! Tap Return to Run anytime.'
      );
    }
  }, [isActiveWorkout, location.pathname, recordingStatus, showToast]);

  const handleReactivate = async () => {
    setReactivating(true);
    try {
      await reactivateAccountAction();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to reactivate account.');
    } finally {
      setReactivating(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 z-30">
        <div className="h-16 px-6 flex items-center border-b border-zinc-100 dark:border-zinc-800">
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
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#E04402] text-white shadow-sm'
                        : 'bg-[#FC4C02] text-white hover:bg-[#E04402]'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="flex-1">Record Activity</span>
                  {isActiveWorkout && (
                    <span className="font-mono-num text-[11px] font-bold bg-white/20 px-1.5 py-0.5 rounded-md">
                      {formatDuration(elapsedSeconds)}
                    </span>
                  )}
                </NavLink>
              );
            }
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:text-zinc-950 dark:hover:text-white'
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
            className={({ isActive }) =>
              `flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:text-zinc-950 dark:hover:text-white'
              }`
            }
          >
            <span className="flex items-center gap-3">
              <Bell className="w-5 h-5 shrink-0" />
              <span>Notifications</span>
            </span>
            {totalNotifBadge > 0 && (
              <span className="font-mono-num text-xs font-semibold text-[#FC4C02]">
                {totalNotifBadge}
              </span>
            )}
          </NavLink>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:text-zinc-950 dark:hover:text-white'
              }`
            }
          >
            <Settings className="w-5 h-5 shrink-0" />
            <span>Settings</span>
          </NavLink>
        </nav>

        {/* Bottom Profile & Install App Box */}
        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
          <PWAInstallButton variant="sidebar" />
          {profile && (
            <Link
              to="/profile"
              className="flex items-center gap-3 p-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <Avatar
                src={profile.avatar_url}
                name={profile.full_name || profile.username}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate">
                  {profile.full_name || profile.username}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  @{profile.username}
                </p>
              </div>
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar */}
      <header className="lg:hidden sticky top-0 z-40 h-14 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 flex items-center justify-between">
        <Link to="/home" aria-label="PULSERA Home">
          <BrandLogo size="sm" />
        </Link>

        <div className="flex items-center gap-1">
          <PWAInstallButton variant="compact" />
          <Link
            to="/settings"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Profile Settings"
          >
            <Settings className="w-5 h-5" />
          </Link>

          <Link
            to="/notifications"
            className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {totalNotifBadge > 0 && (
              <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FC4C02] text-white font-mono-num text-[10px] font-bold flex items-center justify-center">
                {totalNotifBadge > 9 ? '9+' : totalNotifBadge}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-10 min-w-0 flex flex-col">
        {/* Dual Top Search Bars — visible only on Home, Explore, and Challenges */}
        {showTopSearchBars && (
          <div className="relative z-30 lg:sticky lg:top-0 lg:z-30">
            <TopSearchBars />
          </div>
        )}

        {/* Deactivated Account Reactivation Banner */}
        {profile?.is_deactivated && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 sm:px-6 py-3">
            <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-sm text-amber-900 dark:text-amber-100">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Your PULSERA profile is currently deactivated and hidden from other athletes.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleReactivate()}
                disabled={reactivating}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-900 dark:bg-amber-600 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-50 shrink-0"
              >
                {reactivating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Reactivate My Account
              </button>
            </div>
          </div>
        )}

        {/* Active Background Workout Banner — shown on all non-Record screens */}
        {isActiveWorkout && !isRecordRoute && (
          <div
            role="status"
            className="bg-zinc-950 dark:bg-zinc-900 text-white border-b border-zinc-800 px-4 sm:px-6 py-2.5"
          >
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Radio className="w-4 h-4 text-[#FC4C02] shrink-0" />
                <span className="text-xs font-semibold truncate">
                  {recordingStatus === 'paused'
                    ? 'Workout Paused'
                    : recordingStatus === 'requesting_permission'
                    ? 'Acquiring GPS'
                    : 'Workout Recording'}
                </span>
                <span className="text-zinc-500">·</span>
                <span className="font-mono-num text-xs font-bold text-[#FC4C02]">
                  {formatDuration(elapsedSeconds)}
                </span>
                <span className="text-zinc-500">·</span>
                <span className="font-mono-num text-xs text-zinc-200">
                  {formatDistanceKm(distanceMeters, 2, userSettings.distance_unit)}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {recordingStatus === 'recording' && (
                  <button
                    type="button"
                    onClick={pauseRecording}
                    className="min-h-[34px] px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </button>
                )}
                {recordingStatus === 'paused' && (
                  <button
                    type="button"
                    onClick={resumeRecording}
                    className="min-h-[34px] px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Resume</span>
                  </button>
                )}
                <Link
                  to="/record"
                  className="min-h-[34px] px-3.5 rounded-lg bg-[#FC4C02] hover:bg-[#E04402] text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <span>Return to Run</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}

        <div
          className={
            isRecordRoute || location.pathname === '/explore'
              ? 'w-full flex-1 flex flex-col'
              : 'max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 flex-1'
          }
        >
          <Outlet />
        </div>
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-safe"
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
                  {({ isActive }) => (
                    <>
                      <span
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-md transition-transform active:scale-95 ${
                          isActive
                            ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                            : 'bg-[#FC4C02] text-white'
                        }`}
                      >
                        <Icon className="w-6 h-6" />
                      </span>
                      <span className="text-[10px] font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 whitespace-nowrap">
                        {isActiveWorkout ? formatDuration(elapsedSeconds) : item.label}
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
                className={({ isActive }) =>
                  `min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    isActive
                      ? 'text-[#FC4C02]'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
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
    </div>
  );
};
