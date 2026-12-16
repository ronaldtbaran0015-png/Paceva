import React, {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {ArrowLeft, Loader2} from 'lucide-react';
import {BrandLogo} from '../components/BrandLogo';
import {useApp} from '../contexts/AppContext';
import * as authService from '../services/supabase/auth';
import {extractErrorMessage} from '../utils/format';

export const LoginPage: React.FC = () => {
  const {signIn, isSupabaseConfigured, enterDemoMode} = useApp();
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
        <SupabaseMissingNotice
          onDemo={() => {
            enterDemoMode();
            navigate('/home');
          }}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <FormError message={error} />}
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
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
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="text-xs font-semibold text-zinc-700">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs font-medium text-[#FC4C02] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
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

          <p className="text-center text-xs text-zinc-600 pt-2">
            New to PULSERA?{' '}
            <Link to="/signup" className="font-semibold text-[#FC4C02] hover:underline">
              Create an account
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
};

export const SignUpPage: React.FC = () => {
  const {signUp, isSupabaseConfigured, enterDemoMode} = useApp();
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
    <AuthShell title="Create your athlete account" subtitle="Start logging GPS workouts and connecting with athletes.">
      {!isSupabaseConfigured ? (
        <SupabaseMissingNotice
          onDemo={() => {
            enterDemoMode();
            navigate('/home');
          }}
        />
      ) : confirmMessage ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
            {confirmMessage}
          </div>
          <Link
            to="/login"
            className="w-full min-h-[48px] rounded-xl bg-zinc-950 text-white text-sm font-semibold flex items-center justify-center"
          >
            Go to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <FormError message={error} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="signup-name" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jordan Reyes"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>
            <div>
              <label htmlFor="signup-username" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Username
              </label>
              <input
                id="signup-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="jordan_reyes"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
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
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              required
              autoComplete="new-password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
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

          <p className="text-center text-xs text-zinc-600 pt-2">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#FC4C02] hover:underline">
              Sign In
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const {isSupabaseConfigured} = useApp();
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
        <FormError message="Supabase is not configured in this environment." />
      ) : sent ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
            Recovery instructions sent to <span className="font-semibold">{email}</span>.
          </div>
          <Link
            to="/login"
            className="w-full min-h-[48px] rounded-xl bg-zinc-950 text-white text-sm font-semibold flex items-center justify-center"
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <FormError message={error} />}
          <div>
            <label htmlFor="reset-email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="athlete@pulsera.app"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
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
  const {showToast} = useApp();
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
          <label htmlFor="new-pw" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            New password
          </label>
          <input
            id="new-pw"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
          />
        </div>
        <div>
          <label htmlFor="confirm-pw" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Confirm password
          </label>
          <input
            id="confirm-pw"
            type="password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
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

const AuthShell: React.FC<{title: string; subtitle: string; children: React.ReactNode}> = ({
  title,
  subtitle,
  children,
}) => (
  <div className="min-h-screen bg-[#FAFAFA] flex flex-col justify-center px-4 py-10">
    <div className="max-w-md w-full mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <Link to="/" aria-label="PULSERA">
          <BrandLogo size="md" />
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </Link>
      </div>
      <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 shadow-xs">
        <h1 className="font-display text-3xl font-bold text-zinc-950">{title}</h1>
        <p className="mt-1.5 text-sm text-zinc-600">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  </div>
);

const FormError: React.FC<{message: string}> = ({message}) => (
  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
    {message}
  </div>
);

const SupabaseMissingNotice: React.FC<{onDemo: () => void}> = ({onDemo}) => (
  <div className="space-y-4">
    <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 text-sm text-zinc-700 leading-relaxed">
      Live Supabase authentication requires <code className="font-mono text-xs">VITE_SUPABASE_URL</code> and{' '}
      <code className="font-mono text-xs">VITE_SUPABASE_ANON_KEY</code>.
    </div>
    <button
      type="button"
      onClick={onDemo}
      className="w-full min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors"
    >
      Continue in Interactive Demo Mode
    </button>
  </div>
);
