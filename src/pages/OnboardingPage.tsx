import React, {useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Camera, Check, Database, Loader2} from 'lucide-react';
import {BrandLogo} from '../components/BrandLogo';
import {SetupGuideModal} from '../components/SetupGuideModal';
import {useApp} from '../contexts/AppContext';
import {ActivityType} from '../types/database';
import {extractErrorMessage} from '../utils/format';

const SPORTS: Array<{value: ActivityType; label: string}> = [
  {value: 'running', label: 'Running'},
  {value: 'cycling', label: 'Cycling'},
  {value: 'hiking', label: 'Hiking'},
  {value: 'walking', label: 'Walking'},
];

export const OnboardingPage: React.FC = () => {
  const {authUser, profile, completeOnboarding} = useApp();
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
  const [location, setLocation] = useState(profile?.location || '');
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
        location,
        bio,
        preferredActivities: preferred,
        avatarFile,
      });
      navigate('/home');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save athlete profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] py-10 px-4">
      <div className="max-w-xl mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <BrandLogo size="md" />
          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5 text-[#FC4C02]" />
            <span>SQL Setup Guide</span>
          </button>
        </div>
        <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8">
          <h1 className="font-display text-3xl font-bold text-zinc-950">
            Set up your athlete profile
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Customize your profile photo and select your preferred sports.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800 space-y-2">
                <p>{error}</p>
                {error.includes('supabase/migrations') && (
                  <button
                    type="button"
                    onClick={() => setSetupOpen(true)}
                    className="font-semibold underline text-red-900"
                  >
                    View SQL migration instructions
                  </button>
                )}
              </div>
            )}

            {/* Avatar Upload */}
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-zinc-100 border border-zinc-200 overflow-hidden flex items-center justify-center shrink-0">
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
                <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold text-zinc-900 cursor-pointer transition-colors">
                  <span>Upload Profile Photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                <p className="text-[11px] text-zinc-500 mt-1">JPG, PNG or WebP up to 5 MB</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="San Francisco, CA"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Bio
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell fellow athletes what you are training for..."
                className="w-full p-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:border-[#FC4C02]"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-zinc-700 mb-2">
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
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-50'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 text-[#FC4C02]" />}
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
