import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Sliders,
  Trash2,
  User,
  UserMinus,
  UserX,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  ActivityType,
  ActivityVisibility,
  MapTypePreference,
  PaceUnit,
  ThemePreference,
  UnitSystem,
} from '../types/database';
import * as settingsService from '../services/supabase/settings';
import * as profileService from '../services/supabase/profiles';
import * as followService from '../services/supabase/follows';
import * as activityService from '../services/supabase/activities';
import { detectBrowserLanguage, extractErrorMessage } from '../utils/format';

type SettingsTab = 'account' | 'security' | 'privacy' | 'notifications' | 'preferences';

interface SettingsMenuItem {
  id: SettingsTab;
  label: string;
  subtitle: string;
  group: 'account' | 'app';
  icon: React.ComponentType<{ className?: string }>;
}

const SETTINGS_MENU_ITEMS: SettingsMenuItem[] = [
  {
    id: 'account',
    label: 'Account',
    subtitle: 'Profile photo, name, email, bio & account lifecycle',
    group: 'account',
    icon: User,
  },
  {
    id: 'security',
    label: 'Password & Security',
    subtitle: 'Password, two-factor authenticator & active sessions',
    group: 'account',
    icon: KeyRound,
  },
  {
    id: 'privacy',
    label: 'Privacy',
    subtitle: 'Private profile, home zone, followers & blocked users',
    group: 'account',
    icon: Lock,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    subtitle: 'Kudos, comments, follow requests & milestone alerts',
    group: 'app',
    icon: Bell,
  },
  {
    id: 'preferences',
    label: 'Preferences',
    subtitle: 'Distance units, map type, theme, language & weekly goals',
    group: 'app',
    icon: Sliders,
  },
];

const VALID_TABS = new Set<SettingsTab>([
  'account',
  'security',
  'privacy',
  'notifications',
  'preferences',
]);

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    authUser,
    profile,
    userSettings,
    incomingFollowRequests,
    blockedUsers,
    updateMyProfile,
    updateSettings,
    editActivity,
    respondFollowRequestAction,
    removeFollowerAction,
    unblockUserAction,
    reactivateAccountAction,
    refreshAllData,
    logout,
    showToast,
  } = useApp();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialParam = searchParams.get('tab') as SettingsTab | null;
  const [activeTab, setActiveTab] = useState<SettingsTab | null>(
    initialParam && VALID_TABS.has(initialParam) ? initialParam : null
  );

  const selectTab = (tab: SettingsTab | null) => {
    setActiveTab(tab);
    if (tab) {
      setSearchParams({ tab }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  useEffect(() => {
    const param = searchParams.get('tab') as SettingsTab | null;
    if (param && VALID_TABS.has(param)) {
      setActiveTab(param);
    } else if (!param) {
      setActiveTab(null);
    }
  }, [searchParams]);

  // Account Tab state
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [email, setEmail] = useState(authUser?.email ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [dob, setDob] = useState(profile?.date_of_birth ?? '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletePhrase, setDeletePhrase] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Security Tab state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [mfaFactors, setMfaFactors] = useState<
    Array<{ id: string; friendly_name?: string; status: string }>
  >([]);
  const [enrollingMfa, setEnrollingMfa] = useState(false);
  const [pendingMfa, setPendingMfa] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  // Privacy Tab state
  const [isPrivate, setIsPrivate] = useState(Boolean(profile?.is_private));
  const [showLocation, setShowLocation] = useState(
    profile?.profile_visibility_details?.show_location ?? true
  );
  const [showBio, setShowBio] = useState(
    profile?.profile_visibility_details?.show_bio ?? true
  );
  const [showStats, setShowStats] = useState(
    profile?.profile_visibility_details?.show_stats ?? true
  );
  const [homePrivacyRadius, setHomePrivacyRadius] = useState<0 | 200 | 500 | 1000>(
    profile?.home_privacy_radius_meters ?? 0
  );
  const [myFollowers, setMyFollowers] = useState<followService.FollowAthleteSummary[]>([]);
  const [myOwnActivities, setMyOwnActivities] = useState<
    Awaited<ReturnType<typeof activityService.fetchUserActivities>>
  >([]);

  // Preferences Tab local goal state
  const [goalDistInput, setGoalDistInput] = useState(() =>
    userSettings.distance_unit === 'mi'
      ? (userSettings.weekly_distance_goal_meters / 1609.344).toFixed(1)
      : (userSettings.weekly_distance_goal_meters / 1000).toFixed(1)
  );
  const [goalDurMins, setGoalDurMins] = useState(() =>
    String(Math.round(userSettings.weekly_duration_goal_seconds / 60))
  );

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name);
      setUsername(profile.username);
      setPhone(profile.phone ?? '');
      setBio(profile.bio ?? '');
      setDob(profile.date_of_birth ?? '');
      setIsPrivate(profile.is_private);
      setShowLocation(profile.profile_visibility_details?.show_location ?? true);
      setShowBio(profile.profile_visibility_details?.show_bio ?? true);
      setShowStats(profile.profile_visibility_details?.show_stats ?? true);
      setHomePrivacyRadius(profile.home_privacy_radius_meters ?? 0);
    }
  }, [profile]);

  useEffect(() => {
    if (authUser?.email) setEmail(authUser.email);
  }, [authUser?.email]);

  const loadSecurityAndPrivacyLists = useCallback(async () => {
    if (!profile) return;
    try {
      const [factorsData, followers, ownActs] = await Promise.all([
        settingsService.listMfaFactors().catch(() => null),
        followService.fetchFollowersList(profile.id).catch(() => []),
        activityService.fetchUserActivities(profile.id, profile.id).catch(() => []),
      ]);
      if (factorsData?.totp) {
        setMfaFactors(
          factorsData.totp.map((f) => ({
            id: f.id,
            friendly_name: f.friendly_name,
            status: f.status,
          }))
        );
      }
      setMyFollowers(followers);
      setMyOwnActivities(ownActs);
    } catch {
      // Ignore transient errors
    }
  }, [profile]);

  useEffect(() => {
    void loadSecurityAndPrivacyLists();
  }, [loadSecurityAndPrivacyLists]);

  const isPasswordAccount = Boolean(
    authUser?.identities?.some((i) => i.provider === 'email') ||
      authUser?.app_metadata?.providers?.includes('email')
  );

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const normalizedUser = username.trim().toLowerCase();
    if (!fullName.trim() || !normalizedUser) {
      showToast('error', 'Full name and username are required.');
      return;
    }

    setSavingAccount(true);
    try {
      if (normalizedUser !== profile.username) {
        const available = await profileService.isUsernameAvailable(
          normalizedUser,
          profile.id
        );
        if (!available) {
          showToast('error', 'That username is already taken.');
          setSavingAccount(false);
          return;
        }
      }

      await updateMyProfile(
        {
          full_name: fullName.trim(),
          username: normalizedUser,
          phone: phone.trim() || null,
          bio: bio.trim(),
          date_of_birth: dob || null,
        },
        { avatarFile, coverFile }
      );
      setAvatarFile(null);
      setCoverFile(null);

      if (authUser?.email && email.trim() && email.trim() !== authUser.email) {
        await settingsService.updateEmailWithVerification(email.trim());
        showToast(
          'info',
          'Confirmation email sent to your new address. Verify it to complete the email change.'
        );
      }
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not update account settings.'));
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDeactivate = async () => {
    if (!profile) return;
    setDeactivating(true);
    try {
      await settingsService.deactivateAccount(profile.id);
      await refreshAllData();
      setDeactivateOpen(false);
      showToast('info', 'Your account is now deactivated and hidden from other athletes.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to deactivate account.'));
    } finally {
      setDeactivating(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordAccount && deletePhrase.trim().toUpperCase() !== 'DELETE') {
      showToast('error', 'Type DELETE to confirm permanent account deletion.');
      return;
    }
    setDeletingAccount(true);
    try {
      await settingsService.deleteAccountVerified({
        email: authUser?.email,
        password: deletePassword,
        isPasswordAccount,
      });
      setDeleteModalOpen(false);
      showToast('info', 'Your account has been permanently deleted.');
      navigate('/', { replace: true });
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to delete account.'));
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser?.email) return;
    if (newPassword.length < 8) {
      showToast('error', 'New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('error', 'New password and confirmation do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await settingsService.changePasswordWithReauth({
        email: authUser.email,
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('success', 'Password updated.');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to change password.'));
    } finally {
      setChangingPassword(false);
    }
  };

  const handleStartMfaEnroll = async () => {
    setEnrollingMfa(true);
    try {
      const data = await settingsService.enrollTotpMfa('PULSERA Authenticator');
      setPendingMfa({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Unable to initialize authenticator setup.'));
    } finally {
      setEnrollingMfa(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingMfa || !mfaCode.trim()) return;
    setVerifyingMfa(true);
    try {
      await settingsService.verifyTotpMfa(pendingMfa.factorId, mfaCode);
      setPendingMfa(null);
      setMfaCode('');
      await loadSecurityAndPrivacyLists();
      showToast('success', 'Two-factor authentication enabled!');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Invalid verification code.'));
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleSavePrivacyProfile = async () => {
    if (!profile) return;
    await updateMyProfile({
      is_private: isPrivate,
      home_privacy_radius_meters: homePrivacyRadius,
      profile_visibility_details: {
        show_location: showLocation,
        show_bio: showBio,
        show_stats: showStats,
      },
    });
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    const dNum = Number(goalDistInput);
    const mNum = Number(goalDurMins);
    if (!Number.isFinite(dNum) || dNum < 0 || !Number.isFinite(mNum) || mNum < 0) {
      showToast('error', 'Enter valid positive numbers for weekly goals.');
      return;
    }
    const meters =
      userSettings.distance_unit === 'mi'
        ? Math.round(dNum * 1609.344)
        : Math.round(dNum * 1000);
    await updateSettings({
      weekly_distance_goal_meters: meters,
      weekly_duration_goal_seconds: Math.round(mNum * 60),
    });
  };

  const activeItem = SETTINGS_MENU_ITEMS.find((item) => item.id === activeTab) ?? null;
  const accountItems = SETTINGS_MENU_ITEMS.filter((item) => item.group === 'account');
  const appItems = SETTINGS_MENU_ITEMS.filter((item) => item.group === 'app');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header Bar */}
      {activeItem ? (
        <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-zinc-200/80 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => selectTab(null)}
            className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ChevronLeft className="w-4 h-4 text-zinc-500" />
            <span>Settings</span>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 truncate">
              {activeItem.label}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {activeItem.subtitle}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-zinc-50 leading-none">
                Settings
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Select a menu card to manage your account, security, privacy, notifications, and preferences.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS CARD MENU HUB */}
      {!activeTab && (
        <div className="space-y-6">
          {/* Athlete Identity Card */}
          <button
            type="button"
            onClick={() => selectTab('account')}
            className="w-full text-left bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex items-center justify-between gap-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <Avatar
                src={profile?.avatar_url}
                name={profile?.full_name || profile?.username || 'A'}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-base font-bold text-zinc-950 dark:text-zinc-50 truncate">
                  {profile?.full_name || profile?.username || 'PULSERA Athlete'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  @{profile?.username || 'athlete'}
                  {authUser?.email ? ` · ${authUser.email}` : ''}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-zinc-400 shrink-0" />
          </button>

          {/* Responsive Grouped Settings Menu Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Group 1: Account & Safety */}
            <section className="space-y-2.5">
              <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Account &amp; Safety
              </h2>
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
                {accountItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className="w-full min-h-[68px] px-4 py-3.5 flex items-center justify-between gap-3.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 text-[#FC4C02]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                            {item.label}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Group 2: Notifications & Preferences */}
            <section className="space-y-2.5">
              <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Alerts &amp; App Preferences
              </h2>
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
                {appItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className="w-full min-h-[68px] px-4 py-3.5 flex items-center justify-between gap-3.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 active:bg-zinc-100 dark:active:bg-zinc-800 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 text-[#FC4C02]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                            {item.label}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Install App to Home Screen Card */}
          <PWAInstallButton variant="card" />

          {/* Session Card Action */}
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full min-h-[52px] px-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50/70 dark:hover:bg-red-950/20 flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>
        </div>
      )}

      {/* ACTIVE SETTINGS SECTION PANEL */}
      {activeTab && (
        <div className="space-y-6">
          {/* 1. ACCOUNT TAB */}
          {activeTab === 'account' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveAccount}
                className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4"
              >
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Account &amp; Athlete Profile
                </h2>

                <div className="flex flex-wrap items-center gap-4">
                  <Avatar
                    src={profile?.avatar_url}
                    name={profile?.full_name || profile?.username || 'A'}
                    size="lg"
                  />
                  <div className="flex flex-wrap gap-2">
                    <label className="min-h-[38px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer">
                      <Camera className="w-4 h-4 text-[#FC4C02]" />
                      <span>{avatarFile ? avatarFile.name : 'Upload Avatar'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
                        className="sr-only"
                      />
                    </label>
                    <label className="min-h-[38px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer">
                      <Camera className="w-4 h-4 text-zinc-500" />
                      <span>{coverFile ? coverFile.name : 'Upload Cover'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Phone Number (Optional)
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 555 0199"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Bio
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="min-h-[42px] px-5 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] disabled:opacity-50"
                  >
                    {savingAccount ? 'Saving...' : 'Save Account Changes'}
                  </button>
                </div>
              </form>

              {/* Deactivate & Delete */}
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-red-200 dark:border-red-900/50 p-5 sm:p-6 space-y-4">
                <h3 className="text-sm font-bold text-red-600 dark:text-red-400">
                  Account Lifecycle &amp; Danger Zone
                </h3>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      {profile?.is_deactivated ? 'Account Deactivated' : 'Deactivate Account'}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Temporarily hides your profile and activities from other athletes until you reactivate.
                    </p>
                  </div>
                  {profile?.is_deactivated ? (
                    <button
                      type="button"
                      onClick={() => void reactivateAccountAction()}
                      className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold shrink-0"
                    >
                      Reactivate Account
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeactivateOpen(true)}
                      className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 shrink-0"
                    >
                      Deactivate
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                      Delete Account Permanently
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Erases your profile, GPS workouts, routes, photos, comments, and authentication credentials.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(true)}
                    className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Account</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. PASSWORD & SECURITY TAB */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              <form
                onSubmit={handleChangePassword}
                className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4"
              >
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Change Password
                </h2>
                {!isPasswordAccount && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    You signed in via an external OAuth provider. Set or manage your password via your identity provider or Forgot Password.
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="min-h-[40px] px-4 rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {changingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>

              {/* Two-Factor Authentication */}
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                      Two-Factor Authentication (TOTP)
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Protect your account with an authenticator app code.
                    </p>
                  </div>
                  {!pendingMfa && (
                    <button
                      type="button"
                      disabled={enrollingMfa}
                      onClick={() => void handleStartMfaEnroll()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] disabled:opacity-50"
                    >
                      {enrollingMfa ? 'Preparing...' : 'Set Up Authenticator'}
                    </button>
                  )}
                </div>

                {mfaFactors.length > 0 && (
                  <div className="space-y-2">
                    {mfaFactors.map((factor) => (
                      <div
                        key={factor.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                            {factor.friendly_name || 'Authenticator App'}
                          </p>
                          <p className="text-zinc-500 capitalize">Status: {factor.status}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void settingsService
                              .unenrollMfaFactor(factor.id)
                              .then(() => loadSecurityAndPrivacyLists())
                              .then(() => showToast('info', 'Authenticator factor removed.'))
                              .catch((err) =>
                                showToast(
                                  'error',
                                  extractErrorMessage(err, 'Could not remove MFA factor.')
                                )
                              )
                          }
                          className="text-red-600 font-semibold hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {pendingMfa && (
                  <form
                    onSubmit={handleVerifyMfa}
                    className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3"
                  >
                    <p className="text-xs text-zinc-700 dark:text-zinc-300">
                      Scan this QR code with your authenticator app or enter the secret key manually, then enter the 6-digit code below.
                    </p>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <img
                        src={pendingMfa.qrCode}
                        alt="Authenticator QR Code"
                        className="w-36 h-36 bg-white p-2 rounded-xl border border-zinc-200"
                      />
                      <div className="space-y-2 flex-1 w-full">
                        <p className="text-[11px] font-mono bg-white dark:bg-zinc-900 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 break-all">
                          {pendingMfa.secret}
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            value={mfaCode}
                            onChange={(e) => setMfaCode(e.target.value)}
                            placeholder="123456"
                            className="flex-1 min-h-[40px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm font-mono"
                          />
                          <button
                            type="submit"
                            disabled={verifyingMfa}
                            className="min-h-[40px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold"
                          >
                            {verifyingMfa ? 'Verifying...' : 'Verify'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                )}
              </div>

              {/* Active Session & Login Management */}
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <h3 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Active Session &amp; Devices
                </h3>
                <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                  <p>
                    Signed in as{' '}
                    <strong className="text-zinc-950 dark:text-zinc-100">
                      {authUser?.email}
                    </strong>
                  </p>
                  {authUser?.last_sign_in_at && (
                    <p>
                      Last sign-in:{' '}
                      {new Date(authUser.last_sign_in_at).toLocaleString()}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void settingsService
                        .signOutOtherSessions()
                        .then(() =>
                          showToast('success', 'Signed out of all other sessions.')
                        )
                        .catch((err) =>
                          showToast('error', extractErrorMessage(err, 'Action failed.'))
                        )
                    }
                    className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    Sign Out Other Devices
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="min-h-[40px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out This Device</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. PRIVACY TAB */}
          {activeTab === 'privacy' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Account &amp; Profile Visibility
                </h2>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#FC4C02]"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-zinc-950 dark:text-zinc-100 block">
                      Private Athlete Account
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Athletes must send a follow request and be approved before seeing your bio, stats, or activities.
                    </span>
                  </div>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Default Activity Visibility
                    </label>
                    <select
                      value={userSettings.default_activity_visibility}
                      onChange={(e) =>
                        void updateSettings({
                          default_activity_visibility: e.target.value as ActivityVisibility,
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    >
                      <option value="public">Public (Everyone)</option>
                      <option value="followers">Followers Only</option>
                      <option value="private">Private (Only Me)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Home Location Privacy Zone
                    </label>
                    <select
                      value={homePrivacyRadius}
                      onChange={(e) =>
                        setHomePrivacyRadius(
                          Number(e.target.value) as 0 | 200 | 500 | 1000
                        )
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    >
                      <option value={0}>Off (Show exact route start/end)</option>
                      <option value={200}>Hide 200m around start/end</option>
                      <option value={500}>Hide 500m around start/end</option>
                      <option value={1000}>Hide 1,000m around start/end</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Profile Details Visible to Visitors
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <label className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showLocation}
                        onChange={(e) => setShowLocation(e.target.checked)}
                        className="w-4 h-4 accent-[#FC4C02]"
                      />
                      <span>Show Location</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showBio}
                        onChange={(e) => setShowBio(e.target.checked)}
                        className="w-4 h-4 accent-[#FC4C02]"
                      />
                      <span>Show Bio</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showStats}
                        onChange={(e) => setShowStats(e.target.checked)}
                        className="w-4 h-4 accent-[#FC4C02]"
                      />
                      <span>Show Training Stats</span>
                    </label>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleSavePrivacyProfile()}
                    className="min-h-[40px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402]"
                  >
                    Save Privacy Settings
                  </button>
                </div>
              </div>

              {/* Follow Requests & Followers Management */}
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Follow Requests ({incomingFollowRequests.length}) &amp; Followers ({myFollowers.length})
                </h3>

                {incomingFollowRequests.length > 0 && (
                  <div className="space-y-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                    {incomingFollowRequests.map((req) => (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-orange-50/50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={req.requester?.avatar_url}
                            name={
                              req.requester?.full_name || req.requester?.username || 'A'
                            }
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                              {req.requester?.full_name || req.requester?.username}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              @{req.requester?.username}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void respondFollowRequestAction(req.id, 'accept')}
                            className="min-h-[32px] px-3 rounded-lg bg-[#FC4C02] text-white text-xs font-semibold"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => void respondFollowRequestAction(req.id, 'decline')}
                            className="min-h-[32px] px-3 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-xs font-semibold"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {myFollowers.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    You do not have any followers yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {myFollowers.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-zinc-100 dark:border-zinc-800"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={f.avatar_url}
                            name={f.full_name || f.username}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                              {f.full_name || f.username}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              @{f.username}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void removeFollowerAction(f.id).then(() =>
                              setMyFollowers((prev) => prev.filter((item) => item.id !== f.id))
                            )
                          }
                          className="min-h-[32px] px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-red-600 inline-flex items-center gap-1"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Hide Specific Activities */}
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3">
                <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Hide Specific Activities
                </h3>
                {myOwnActivities.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Record an activity first to manage per-activity feed visibility.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {myOwnActivities.map((act) => (
                      <div
                        key={act.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-zinc-100 dark:border-zinc-800 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                            {act.title}
                          </p>
                          <p className="text-[11px] text-zinc-500 capitalize">
                            {act.activity_type} · {act.visibility}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void editActivity(act.id, { is_hidden: !act.is_hidden }).then(() =>
                              setMyOwnActivities((prev) =>
                                prev.map((a) =>
                                  a.id === act.id ? { ...a, is_hidden: !a.is_hidden } : a
                                )
                              )
                            )
                          }
                          className={`min-h-[32px] px-3 rounded-lg font-semibold inline-flex items-center gap-1 shrink-0 ${
                            act.is_hidden
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>{act.is_hidden ? 'Hidden (Unhide)' : 'Hide'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Blocked Users */}
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3">
                <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                  Blocked Users ({blockedUsers.length})
                </h3>
                {blockedUsers.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    You have not blocked any athletes.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {blockedUsers.map((bu) => (
                      <div
                        key={bu.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-zinc-100 dark:border-zinc-800"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={bu.blocked_profile?.avatar_url}
                            name={
                              bu.blocked_profile?.full_name ||
                              bu.blocked_profile?.username ||
                              'User'
                            }
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                              {bu.blocked_profile?.full_name ||
                                bu.blocked_profile?.username ||
                                'Blocked Athlete'}
                            </p>
                            <p className="text-[11px] text-zinc-500 truncate">
                              @{bu.blocked_profile?.username || 'athlete'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void unblockUserAction(bu.blocked_id)}
                          className="min-h-[32px] px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Unblock</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50 mb-2">
                Notification Preferences
              </h2>
              {(
                [
                  ['notify_new_followers', 'New Followers', 'When an athlete starts following you'],
                  ['notify_follow_requests', 'Follow Requests', 'When someone requests to follow your private account'],
                  ['notify_kudos', 'Kudos', 'When athletes give kudos to your workouts'],
                  ['notify_comments', 'Comments', 'When athletes comment on your activities'],
                  ['notify_challenges', 'Challenge Updates', 'When you join or complete challenges'],
                  ['notify_achievements', 'Achievement Badges', 'When you unlock distance or climb milestones'],
                  ['notify_announcements', 'System Announcements', 'Product updates and community highlights'],
                ] as const
              ).map(([key, title, subtitle]) => {
                const checked = userSettings[key];
                return (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-100 dark:border-zinc-800 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-950"
                  >
                    <div>
                      <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                        {title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => void updateSettings({ [key]: e.target.checked })}
                      className="w-4 h-4 accent-[#FC4C02]"
                    />
                  </label>
                );
              })}
            </div>
          )}

          {/* 5. PREFERENCES TAB */}
          {activeTab === 'preferences' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Units, Maps &amp; Appearance
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Distance &amp; Elevation Units
                    </label>
                    <select
                      value={userSettings.distance_unit}
                      onChange={(e) =>
                        void updateSettings({
                          distance_unit: e.target.value as UnitSystem,
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    >
                      <option value="km">Metric (km / m / km/h)</option>
                      <option value="mi">Imperial (mi / ft / mph)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Pace Unit
                    </label>
                    <select
                      value={userSettings.pace_unit}
                      onChange={(e) =>
                        void updateSettings({ pace_unit: e.target.value as PaceUnit })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    >
                      <option value="per_km">Minutes per kilometer (min/km)</option>
                      <option value="per_mi">Minutes per mile (min/mi)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Default Sport
                    </label>
                    <select
                      value={userSettings.preferred_activity}
                      onChange={(e) =>
                        void updateSettings({
                          preferred_activity: e.target.value as ActivityType,
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    >
                      <option value="running">Running</option>
                      <option value="walking">Walking</option>
                      <option value="cycling">Cycling</option>
                      <option value="hiking">Hiking</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Map Type
                    </label>
                    <select
                      value={userSettings.map_type}
                      onChange={(e) =>
                        void updateSettings({
                          map_type: e.target.value as MapTypePreference,
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    >
                      <option value="roadmap">Standard Road Map</option>
                      <option value="terrain">Terrain &amp; Topographic</option>
                      <option value="satellite">Satellite</option>
                      <option value="hybrid">Hybrid Satellite</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Appearance Theme
                    </label>
                    <select
                      value={userSettings.theme}
                      onChange={(e) =>
                        void updateSettings({ theme: e.target.value as ThemePreference })
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    >
                      <option value="light">Light Mode</option>
                      <option value="dark">Dark Mode</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Language
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={userSettings.language}
                        onChange={(e) => void updateSettings({ language: e.target.value })}
                        className="flex-1 min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                      >
                        <option value="en">English</option>
                        <option value="es">Español</option>
                        <option value="fr">Français</option>
                        <option value="de">Deutsch</option>
                        <option value="pt">Português</option>
                        <option value="ja">日本語</option>
                        <option value="fil">Filipino</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          void updateSettings({ language: detectBrowserLanguage() })
                        }
                        className="min-h-[42px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold shrink-0"
                      >
                        Detect
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Weekly Fitness Goals */}
              <form
                onSubmit={handleSaveGoals}
                className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4"
              >
                <h3 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Weekly Fitness Goals
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Weekly Distance Target ({userSettings.distance_unit})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={goalDistInput}
                      onChange={(e) => setGoalDistInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Weekly Time Target (minutes)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      value={goalDurMins}
                      onChange={(e) => setGoalDurMins(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Goals</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Deactivate Confirmation */}
      <ConfirmDialog
        open={deactivateOpen}
        title="Deactivate your PULSERA account?"
        description="Your profile, stats, and activities will be hidden from search and feeds until you choose to reactivate."
        confirmLabel="Deactivate Account"
        destructive
        loading={deactivating}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setDeactivateOpen(false)}
      />

      {/* Delete Account Verification Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-red-200 dark:border-red-900/60 max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Permanently Delete Account
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                  This action cannot be undone. All your workouts, routes, comments, and uploaded media will be permanently erased.
                </p>
              </div>
            </div>

            <form onSubmit={handleDeleteAccount} className="space-y-3">
              {isPasswordAccount ? (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Confirm with your current password
                  </label>
                  <input
                    type="password"
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Type DELETE to confirm
                  </label>
                  <input
                    type="text"
                    required
                    value={deletePhrase}
                    onChange={(e) => setDeletePhrase(e.target.value)}
                    placeholder="DELETE"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteModalOpen(false);
                    setDeletePassword('');
                    setDeletePhrase('');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletingAccount}
                  className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
                >
                  {deletingAccount ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
