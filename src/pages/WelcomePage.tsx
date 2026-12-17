import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Database, MapPin, Trophy, Activity } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { SetupGuideModal } from '../components/SetupGuideModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useApp } from '../contexts/AppContext';

export const WelcomePage: React.FC = () => {
  const { isSupabaseConfigured } = useApp();
  const [setupOpen, setSetupOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" aria-label="PULSERA">
            <BrandLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-300">
            <a href="#tracking" className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              GPS Tracking
            </a>
            <a href="#routes" className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Routes
            </a>
            <a href="#challenges" className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Challenges
            </a>
            {isSupabaseConfigured ? (
              <Link to="/login" className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
                Sign In
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Backend Setup
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="compact" />
            {isSupabaseConfigured ? (
              <Link
                to="/signup"
                className="px-4 py-2.5 min-h-[44px] inline-flex items-center rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors whitespace-nowrap shrink-0"
              >
                Get Started
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="px-4 py-2.5 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors whitespace-nowrap shrink-0"
              >
                <Database className="w-4 h-4" />
                <span>Setup Backend</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-semibold tracking-[0.16em] text-[#FC4C02]">
            MOVE. TRACK. CONNECT.
          </p>
          <h1
            className="font-display text-5xl sm:text-6xl font-extrabold text-zinc-950 dark:text-white tracking-tight leading-[0.95] mt-3"
            style={{ textWrap: 'balance' }}
          >
            Every kilometer mapped. Every effort shared.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-xl">
            Record real-time GPS runs, rides, walks, and hikes anchored to your live location. Discover nearby routes, manage privacy zones, and compete on verified challenges.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {isSupabaseConfigured ? (
              <>
                <Link
                  to="/signup"
                  className="px-6 py-3.5 min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>Create Athlete Account</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/login"
                  className="px-6 py-3.5 min-h-[48px] rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center whitespace-nowrap"
                >
                  Sign In
                </Link>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="px-6 py-3.5 min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Database className="w-4 h-4" />
                <span>Configure Supabase Credentials</span>
              </button>
            )}
          </div>

          {!isSupabaseConfigured && (
            <div className="mt-6 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              <span className="font-semibold text-zinc-900 dark:text-zinc-200">
                Supabase credentials not detected.
              </span>{' '}
              Configure <code className="font-mono bg-zinc-200/70 dark:bg-zinc-800 px-1 py-0.5 rounded">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono bg-zinc-200/70 dark:bg-zinc-800 px-1 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code> to enable authentication, database persistence, storage, and realtime features.
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <div className="relative rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 h-72 sm:h-96 lg:h-full min-h-[340px]">
            <img
              src="/src/assets/images/welcome_runner_hero_1797387480041.jpg"
              alt="Distance runner striding along a scenic road at sunrise"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-zinc-950/20 to-transparent flex items-end p-6">
              <div className="grid grid-cols-3 gap-6 text-white w-full max-w-md">
                <div>
                  <p className="text-[11px] text-zinc-300">GPS Telemetry</p>
                  <p className="font-mono-num text-lg sm:text-xl font-bold mt-0.5">Live</p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-300">Privacy</p>
                  <p className="font-mono-num text-lg sm:text-xl font-bold mt-0.5">Blur Zones</p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-300">Discovery</p>
                  <p className="font-mono-num text-lg sm:text-xl font-bold mt-0.5">PostGIS</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Strip */}
      <section className="border-t border-zinc-200 dark:border-zinc-800 bg-[#FAFAFA] dark:bg-zinc-900/50 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div id="tracking" className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6">
            <MapPin className="w-6 h-6 text-[#FC4C02]" />
            <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white mt-3">
              Live GPS Telemetry
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Browser Geolocation tracking centered on your real coordinates with GPS noise filtering, split paces, pause/resume, and home privacy blur zones.
            </p>
          </div>

          <div id="routes" className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6">
            <Compass className="w-6 h-6 text-[#FC4C02]" />
            <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white mt-3">
              Location-Aware Discovery
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Find nearby running, walking, cycling, and hiking routes powered by PostGIS spatial search and Google Maps Platform autocomplete.
            </p>
          </div>

          <div id="challenges" className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6">
            <Trophy className="w-6 h-6 text-[#FC4C02]" />
            <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white mt-3">
              Verified Challenges
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Create or join daily, weekly, and monthly challenges where leaderboard standings sync automatically from saved workouts.
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#FC4C02]" />
            <span className="font-semibold text-zinc-900 dark:text-white">PULSERA</span>
            <span>·</span>
            <span>MOVE. TRACK. CONNECT.</span>
          </div>
          <span>© {new Date().getFullYear()} PULSERA</span>
        </div>
      </footer>

      <SetupGuideModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
};
