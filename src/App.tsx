import React from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AlertTriangle, X } from 'lucide-react';
import { MapsProvider, useMapsStatus } from './components/MapsProvider';
import { LocationProvider } from './contexts/LocationContext';
import { AppProvider, useApp } from './contexts/AppContext';
import { RecordingProvider } from './contexts/RecordingContext';
import { AppLayout } from './layouts/AppLayout';
import { ToastContainer } from './components/Toast';
import { OfflineIndicator } from './components/OfflineIndicator';
import { WelcomePage } from './pages/WelcomePage';
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignUpPage,
} from './pages/AuthPages';
import { OnboardingPage } from './pages/OnboardingPage';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { RecordPage } from './pages/RecordPage';
import { ChallengesPage } from './pages/ChallengesPage';
import { ProfilePage } from './pages/ProfilePage';
import { ActivityDetailPage } from './pages/ActivityDetailPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { RouteDetailPage } from './pages/RouteDetailPage';

const QuotaExceededBanner: React.FC = () => {
  const { quotaExceeded, dismissQuotaBanner } = useMapsStatus();
  if (!quotaExceeded) return null;

  return (
    <div
      role="alert"
      className="sticky top-0 z-[80] bg-amber-950 text-amber-50 border-b border-amber-800 px-4 py-2.5 text-xs sm:text-sm"
    >
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Google Maps demo quota exceeded. Some map, autocomplete, or geocoding requests are temporarily paused.{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noreferrer"
              className="underline font-semibold text-amber-200 hover:text-white"
            >
              Learn how to switch to your own Google Cloud project key
            </a>
            .
          </span>
        </div>
        <button
          type="button"
          onClick={dismissQuotaBanner}
          aria-label="Dismiss quota notice"
          className="p-1 text-amber-200 hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const ProtectedRoute: React.FC = () => {
  const { loadingAuth, authUser, needsOnboarding } = useApp();

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-zinc-950 flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-300 border-t-[#FC4C02] animate-spin" />
      </div>
    );
  }

  if (!authUser) {
    return <Navigate to="/" replace />;
  }

  if (needsOnboarding) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
};

const OnboardingRoute: React.FC = () => {
  const { loadingAuth, authUser, profile } = useApp();

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-zinc-950 flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-300 border-t-[#FC4C02] animate-spin" />
      </div>
    );
  }

  if (!authUser) return <Navigate to="/login" replace />;
  if (profile) return <Navigate to="/home" replace />;

  return <OnboardingPage />;
};

const PublicOnlyHomeRedirect: React.FC = () => {
  const { loadingAuth, authUser, needsOnboarding } = useApp();
  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-white dark:bg-zinc-950 flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-300 border-t-[#FC4C02] animate-spin" />
      </div>
    );
  }
  if (authUser) {
    return <Navigate to={needsOnboarding ? '/onboarding' : '/home'} replace />;
  }
  return <WelcomePage />;
};

export default function App() {
  return (
    <MapsProvider>
      <LocationProvider>
        <AppProvider>
          <RecordingProvider>
            <BrowserRouter>
              <QuotaExceededBanner />
              <ToastContainer />
              <OfflineIndicator />
              <Routes>
                <Route path="/" element={<PublicOnlyHomeRedirect />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignUpPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/onboarding" element={<OnboardingRoute />} />

                <Route element={<ProtectedRoute />}>
                  <Route element={<AppLayout />}>
                    <Route path="/home" element={<HomePage />} />
                    <Route path="/explore" element={<ExplorePage />} />
                    <Route path="/record" element={<RecordPage />} />
                    <Route path="/challenges" element={<ChallengesPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/profile/:id" element={<ProfilePage />} />
                    <Route path="/athlete/:id" element={<ProfilePage />} />
                    <Route path="/activity/:id" element={<ActivityDetailPage />} />
                    <Route path="/route/:id" element={<RouteDetailPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </RecordingProvider>
        </AppProvider>
      </LocationProvider>
    </MapsProvider>
  );
}
