import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Eye, EyeOff, Loader2 } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { SetupGuideModal } from '../components/SetupGuideModal';
import { useApp } from '../contexts/AppContext';
import * as authService from '../services/supabase/auth';
import { extractErrorMessage } from '../utils/format';

export const LoginPage: React.FC = () => {
  const { signIn, isSupabaseConfigured } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      await signIn(email, password);
      navigate('/home');
    } catch (err) {
      setError(extractErrorMessage(err, 'Sign in failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Sign in to PULSERA" subtitle="Continue tracking your routes and training.">
      {!isSupabaseConfigured ? (
        <SupabaseMissingNotice />
      ) : (
        <div className="space-y-5">
          <SocialAuthButtons onError={setError} />

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-700" />
            <span className="px-3 text-[11px] font-medium text-zinc-400">
              or continue with email
            </span>
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-700" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <FormError message={error} />}
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="athlete@pulsera.app"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs font-medium text-[#FC4C02] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="login-password"
                required
                autoComplete="current-password"
                value={password}
                onChange={setPassword}
                placeholder="Enter your password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
            </button>

            <p className="text-center text-xs text-zinc-600 dark:text-zinc-400 pt-1">
              New to PULSERA?{' '}
              <Link to="/signup" className="font-semibold text-[#FC4C02] hover:underline">
                Create an account
              </Link>
            </p>
          </form>
        </div>
      )}
    </AuthShell>
  );
};

export const SignUpPage: React.FC = () => {
  const { signUp, isSupabaseConfigured } = useApp();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [confirmMessage, setConfirmMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setConfirmMessage('');

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setError('Username must be 3-24 characters using letters, numbers, or underscores.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await signUp({
        email,
        password,
        fullName,
        username: cleanUsername,
      });
      if (res.needsEmailConfirmation) {
        setConfirmMessage(
          'Registration received! Please check your email inbox to confirm your address before signing in.'
        );
      } else {
        navigate('/onboarding');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create account.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your athlete account"
      subtitle="Start logging GPS workouts and connecting with athletes."
    >
      {!isSupabaseConfigured ? (
        <SupabaseMissingNotice />
      ) : confirmMessage ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-900 dark:text-emerald-200">
            {confirmMessage}
          </div>
          <Link
            to="/login"
            className="w-full min-h-[48px] rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-sm font-semibold flex items-center justify-center"
          >
            Go to Sign In
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          <SocialAuthButtons onError={setError} />

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-700" />
            <span className="px-3 text-[11px] font-medium text-zinc-400">
              or sign up with email
            </span>
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-700" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <FormError message={error} />}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="signup-name" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Full name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
              <div>
                <label htmlFor="signup-username" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Username
                </label>
                <input
                  id="signup-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="alex_rivera"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Email address
              </label>
              <input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="athlete@pulsera.app"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Password
              </label>
              <PasswordInput
                id="signup-password"
                required
                autoComplete="new-password"
                minLength={6}
                value={password}
                onChange={setPassword}
                placeholder="At least 6 characters"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{loading ? 'Creating account...' : 'Create Account'}</span>
            </button>

            <p className="text-center text-xs text-zinc-600 dark:text-zinc-400 pt-1">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#FC4C02] hover:underline">
                Sign In
              </Link>
            </p>
          </form>
        </div>
      )}
    </AuthShell>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const { isSupabaseConfigured } = useApp();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authService.sendPasswordResetEmail(email);
      setSent(true);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to send reset email.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="Enter your email and we will send a recovery link.">
      {!isSupabaseConfigured ? (
        <SupabaseMissingNotice />
      ) : sent ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-900 dark:text-emerald-200">
            Recovery instructions sent to <span className="font-semibold">{email}</span>.
          </div>
          <Link
            to="/login"
            className="w-full min-h-[48px] rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-sm font-semibold flex items-center justify-center"
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <FormError message={error} />}
          <div>
            <label htmlFor="reset-email" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="athlete@pulsera.app"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Send Reset Link</span>
          </button>
        </form>
      )}
    </AuthShell>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { showToast } = useApp();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await authService.updateUserPassword(password);
      showToast('success', 'Password updated.');
      navigate('/home');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Choose a new password" subtitle="Enter a strong password for your athlete account.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <FormError message={error} />}
        <div>
          <label htmlFor="new-pw" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
            New password
          </label>
          <PasswordInput
            id="new-pw"
            required
            minLength={6}
            value={password}
            onChange={setPassword}
            placeholder="At least 6 characters"
          />
        </div>
        <div>
          <label htmlFor="confirm-pw" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
            Confirm password
          </label>
          <PasswordInput
            id="confirm-pw"
            required
            minLength={6}
            value={confirm}
            onChange={setConfirm}
            placeholder="Repeat new password"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>Update Password</span>
        </button>
      </form>
    </AuthShell>
  );
};

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
}

const PasswordInput: React.FC<PasswordInputProps> = ({
  id,
  value,
  onChange,
  placeholder,
  required,
  minLength,
  autoComplete,
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        className="absolute right-0 top-0 bottom-0 w-11 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white rounded-r-xl"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};

const SocialAuthButtons: React.FC<{ onError: (msg: string) => void }> = ({ onError }) => {
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'facebook' | null>(null);
  const [iframeAuthUrl, setIframeAuthUrl] = useState<{
    provider: 'Google' | 'Facebook';
    url: string;
  } | null>(null);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleOAuth = async (provider: 'google' | 'facebook') => {
    onError('');
    setIframeAuthUrl(null);
    setLoadingProvider(provider);
    try {
      const data = await authService.signInWithOAuthProvider(provider, {
        skipBrowserRedirect: isInIframe,
      });
      if (isInIframe && data?.url) {
        setIframeAuthUrl({
          provider: provider === 'google' ? 'Google' : 'Facebook',
          url: data.url,
        });
      }
    } catch (err) {
      onError(
        extractErrorMessage(
          err,
          `Unable to sign in with ${provider === 'google' ? 'Google' : 'Facebook'}.`
        )
      );
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        disabled={loadingProvider !== null}
        onClick={() => void handleOAuth('google')}
        className="w-full min-h-[46px] px-4 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-sm font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
      >
        {loadingProvider === 'google' ? (
          <Loader2 className="w-4 h-4 animate-spin text-zinc-600" />
        ) : (
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
        )}
        <span>Continue with Google</span>
      </button>

      <button
        type="button"
        disabled={loadingProvider !== null}
        onClick={() => void handleOAuth('facebook')}
        className="w-full min-h-[46px] px-4 rounded-xl bg-[#1877F2] text-white text-sm font-semibold hover:bg-[#166FE5] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
      >
        {loadingProvider === 'facebook' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <svg className="w-4 h-4 shrink-0 fill-white" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
          </svg>
        )}
        <span>Continue with Facebook</span>
      </button>

      {iframeAuthUrl && (
        <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-200 space-y-2">
          <p className="leading-relaxed">
            {iframeAuthUrl.provider} sign-in cannot open inside the preview iframe. Continue in a new browser tab:
          </p>
          <a
            href={iframeAuthUrl.url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 rounded-xl bg-zinc-950 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-800"
          >
            <span>Open {iframeAuthUrl.provider} Sign In</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}
    </div>
  );
};

const AuthShell: React.FC<{ title: string; subtitle: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => (
  <div className="min-h-screen bg-[#FAFAFA] dark:bg-zinc-950 flex flex-col justify-center px-4 py-10">
    <div className="max-w-md w-full mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <Link to="/" aria-label="PULSERA">
          <BrandLogo size="md" />
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </Link>
      </div>
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 shadow-xs">
        <h1 className="font-display text-3xl font-bold text-zinc-950 dark:text-white">{title}</h1>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  </div>
);

const FormError: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-medium text-red-800 dark:text-red-200">
    {message}
  </div>
);

const SupabaseMissingNotice: React.FC = () => {
  const [setupOpen, setSetupOpen] = useState(false);
  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
        Live Supabase authentication requires <code className="font-mono text-xs">VITE_SUPABASE_URL</code> and{' '}
        <code className="font-mono text-xs">VITE_SUPABASE_ANON_KEY</code>.
      </div>
      <button
        type="button"
        onClick={() => setSetupOpen(true)}
        className="w-full min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors"
      >
        View Setup Instructions
      </button>
      <SetupGuideModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
};
