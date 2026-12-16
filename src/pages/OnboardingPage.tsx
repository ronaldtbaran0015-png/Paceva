import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Check, Database, Loader2, LocateFixed } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { SetupGuideModal } from '../components/SetupGuideModal';
import { PlaceAutocompleteInput } from '../components/PlaceAutocompleteInput';
import { useApp } from '../contexts/AppContext';
import { useLocation } from '../contexts/LocationContext';
import { ActivityType } from '../types/database';
import { extractErrorMessage } from '../utils/format';

const SPORTS: Array<{ value: ActivityType; label: string }> = [
  { value: 'running', label: 'Running' },
  { value: 'cycling', label: 'Cycling' },
  { value: 'hiking', label: 'Hiking' },
  { value: 'walking', label: 'Walking' },
];

export const OnboardingPage: React.FC = () => {
  const { authUser, profile, completeOnboarding } = useApp();
  const {
    activeCoords,
    locationMeta,
    isDetecting,
    detectCurrentLocation,
    setManualLocation,
  } = useLocation();
  const navigate = useNavigate();

  const metaName =
    (authUser?.user_metadata?.full_name as string | undefined) ||
    (authUser?.user_metadata?.name as string | undefined) ||
    '';
  const emailPrefix = authUser?.email
    ? authUser.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase()
    : '';
  const metaUsername =
    (authUser?.user_metadata?.username as string | undefined) || emailPrefix;
  const metaAvatar =
    (authUser?.user_metadata?.avatar_url as string | undefined) ||
    (authUser?.user_metadata?.picture as string | undefined) ||
    null;

  const [fullName, setFullName] = useState(profile?.full_name || metaName);
  const [username, setUsername] = useState(profile?.username || metaUsername);
  const [location, setLocation] = useState(
    profile?.location || locationMeta?.displayLabel || ''
  );
  const [prefCoords, setPrefCoords] = useState<{ lat: number; lng: number } | null>(
    activeCoords
  );
  const [bio, setBio] = useState(profile?.bio || '');
  const [preferred, setPreferred] = useState<ActivityType[]>(
    profile?.preferred_activities?.length ? profile.preferred_activities : ['running']
  );
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(metaAvatar);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  const toggleSport = (sport: ActivityType) => {
    setPreferred((prev) =>
      prev.includes(sport)
        ? prev.length > 1
          ? prev.filter((s) => s !== sport)
          : prev
        : [...prev, sport]
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleDetectLocation = async () => {
    setError('');
    const coords = await detectCurrentLocation();
    if (coords) {
      setPrefCoords(coords);
    }
  };

  const resolvedLocationText = location || locationMeta?.displayLabel || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUsername = username.trim().toLowerCase();
    if (!fullName.trim() || !cleanUsername) {
      setError('Name and username are required.');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setError('Username must be 3-24 characters (letters, numbers, or underscores only).');
      return;
    }
    setSaving(true);
    try {
      await completeOnboarding({
        fullName,
        username: cleanUsername,
        location: resolvedLocationText,
        bio,
        preferredActivities: preferred,
        avatarFile,
        preferredLatitude: prefCoords?.lat ?? activeCoords?.lat ?? null,
        preferredLongitude: prefCoords?.lng ?? activeCoords?.lng ?? null,
        preferredLocationLabel: resolvedLocationText || null,
      });
      navigate('/home');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save athlete profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-zinc-950 py-10 px-4">
      <div className="max-w-xl mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <BrandLogo size="md" />
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white inline-flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5 text-[#FC4C02]" />
            <span>SQL Setup Guide</span>
          </button>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          <h1 className="font-display text-3xl font-bold text-zinc-950 dark:text-white">
            Set up your athlete profile
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Customize your profile photo, local region, and preferred sports.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-medium text-red-800 dark:text-red-200 space-y-2">
                <p>{error}</p>
                {error.includes('supabase/migrations') && (
                  <button
                    type="button"
                    onClick={() => setSetupOpen(true)}
                    className="font-semibold underline"
                  >
                    View SQL migration instructions
                  </button>
                )}
              </div>
            )}

            {/* Avatar Upload */}
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 overflow-hidden flex items-center justify-center shrink-0">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Profile preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera className="w-6 h-6 text-zinc-400" />
                )}
              </div>
              <div>
                <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer transition-colors">
                  <span>Upload Profile Photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  JPG, PNG or WebP up to 5 MB
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Your City / Training Location
                </label>
                <button
                  type="button"
                  onClick={() => void handleDetectLocation()}
                  disabled={isDetecting}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#FC4C02] hover:underline disabled:opacity-50"
                >
                  {isDetecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3.5 h-3.5" />
                  )}
                  <span>Detect my location</span>
                </button>
              </div>
              <PlaceAutocompleteInput
                placeholder="Search your city, town, or neighborhood..."
                biasCoords={activeCoords}
                onPlaceSelected={async ({ coords, meta }) => {
                  await setManualLocation(coords, meta);
                  setPrefCoords(coords);
                  setLocation(meta.displayLabel || meta.formattedAddress || '');
                }}
              />
              <input
                type="text"
                value={resolvedLocationText}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City, Country"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Bio
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell fellow athletes what you are training for..."
                className="w-full p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Preferred Activities
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SPORTS.map((sport) => {
                  const active = preferred.includes(sport.value);
                  return (
                    <button
                      key={sport.value}
                      type="button"
                      onClick={() => toggleSport(sport.value)}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-zinc-950 dark:bg-[#FC4C02] text-white border-zinc-950 dark:border-[#FC4C02]'
                          : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 text-[#FC4C02] dark:text-white" />}
                      <span>{sport.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{saving ? 'Saving Profile...' : 'Continue to Home Feed'}</span>
            </button>
          </form>
        </div>
      </div>
      <SetupGuideModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
};
