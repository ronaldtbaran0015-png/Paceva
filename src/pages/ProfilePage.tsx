import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award,
  Ban,
  Bookmark,
  Camera,
  Clock,
  Edit3,
  Flag,
  Lock,
  LogOut,
  MapPin,
  Settings,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Avatar } from '../components/Avatar';
import { ActivityCard } from '../components/ActivityCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlaceAutocompleteInput } from '../components/PlaceAutocompleteInput';
import {
  ActivityWithDetails,
  Profile,
  ProfilePreview,
  UserAchievement,
  UserReportReason,
} from '../types/database';
import * as activityService from '../services/supabase/activities';
import * as followService from '../services/supabase/follows';
import * as privacyService from '../services/supabase/privacy';
import {
  extractErrorMessage,
  formatDistanceKm,
  formatDurationHuman,
  formatElevation,
  formatPace,
  sanitizeImageUrl,
} from '../utils/format';

const USER_REPORT_REASONS: Array<{ value: UserReportReason; label: string }> = [
  { value: 'harassment', label: 'Harassment or abusive behavior' },
  { value: 'spam', label: 'Spam or unsolicited promotion' },
  { value: 'fake_activities', label: 'Fake or manipulated GPS activities' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Other safety concern' },
];

export const ProfilePage: React.FC = () => {
  const { id: routeUserId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    profile: myProfile,
    userSettings,
    followingIds,
    outgoingFollowRequestIds,
    followOrRequest,
    requestUnfollow,
    cancelFollowRequestAction,
    removeFollowerAction,
    blockUserAction,
    updateMyProfile,
    logout,
    getProfileByIdUnified,
    getProfilePreviewUnified,
    getActivitiesForUserUnified,
    getFollowStatsUnified,
    getUserAchievementsUnified,
    showToast,
  } = useApp();

  const targetUserId = routeUserId || myProfile?.id || '';
  const isOwnProfile = Boolean(myProfile && targetUserId === myProfile.id);

  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);
  const [lockedPreview, setLockedPreview] = useState<ProfilePreview | null>(null);
  const [userActivities, setUserActivities] = useState<ActivityWithDetails[]>([]);
  const [savedActivities, setSavedActivities] = useState<ActivityWithDetails[]>([]);
  const [activityTab, setActivityTab] = useState<'recorded' | 'saved'>('recorded');
  const [followCounts, setFollowCounts] = useState({
    followersCount: 0,
    followingCount: 0,
  });
  const [earnedAchievements, setEarnedAchievements] = useState<UserAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [statRange, setStatRange] = useState<'week' | 'month' | 'all'>('all');

  // Followers/Following modal state
  const [followModalMode, setFollowModalMode] = useState<'followers' | 'following' | null>(
    null
  );
  const [followList, setFollowList] = useState<followService.FollowAthleteSummary[]>([]);
  const [loadingFollowList, setLoadingFollowList] = useState(false);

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

  // Block & Report state
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<UserReportReason>('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    if (!targetUserId) return;
    let cancelled = false;
    setLoading(true);
    setLockedPreview(null);

    Promise.all([
      getProfileByIdUnified(targetUserId),
      getActivitiesForUserUnified(targetUserId),
      getFollowStatsUnified(targetUserId),
      getUserAchievementsUnified(targetUserId),
    ])
      .then(async ([prof, acts, counts, achs]) => {
        if (cancelled) return;
        if (!prof && !isOwnProfile) {
          const preview = await getProfilePreviewUnified(targetUserId).catch(() => null);
          if (cancelled) return;
          setViewedProfile(null);
          setLockedPreview(preview);
          setUserActivities([]);
          setFollowCounts({ followersCount: 0, followingCount: 0 });
          setEarnedAchievements([]);
          return;
        }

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

        if (isOwnProfile && myProfile) {
          const saved = await activityService
            .fetchSavedActivities(myProfile.id)
            .catch(() => []);
          if (!cancelled) setSavedActivities(saved);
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
    isOwnProfile,
    myProfile,
    followingIds,
    getProfileByIdUnified,
    getProfilePreviewUnified,
    getActivitiesForUserUnified,
    getFollowStatsUnified,
    getUserAchievementsUnified,
  ]);

  const openFollowModal = useCallback(
    async (mode: 'followers' | 'following') => {
      if (!targetUserId) return;
      setFollowModalMode(mode);
      setLoadingFollowList(true);
      try {
        const list =
          mode === 'followers'
            ? await followService.fetchFollowersList(targetUserId)
            : await followService.fetchFollowingList(targetUserId);
        setFollowList(list);
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Unable to load connections.'));
      } finally {
        setLoadingFollowList(false);
      }
    },
    [showToast, targetUserId]
  );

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

  const weeklyGoalDistance = useMemo(() => {
    const cutoff = Date.now() - 7 * 86400 * 1000;
    return userActivities
      .filter((a) => new Date(a.start_time).getTime() >= cutoff)
      .reduce((sum, a) => sum + a.distance_meters, 0);
  }, [userActivities]);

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
        { avatarFile, coverFile }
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

  const handleConfirmBlock = async () => {
    const idToBlock = viewedProfile?.id || lockedPreview?.id;
    if (!idToBlock) return;
    setBlocking(true);
    try {
      await blockUserAction(idToBlock);
      setBlockConfirmOpen(false);
      navigate('/home');
    } finally {
      setBlocking(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const idToReport = viewedProfile?.id || lockedPreview?.id;
    if (!idToReport || !myProfile) return;
    setSubmittingReport(true);
    try {
      await privacyService.reportUser({
        reporterId: myProfile.id,
        reportedUserId: idToReport,
        reason: reportReason,
        details: reportDetails,
      });
      showToast('success', 'Report submitted. Our safety team will review it.');
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not submit report.'));
    } finally {
      setSubmittingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-56 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
        <div className="h-32 bg-zinc-100 dark:bg-zinc-800/70 rounded-2xl" />
      </div>
    );
  }

  // Private Athlete Locked Screen (only preview fields exposed)
  if (!viewedProfile && lockedPreview) {
    const isRequested = outgoingFollowRequestIds.includes(lockedPreview.id);
    return (
      <div className="space-y-6">
        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Avatar
                src={lockedPreview.avatar_url}
                name={lockedPreview.full_name || lockedPreview.username}
                size="xl"
              />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-zinc-50">
                    {lockedPreview.full_name || lockedPreview.username}
                  </h1>
                  <Lock className="w-4 h-4 text-zinc-500" aria-label="Private account" />
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  @{lockedPreview.username}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isRequested ? (
                <button
                  type="button"
                  onClick={() => void cancelFollowRequestAction(lockedPreview.id)}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Clock className="w-4 h-4" />
                  <span>Requested (Cancel)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void followOrRequest(lockedPreview.id)}
                  className="min-h-[42px] px-5 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Request to Follow</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setBlockConfirmOpen(true)}
                className="min-h-[42px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Block</span>
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="min-h-[42px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400">
            <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-zinc-500" />
            </div>
            <div>
              <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                {lockedPreview.is_deactivated
                  ? 'This account is currently deactivated'
                  : 'This account is private'}
              </p>
              <p className="text-xs mt-0.5">
                {lockedPreview.is_deactivated
                  ? 'Profile information and activities are hidden while the account is paused.'
                  : 'Follow requests must be approved before you can view activities, stats, or bio.'}
              </p>
            </div>
          </div>
        </section>

        <ConfirmDialog
          open={blockConfirmOpen}
          title={`Block @${lockedPreview.username}?`}
          description="You will no longer see their profile, activities, or routes, and they cannot follow you."
          confirmLabel="Block User"
          destructive
          loading={blocking}
          onConfirm={() => void handleConfirmBlock()}
          onCancel={() => setBlockConfirmOpen(false)}
        />

        {reportOpen && (
          <ReportUserModal
            username={lockedPreview.username}
            reason={reportReason}
            setReason={setReportReason}
            details={reportDetails}
            setDetails={setReportDetails}
            submitting={submittingReport}
            onClose={() => setReportOpen(false)}
            onSubmit={handleSubmitReport}
          />
        )}
      </div>
    );
  }

  if (!viewedProfile) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
          Athlete not found
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          This athlete profile is unavailable or has been blocked.
        </p>
      </div>
    );
  }

  const coverUrl = sanitizeImageUrl(viewedProfile.cover_url);
  const isFollowing = followingIds.includes(viewedProfile.id);
  const isRequested = outgoingFollowRequestIds.includes(viewedProfile.id);

  const visDetails = viewedProfile.profile_visibility_details ?? {
    show_location: true,
    show_bio: true,
    show_stats: true,
  };
  const showLocation = isOwnProfile || visDetails.show_location;
  const showBio = isOwnProfile || visDetails.show_bio;
  const showStats = isOwnProfile || visDetails.show_stats;

  const displayedActivities =
    isOwnProfile && activityTab === 'saved' ? savedActivities : userActivities;

  const goalPct =
    userSettings.weekly_distance_goal_meters > 0
      ? Math.min(
          Math.round((weeklyGoalDistance / userSettings.weekly_distance_goal_meters) * 100),
          100
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Profile Hero Card */}
      <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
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
            <div className="flex items-start gap-4 min-w-0">
              <div className="rounded-full ring-4 ring-white dark:ring-zinc-900 bg-white dark:bg-zinc-900 shrink-0">
                <Avatar
                  src={viewedProfile.avatar_url}
                  name={viewedProfile.full_name || viewedProfile.username}
                  size="xl"
                />
              </div>
              <div className="pt-14 min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 leading-tight truncate">
                    {viewedProfile.full_name || viewedProfile.username}
                  </h1>
                  {viewedProfile.is_private && (
                    <Lock className="w-4 h-4 text-zinc-500 shrink-0" aria-label="Private profile" />
                  )}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                  @{viewedProfile.username}
                  {showLocation && viewedProfile.location && (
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
                    className="min-h-[42px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                  <Link
                    to="/settings"
                    className="min-h-[42px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Settings</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                </>
              ) : (
                <>
                  {isFollowing ? (
                    <button
                      type="button"
                      onClick={() =>
                        requestUnfollow({
                          id: viewedProfile.id,
                          username: viewedProfile.username,
                          full_name: viewedProfile.full_name,
                        })
                      }
                      className="min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Following</span>
                    </button>
                  ) : isRequested ? (
                    <button
                      type="button"
                      onClick={() => void cancelFollowRequestAction(viewedProfile.id)}
                      className="min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                    >
                      <Clock className="w-4 h-4" />
                      <span>Requested (Cancel)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void followOrRequest(viewedProfile.id)}
                      className="min-h-[42px] px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-[#FC4C02] text-white hover:bg-[#E04402]"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {viewedProfile.is_private ? 'Request to Follow' : 'Follow Athlete'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setBlockConfirmOpen(true)}
                    className="min-h-[42px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1"
                    title="Block user"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Block</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    className="min-h-[42px] px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1"
                    title="Report user"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {showBio && viewedProfile.bio && (
            <p className="mt-4 text-sm text-zinc-700 dark:text-zinc-300 max-w-2xl leading-relaxed">
              {viewedProfile.bio}
            </p>
          )}

          <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-6 text-sm">
            <button
              type="button"
              onClick={() => void openFollowModal('followers')}
              className="hover:text-[#FC4C02] text-left"
            >
              <span className="font-mono-num font-bold text-zinc-950 dark:text-zinc-100">
                {followCounts.followersCount}
              </span>{' '}
              <span className="text-zinc-500 dark:text-zinc-400 text-xs">Followers</span>
            </button>
            <button
              type="button"
              onClick={() => void openFollowModal('following')}
              className="hover:text-[#FC4C02] text-left"
            >
              <span className="font-mono-num font-bold text-zinc-950 dark:text-zinc-100">
                {followCounts.followingCount}
              </span>{' '}
              <span className="text-zinc-500 dark:text-zinc-400 text-xs">Following</span>
            </button>
            <div>
              <span className="font-mono-num font-bold text-zinc-950 dark:text-zinc-100">
                {userActivities.length}
              </span>{' '}
              <span className="text-zinc-500 dark:text-zinc-400 text-xs">Activities</span>
            </div>
          </div>

          {isOwnProfile && userSettings.weekly_distance_goal_meters > 0 && (
            <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  Weekly Distance Goal:{' '}
                  <span className="font-mono-num">
                    {formatDistanceKm(weeklyGoalDistance, 1, userSettings.distance_unit)} /{' '}
                    {formatDistanceKm(
                      userSettings.weekly_distance_goal_meters,
                      1,
                      userSettings.distance_unit
                    )}
                  </span>
                </span>
                <span className="font-mono-num font-semibold text-[#FC4C02]">
                  {goalPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#FC4C02]"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Statistics & Personal Records */}
      {showStats && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                Training Statistics
              </h2>
              <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                {(['week', 'month', 'all'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setStatRange(r)}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold capitalize ${
                      statRange === r
                        ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {r === 'all' ? 'All Time' : r === 'week' ? '7 Days' : '30 Days'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Activities</p>
                <p className="font-mono-num text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                  {stats.count}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Distance</p>
                <p className="font-mono-num text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                  {formatDistanceKm(stats.totalDistance, 1, userSettings.distance_unit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Workout Time</p>
                <p className="font-mono-num text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                  {formatDurationHuman(stats.totalSeconds)}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Elevation</p>
                <p className="font-mono-num text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                  {formatElevation(stats.totalElevation, userSettings.distance_unit)}
                </p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 mb-4">
              Personal Records
            </h2>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
                <span className="text-zinc-600 dark:text-zinc-400">Longest Distance</span>
                <span className="font-mono-num font-bold text-zinc-950 dark:text-zinc-100">
                  {stats.longestActivity
                    ? formatDistanceKm(
                        stats.longestActivity.distance_meters,
                        2,
                        userSettings.distance_unit
                      )
                    : '--'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-zinc-100 dark:border-zinc-800">
                <span className="text-zinc-600 dark:text-zinc-400">Fastest Run Pace</span>
                <span className="font-mono-num font-bold text-zinc-950 dark:text-zinc-100">
                  {stats.fastestRun
                    ? formatPace(stats.fastestRun.average_pace, userSettings.pace_unit)
                    : '--'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-zinc-600 dark:text-zinc-400">Biggest Climb</span>
                <span className="font-mono-num font-bold text-zinc-950 dark:text-zinc-100">
                  {stats.biggestClimb
                    ? formatElevation(
                        stats.biggestClimb.elevation_gain,
                        userSettings.distance_unit
                      )
                    : '--'}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Achievement Badges */}
      {earnedAchievements.length > 0 && (
        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5">
          <h2 className="text-sm font-bold text-zinc-950 dark:text-zinc-50 mb-3">
            Achievement Badges
          </h2>
          <div className="flex flex-wrap gap-3">
            {earnedAchievements.map((ua) => (
              <div
                key={ua.id}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5"
              >
                <Award className="w-4 h-4 text-[#FC4C02]" />
                <div>
                  <p className="text-xs font-bold text-zinc-950 dark:text-zinc-100">
                    {ua.achievement?.title ?? 'Milestone'}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
            Activity History
          </h2>
          {isOwnProfile && (
            <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => setActivityTab('recorded')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                  activityTab === 'recorded'
                    ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Recorded ({userActivities.length})
              </button>
              <button
                type="button"
                onClick={() => setActivityTab('saved')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  activityTab === 'saved'
                    ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved ({savedActivities.length})</span>
              </button>
            </div>
          )}
        </div>

        {displayedActivities.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            {activityTab === 'saved'
              ? 'No saved activities yet. Tap Bookmark on any activity to save it here.'
              : 'No recorded activities yet.'}
          </div>
        ) : (
          <div className="space-y-5">
            {displayedActivities.map((activity) => (
              <ActivityCard key={activity.id} activity={activity} />
            ))}
          </div>
        )}
      </section>

      {/* Followers / Following List Modal */}
      {followModalMode && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-md w-full max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50 capitalize">
                {followModalMode}
              </h2>
              <button
                type="button"
                onClick={() => setFollowModalMode(null)}
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5">
              {loadingFollowList ? (
                <p className="text-xs text-zinc-500 py-6 text-center">Loading athletes...</p>
              ) : followList.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  No athletes to show here yet.
                </p>
              ) : (
                followList.map((item) => {
                  const isSelf = myProfile?.id === item.id;
                  const amFollowing = followingIds.includes(item.id);
                  const amRequesting = outgoingFollowRequestIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-zinc-100 dark:border-zinc-800"
                    >
                      <Link
                        to={`/athlete/${item.id}`}
                        onClick={() => setFollowModalMode(null)}
                        className="flex items-center gap-3 min-w-0"
                      >
                        <Avatar
                          src={item.avatar_url}
                          name={item.full_name || item.username}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                            {item.full_name || item.username}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            @{item.username}
                          </p>
                        </div>
                      </Link>

                      {!isSelf && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isOwnProfile && followModalMode === 'followers' && (
                            <button
                              type="button"
                              onClick={() =>
                                void removeFollowerAction(item.id).then(() => {
                                  setFollowList((prev) =>
                                    prev.filter((f) => f.id !== item.id)
                                  );
                                  setFollowCounts((c) => ({
                                    ...c,
                                    followersCount: Math.max(0, c.followersCount - 1),
                                  }));
                                })
                              }
                              className="min-h-[32px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-red-600 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <UserMinus className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          )}

                          {amFollowing ? (
                            <button
                              type="button"
                              onClick={() =>
                                requestUnfollow({
                                  id: item.id,
                                  username: item.username,
                                  full_name: item.full_name,
                                })
                              }
                              className="min-h-[32px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-[11px] font-semibold"
                            >
                              Following
                            </button>
                          ) : amRequesting ? (
                            <button
                              type="button"
                              onClick={() => void cancelFollowRequestAction(item.id)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 text-[11px] font-semibold"
                            >
                              Requested
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void followOrRequest(item.id)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#FC4C02] text-white text-[11px] font-semibold"
                            >
                              {item.is_private ? 'Request' : 'Follow'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Athlete Profile"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
                Edit Profile &amp; Privacy
              </h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer">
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

                <label className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4 text-zinc-500" />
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Location
                </label>
                <PlaceAutocompleteInput
                  compact
                  initialValue={location}
                  placeholder="Search city or region..."
                  onPlaceSelected={({ meta }) =>
                    setLocation(meta.displayLabel || meta.formattedAddress || '')
                  }
                />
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

              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#FC4C02]"
                />
                <div className="text-xs">
                  <span className="font-semibold text-zinc-950 dark:text-zinc-100 block">
                    Private Athlete Profile
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Only approved followers can view your profile details and activities.
                  </span>
                </div>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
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

      <ConfirmDialog
        open={blockConfirmOpen}
        title={`Block @${viewedProfile.username}?`}
        description="You will no longer see their activities or profile, and any existing follow connection will be removed."
        confirmLabel="Block User"
        destructive
        loading={blocking}
        onConfirm={() => void handleConfirmBlock()}
        onCancel={() => setBlockConfirmOpen(false)}
      />

      {reportOpen && (
        <ReportUserModal
          username={viewedProfile.username}
          reason={reportReason}
          setReason={setReportReason}
          details={reportDetails}
          setDetails={setReportDetails}
          submitting={submittingReport}
          onClose={() => setReportOpen(false)}
          onSubmit={handleSubmitReport}
        />
      )}
    </div>
  );
};

interface ReportModalProps {
  username: string;
  reason: UserReportReason;
  setReason: (r: UserReportReason) => void;
  details: string;
  setDetails: (d: string) => void;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

const ReportUserModal: React.FC<ReportModalProps> = ({
  username,
  reason,
  setReason,
  details,
  setDetails,
  submitting,
  onClose,
  onSubmit,
}) => (
  <div
    className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
    role="dialog"
    aria-modal="true"
  >
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-md w-full p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
          Report @{username}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
            Reason
          </label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value as UserReportReason)}
            className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
          >
            {USER_REPORT_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
            Details
          </label>
          <textarea
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Provide additional context..."
            className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  </div>
);
