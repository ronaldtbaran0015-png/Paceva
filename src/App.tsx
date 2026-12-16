import React from 'react';
import {BrowserRouter, Navigate, Outlet, Route, Routes} from 'react-router-dom';
import {AppProvider, useApp} from './contexts/AppContext';
import {AppLayout} from './layouts/AppLayout';
import {ToastContainer} from './components/Toast';
import {WelcomePage} from './pages/WelcomePage';
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignUpPage,
} from './pages/AuthPages';
import {OnboardingPage} from './pages/OnboardingPage';
import {HomePage} from './pages/HomePage';
import {ExplorePage} from './pages/ExplorePage';
import {RecordPage} from './pages/RecordPage';
import {ChallengesPage} from './pages/ChallengesPage';
import {ProfilePage} from './pages/ProfilePage';
import {ActivityDetailPage} from './pages/ActivityDetailPage';
import {NotificationsPage} from './pages/NotificationsPage';

const ProtectedRoute: React.FC = () => {
  const {loadingAuth, isDemoMode, authUser, needsOnboarding} = useApp();

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-300 border-t-[#FC4C02] animate-spin" />
      </div>
    );
  }

  if (!isDemoMode && !authUser) {
    return <Navigate to="/" replace />;
  }

  if (needsOnboarding) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
};

const OnboardingRoute: React.FC = () => {
  const {loadingAuth, isDemoMode, authUser, profile} = useApp();

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-300 border-t-[#FC4C02] animate-spin" />
      </div>
    );
  }

  if (isDemoMode) return <Navigate to="/home" replace />;
  if (!authUser) return <Navigate to="/login" replace />;
  if (profile) return <Navigate to="/home" replace />;

  return <OnboardingPage />;
};

const PublicOnlyHomeRedirect: React.FC = () => {
  const {loadingAuth, isDemoMode, authUser, needsOnboarding} = useApp();
  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-300 border-t-[#FC4C02] animate-spin" />
      </div>
    );
  }
  if (isDemoMode || authUser) {
    return <Navigate to={needsOnboarding ? '/onboarding' : '/home'} replace />;
  }
  return <WelcomePage />;
};

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <ToastContainer />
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
              <Route path="/athlete/:id" element={<ProfilePage />} />
              <Route path="/activity/:id" element={<ActivityDetailPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
