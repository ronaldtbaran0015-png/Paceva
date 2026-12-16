import React, {useEffect, useMemo, useState} from 'react';
import {useParams} from 'react-router-dom';
import {
  Award,
  Camera,
  Edit3,
  Lock,
  LogOut,
  MapPin,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {useApp} from '../contexts/AppContext';
import {Avatar} from '../components/Avatar';
import {ActivityCard} from '../components/ActivityCard';
import {ActivityWithDetails, Profile, UserAchievement} from '../types/database';
import {
  extractErrorMessage,
  formatDistanceKm,
  formatDurationHuman,
  formatElevation,
  formatPace,
  sanitizeImageUrl,
} from '../utils/format';

export const ProfilePage: React.FC = () => {
  const {id: routeUserId} = useParams<{id: string}>();
  const {
    profile: myProfile,
    followingIds,
    toggleFollow,
    updateMyProfile,
    logout,
    getProfileByIdUnified,
    getActivitiesForUserUnified,
    getFollowStatsUnified,
    getUserAchievementsUnified,
    showToast,
  } = useApp();

  const targetUserId = routeUserId || myProfile?.id || '';
  const isOwnProfile = Boolean(myProfile && targetUserId === myProfile.id);

  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);
  const [userActivities, setUserActivities] = useState<ActivityWithDetails[]>([]);
  const [followCounts, setFollowCounts] = useState({
    followersCount: 0,
    followingCount: 0,
  });
  const [earnedAchievements, setEarnedAchievements] = useState<UserAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [statRange, setStatRange] = useState<'week' | 'month' | 'all'>('all');

  // Edit profile modal state
  const [editOpen, setEditOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!targetUserId) return;
    let cancelled = false;
    setLoading(true);

    Promise.all([
      getProfileByIdUnified(targetUserId),
      getActivitiesForUserUnified(targetUserId),
      getFollowStatsUnified(targetUserId),
      getUserAchievementsUnified(targetUserId),
    ])
      .then(([prof, acts, counts, achs]) => {
        if (cancelled) return;
        setViewedProfile(prof);
        setUserActivities(acts);
        setFollowCounts(counts);
        setEarnedAchievements(achs);
        if (prof) {
          setFullName(prof.full_name);
          setUsername(prof.username);
          setBio(prof.bio);
          setLocation(prof.location);
          setIsPrivate(prof.is_private);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    targetUserId,
    myProfile,
    followingIds,
    getProfileByIdUnified,
    getActivitiesForUserUnified,
    getFollowStatsUnified,
    getUserAchievementsUnified,
  ]);

  const stats = useMemo(() => {
    const now = Date.now();
    const cutoff =
      statRange === 'week'
        ? now - 7 * 86400 * 1000
        : statRange === 'month'
        ? now - 30 * 86400 * 1000
        : 0;

    const scoped = userActivities.filter(
      (a) => new Date(a.start_time).getTime() >= cutoff
    );

    const totalDistance = scoped.reduce((sum, a) => sum + a.distance_meters, 0);
    const totalSeconds = scoped.reduce((sum, a) => sum + a.moving_time_seconds, 0);
    const totalElevation = scoped.reduce((sum, a) => sum + a.elevation_gain, 0);

    // Personal Records across all activities
    const longestActivity = userActivities.reduce<ActivityWithDetails | null>(
      (best, cur) => (!best || cur.distance_meters > best.distance_meters ? cur : best),
      null
    );
    const fastestRun = userActivities
      .filter((a) => a.activity_type === 'running' && a.average_pace > 0 && a.distance_meters >= 1000)
      .reduce<ActivityWithDetails | null>(
        (best, cur) => (!best || cur.average_pace < best.average_pace ? cur : best),
        null
      );
    const biggestClimb = userActivities.reduce<ActivityWithDetails | null>(
      (best, cur) => (!best || cur.elevation_gain > best.elevation_gain ? cur : best),
      null
    );

    return {
      count: scoped.length,
      totalDistance,
      totalSeconds,
      totalElevation,
      longestActivity,
      fastestRun,
      biggestClimb,
    };
  }, [statRange, userActivities]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !username.trim()) {
      showToast('error', 'Name and username are required.');
      return;
    }
    setSaving(true);
    try {
      await updateMyProfile(
        {
          full_name: fullName.trim(),
          username: username.trim().toLowerCase(),
          bio: bio.trim(),
          location: location.trim(),
          is_private: isPrivate,
        },
        {avatarFile, coverFile}
      );
      setAvatarFile(null);
      setCoverFile(null);
      setEditOpen(false);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not update profile.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-56 bg-zinc-200 rounded-2xl" />
        <div className="h-32 bg-zinc-100 rounded-2xl" />
      </div>
    );
  }

  if (!viewedProfile) {
    return (
      <div className="bg-white rounded-2xl border border-zinc-200 p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950">Athlete not found</h1>
        <p className="mt-1 text-sm text-zinc-600">
          This athlete profile is unavailable or private.
        </p>
      </div>
    );
  }

  const coverUrl = sanitizeImageUrl(viewedProfile.cover_url);
  const isFollowing = followingIds.includes(viewedProfile.id);

  return (
    <div className="space-y-6">
      {/* Profile Hero Card */}
      <section className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        <div className="h-40 sm:h-52 bg-zinc-900 relative">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={`${viewedProfile.full_name} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-900" />
          )}
        </div>

        <div className="px-5 sm:px-6 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10">
            <div className="flex items-end gap-4">
              <div className="rounded-full ring-4 ring-white bg-white">
                <Avatar
                  src={viewedProfile.avatar_url}
                  name={viewedProfile.full_name || viewedProfile.username}
                  size="xl"
                />
              </div>
              <div className="pb-1">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-3xl font-extrabold text-zinc-950 leading-none">
                    {viewedProfile.full_name || viewedProfile.username}
                  </h1>
                  {viewedProfile.is_private && (
                    <Lock className="w-4 h-4 text-zinc-500" aria-label="Private profile" />
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  @{viewedProfile.username}
                  {viewedProfile.location && (
                    <span className="inline-flex items-center gap-1 ml-2">
                      <MapPin className="w-3 h-3" />
                      {viewedProfile.location}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="min-h-[42px] px-4 rounded-xl bg-zinc-100 text-zinc-900 text-xs font-semibold hover:bg-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="min-h-[42px] px-4 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void toggleFollow(viewedProfile.id)}
                  className={`min-h-[44px] px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                    isFollowing
                      ? 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                      : 'bg-[#FC4C02] text-white hover:bg-[#E04402]'
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Follow Athlete</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {viewedProfile.bio && (
            <p className="mt-4 text-sm text-zinc-700 max-w-2xl leading-relaxed">
              {viewedProfile.bio}
            </p>
          )}

          <div className="mt-5 pt-4 border-t border-zinc-100 flex flex-wrap items-center gap-6 text-sm">
            <div>
              <span className="font-mono-num font-bold text-zinc-950">
                {followCounts.followersCount}
              </span>{' '}
              <span className="text-zinc-500 text-xs">Followers</span>
            </div>
            <div>
              <span className="font-mono-num font-bold text-zinc-950">
                {followCounts.followingCount}
              </span>{' '}
              <span className="text-zinc-500 text-xs">Following</span>
            </div>
            <div>
              <span className="font-mono-num font-bold text-zinc-950">
                {userActivities.length}
              </span>{' '}
              <span className="text-zinc-500 text-xs">Activities</span>
            </div>
          </div>
        </div>
      </section>

      {/* Statistics & Personal Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200 p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-sm font-bold text-zinc-950">Training Statistics</h2>
            <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 rounded-xl">
              {(['week', 'month', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setStatRange(r)}
                  className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold capitalize ${
                    statRange === r ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
                  }`}
                >
                  {r === 'all' ? 'All Time' : r === 'week' ? '7 Days' : '30 Days'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-zinc-500">Activities</p>
              <p className="font-mono-num text-2xl font-bold text-zinc-950 mt-0.5">
                {stats.count}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Distance</p>
              <p className="font-mono-num text-2xl font-bold text-zinc-950 mt-0.5">
                {formatDistanceKm(stats.totalDistance, 1)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Workout Time</p>
              <p className="font-mono-num text-2xl font-bold text-zinc-950 mt-0.5">
                {formatDurationHuman(stats.totalSeconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Elevation</p>
              <p className="font-mono-num text-2xl font-bold text-zinc-950 mt-0.5">
                {formatElevation(stats.totalElevation)}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200 p-5">
          <h2 className="text-sm font-bold text-zinc-950 mb-4">Personal Records</h2>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-zinc-100">
              <span className="text-zinc-600">Longest Distance</span>
              <span className="font-mono-num font-bold text-zinc-950">
                {stats.longestActivity
                  ? formatDistanceKm(stats.longestActivity.distance_meters)
                  : '--'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-zinc-100">
              <span className="text-zinc-600">Fastest Run Pace</span>
              <span className="font-mono-num font-bold text-zinc-950">
                {stats.fastestRun ? formatPace(stats.fastestRun.average_pace) : '--'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-zinc-600">Biggest Climb</span>
              <span className="font-mono-num font-bold text-zinc-950">
                {stats.biggestClimb
                  ? formatElevation(stats.biggestClimb.elevation_gain)
                  : '--'}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Achievement Badges */}
      {earnedAchievements.length > 0 && (
        <section className="bg-white rounded-2xl border border-zinc-200 p-5">
          <h2 className="text-sm font-bold text-zinc-950 mb-3">Achievement Badges</h2>
          <div className="flex flex-wrap gap-3">
            {earnedAchievements.map((ua) => (
              <div
                key={ua.id}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center gap-2.5"
              >
                <Award className="w-4 h-4 text-[#FC4C02]" />
                <div>
                  <p className="text-xs font-bold text-zinc-950">
                    {ua.achievement?.title ?? 'Milestone'}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {ua.achievement?.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Activity History */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-zinc-950">
          Activity History
        </h2>
        {userActivities.length === 0 ? (
          <div className="bg-white rounded-2xl border border-zinc-200 p-8 text-center text-sm text-zinc-500">
            No recorded activities yet.
          </div>
        ) : (
          <div className="space-y-5">
            {userActivities.map((activity) => (
              <ActivityCard key={activity.id} activity={activity} />
            ))}
          </div>
        )}
      </section>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Athlete Profile"
        >
          <div className="bg-white rounded-2xl border border-zinc-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-2xl font-bold text-zinc-950">
                Edit Profile &amp; Privacy
              </h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4 text-[#FC4C02]" />
                  <span className="truncate">
                    {avatarFile ? avatarFile.name : 'Change Avatar Photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>

                <label className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 flex items-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4 text-zinc-600" />
                  <span className="truncate">
                    {coverFile ? coverFile.name : 'Change Cover Photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Bio
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full p-3 rounded-xl border border-zinc-300 text-sm"
                />
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#FC4C02]"
                />
                <div className="text-xs">
                  <span className="font-semibold text-zinc-950 block">
                    Private Athlete Profile
                  </span>
                  <span className="text-zinc-500">
                    Only approved followers can view your profile details and activities.
                  </span>
                </div>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-100 text-xs font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
