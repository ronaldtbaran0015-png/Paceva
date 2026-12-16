import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../services/supabase/client';
import { extractErrorMessage } from '../utils/format';
import * as authService from '../services/supabase/auth';
import * as profileService from '../services/supabase/profiles';
import * as activityService from '../services/supabase/activities';
import * as followService from '../services/supabase/follows';
import * as kudoService from '../services/supabase/kudos';
import * as commentService from '../services/supabase/comments';
import * as challengeService from '../services/supabase/challenges';
import * as notificationService from '../services/supabase/notifications';
import * as storageService from '../services/supabase/storage';
import * as routeService from '../services/supabase/routes';
import * as settingsService from '../services/supabase/settings';
import * as privacyService from '../services/supabase/privacy';
import {
  Achievement,
  ActivityType,
  ActivityVisibility,
  ActivityWithDetails,
  BlockedUser,
  ChallengeActivityFilter,
  ChallengeCadence,
  ChallengeType,
  ChallengeWithDetails,
  CommentWithAuthor,
  FollowRequest,
  NotificationWithSender,
  Profile,
  ProfilePreview,
  RouteDifficulty,
  RoutePoint,
  UserAchievement,
  UserSettings,
} from '../types/database';
import { useLocation } from './LocationContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { computeRouteDifficulty, estimateDurationSeconds } from '../utils/geo';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface UnfollowTarget {
  id: string;
  username: string;
  full_name?: string;
}

interface AppContextValue {
  isSupabaseConfigured: boolean;
  loadingAuth: boolean;
  session: Session | null;
  authUser: User | null;
  profile: Profile | null;
  needsOnboarding: boolean;
  userSettings: UserSettings;
  activities: ActivityWithDetails[];
  loadingActivities: boolean;
  followingIds: string[];
  outgoingFollowRequestIds: string[];
  incomingFollowRequests: FollowRequest[];
  blockedUsers: BlockedUser[];
  blockedUserIds: string[];
  savedActivityIds: string[];
  savedRouteIds: string[];
  suggestedAthletes: Profile[];
  challenges: ChallengeWithDetails[];
  achievements: Achievement[];
  userAchievements: UserAchievement[];
  notifications: NotificationWithSender[];
  unreadCount: number;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  showToast: (type: ToastMessage['type'], text: string) => void;
  refreshAllData: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    username: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  logout: () => Promise<void>;
  completeOnboarding: (params: {
    fullName: string;
    username: string;
    location: string;
    bio: string;
    preferredActivities: ActivityType[];
    avatarFile?: File | null;
    preferredLatitude?: number | null;
    preferredLongitude?: number | null;
    preferredLocationLabel?: string | null;
  }) => Promise<void>;
  updateMyProfile: (
    updates: Partial<Profile>,
    files?: { avatarFile?: File | null; coverFile?: File | null }
  ) => Promise<void>;
  updateSettings: (
    updates: Partial<Omit<UserSettings, 'user_id' | 'created_at' | 'updated_at'>>
  ) => Promise<void>;
  toggleKudo: (activityId: string) => Promise<void>;
  postComment: (activityId: string, content: string) => Promise<CommentWithAuthor>;
  removeComment: (activityId: string, commentId: string) => Promise<void>;
  toggleSaveActivityAction: (activityId: string) => Promise<void>;
  toggleSaveRouteAction: (routeId: string) => Promise<void>;
  followOrRequest: (targetUserId: string) => Promise<'following' | 'requested' | void>;
  requestUnfollow: (target: UnfollowTarget) => void;
  cancelFollowRequestAction: (targetUserId: string) => Promise<void>;
  respondFollowRequestAction: (
    requestId: string,
    action: 'accept' | 'decline'
  ) => Promise<void>;
  removeFollowerAction: (followerId: string) => Promise<void>;
  blockUserAction: (targetUserId: string) => Promise<void>;
  unblockUserAction: (targetUserId: string) => Promise<void>;
  saveRecordedActivity: (payload: {
    title: string;
    description?: string;
    activityType: ActivityType;
    distanceMeters: number;
    durationSeconds: number;
    movingTimeSeconds: number;
    averagePace: number;
    averageSpeed: number;
    elevationGain: number;
    calories: number;
    startTime: string;
    endTime: string;
    routeGeometry: RoutePoint[];
    visibility: ActivityVisibility;
    photoFile?: File | null;
    routeId?: string | null;
    locationName?: string | null;
    publishAsRoute?: boolean;
    routeDifficulty?: RouteDifficulty;
  }) => Promise<ActivityWithDetails>;
  editActivity: (
    activityId: string,
    updates: {
      title?: string;
      description?: string;
      visibility?: ActivityVisibility;
      is_hidden?: boolean;
    }
  ) => Promise<void>;
  removeActivity: (activityId: string) => Promise<void>;
  joinChallengeAction: (challengeId: string) => Promise<void>;
  leaveChallengeAction: (challengeId: string) => Promise<void>;
  createChallengeAction: (payload: {
    title: string;
    description: string;
    challengeType: ChallengeType;
    cadence: ChallengeCadence;
    targetValue: number;
    activityType: ChallengeActivityFilter;
    startDate: string;
    endDate: string;
  }) => Promise<void>;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  reactivateAccountAction: () => Promise<void>;
  getProfileByIdUnified: (userId: string) => Promise<Profile | null>;
  getProfilePreviewUnified: (userId: string) => Promise<ProfilePreview | null>;
  getActivitiesForUserUnified: (userId: string) => Promise<ActivityWithDetails[]>;
  getFollowStatsUnified: (
    userId: string
  ) => Promise<{ followersCount: number; followingCount: number }>;
  getUserAchievementsUnified: (userId: string) => Promise<UserAchievement[]>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const FALLBACK_SETTINGS: UserSettings = {
  ...settingsService.buildDefaultUserSettings('guest'),
  theme:
    typeof window !== 'undefined' && localStorage.getItem('pulsera_theme') === 'dark'
      ? 'dark'
      : 'light',
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { hydratePreferredLocation } = useLocation();

  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [userSettings, setUserSettings] = useState<UserSettings>(FALLBACK_SETTINGS);

  const [activities, setActivities] = useState<ActivityWithDetails[]>([]);
  const [loadingActivities, setLoadingActivities] = useState<boolean>(false);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [outgoingFollowRequestIds, setOutgoingFollowRequestIds] = useState<string[]>([]);
  const [incomingFollowRequests, setIncomingFollowRequests] = useState<FollowRequest[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [savedActivityIds, setSavedActivityIds] = useState<string[]>([]);
  const [savedRouteIds, setSavedRouteIds] = useState<string[]>([]);
  const [suggestedAthletes, setSuggestedAthletes] = useState<Profile[]>([]);
  const [challenges, setChallenges] = useState<ChallengeWithDetails[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [userAchievements, setUserAchievements] = useState<UserAchievement[]>([]);
  const [notifications, setNotifications] = useState<NotificationWithSender[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [pendingUnfollow, setPendingUnfollow] = useState<UnfollowTarget | null>(null);
  const [unfollowLoading, setUnfollowLoading] = useState(false);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const isDark = userSettings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('pulsera_theme', userSettings.theme);
  }, [userSettings.theme]);

  const showToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load live Supabase data
  const refreshAllData = useCallback(async () => {
    if (!isSupabaseConfigured || !authUser) return;

    setLoadingActivities(true);
    try {
      const [
        myProfile,
        mySettings,
        feedData,
        myFollows,
        outgoingReqs,
        incomingReqs,
        blockedList,
        savedActIds,
        savedRtIds,
        athletesList,
        challengeList,
        allAch,
        myAch,
        notifList,
      ] = await Promise.all([
        profileService.getProfileById(authUser.id),
        settingsService.getUserSettings(authUser.id),
        activityService.fetchFeedActivities({
          currentUserId: authUser.id,
          filter: 'explore',
          limit: 40,
        }),
        followService.getFollowingIds(authUser.id),
        followService.fetchOutgoingFollowRequestTargetIds(authUser.id),
        followService.fetchIncomingFollowRequests(authUser.id),
        privacyService.getBlockedUsers(authUser.id),
        activityService.fetchSavedActivityIds(authUser.id),
        routeService.fetchSavedRouteIds(authUser.id),
        profileService.searchAthletes('', authUser.id),
        challengeService.fetchChallengesWithLeaderboards(authUser.id),
        challengeService.fetchAllAchievements(),
        challengeService.fetchUserAchievements(authUser.id),
        notificationService.fetchNotifications(authUser.id),
      ]);

      setProfile(myProfile);
      if (myProfile?.preferred_latitude != null && myProfile?.preferred_longitude != null) {
        hydratePreferredLocation(
          myProfile.preferred_latitude,
          myProfile.preferred_longitude,
          myProfile.preferred_location_label || myProfile.location
        );
      }
      setUserSettings(mySettings);
      setActivities(feedData);
      setFollowingIds(myFollows);
      setOutgoingFollowRequestIds(outgoingReqs);
      setIncomingFollowRequests(incomingReqs);
      setBlockedUsers(blockedList);
      setSavedActivityIds(savedActIds);
      setSavedRouteIds(savedRtIds);
      setSuggestedAthletes(athletesList);
      setChallenges(challengeList);
      setAchievements(allAch);
      setUserAchievements(myAch);
      setNotifications(notifList);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to sync data from Supabase.');
      showToast('error', msg);
    } finally {
      setLoadingActivities(false);
    }
  }, [authUser, hydratePreferredLocation, showToast]);

  // Auth Bootstrap
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoadingAuth(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthUser(data.session?.user ?? null);
      if (data.session?.user) {
        try {
          const prof = await profileService.getProfileById(data.session.user.id);
          if (mounted) setProfile(prof);
        } catch {
          // handled on onboarding / refresh
        }
      }
      if (mounted) setLoadingAuth(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setAuthUser(newSession?.user ?? null);
      if (!newSession?.user) {
        setProfile(null);
        setActivities([]);
        setNotifications([]);
        setFollowingIds([]);
        setIncomingFollowRequests([]);
        setOutgoingFollowRequestIds([]);
        setBlockedUsers([]);
        setSavedActivityIds([]);
        setSavedRouteIds([]);
      } else {
        try {
          const prof = await profileService.getProfileById(newSession.user.id);
          if (mounted) setProfile(prof);
        } catch {
          if (mounted) setProfile(null);
        }
      }
      setLoadingAuth(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isSupabaseConfigured && authUser && profile) {
      void refreshAllData();
    }
  }, [authUser, profile?.id, refreshAllData]);

  // Supabase Realtime Subscriptions
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !authUser) return;

    const channel = supabase
      .channel(`pulsera-realtime-${authUser.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${authUser.id}`,
        },
        async () => {
          try {
            const latest = await notificationService.fetchNotifications(authUser.id);
            setNotifications(latest);
          } catch {
            // ignore transient error
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'follow_requests',
          filter: `target_id=eq.${authUser.id}`,
        },
        async () => {
          try {
            const latestReqs = await followService.fetchIncomingFollowRequests(authUser.id);
            setIncomingFollowRequests(latestReqs);
          } catch {
            // ignore transient error
          }
        }
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kudos' }, () => {
        void refreshAllData();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments' }, () => {
        void refreshAllData();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activities' }, () => {
        void refreshAllData();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'routes' }, () => {
        void refreshAllData();
      })
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [authUser, refreshAllData]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const data = await authService.signInWithEmail(email, password);
      if (data.user) {
        try {
          const prof = await profileService.getProfileById(data.user.id);
          setProfile(prof);
        } catch {
          setProfile(null);
        }
      }
      showToast('success', 'Welcome back to PULSERA.');
    },
    [showToast]
  );

  const signUp = useCallback(
    async (params: {
      email: string;
      password: string;
      fullName: string;
      username: string;
    }) => {
      const data = await authService.signUpWithEmail(params);
      const needsEmailConfirmation = !data.session;
      if (needsEmailConfirmation) {
        showToast('info', 'Account created. Check your email to verify your address.');
      } else {
        showToast('success', 'Account created! Finish setting up your athlete profile.');
      }
      return { needsEmailConfirmation };
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    await authService.signOut();
    setProfile(null);
    setSession(null);
    setAuthUser(null);
    showToast('info', 'Signed out.');
  }, [showToast]);

  const completeOnboarding = useCallback(
    async (params: {
      fullName: string;
      username: string;
      location: string;
      bio: string;
      preferredActivities: ActivityType[];
      avatarFile?: File | null;
      preferredLatitude?: number | null;
      preferredLongitude?: number | null;
      preferredLocationLabel?: string | null;
    }) => {
      if (!authUser) throw new Error('Not authenticated');
      const oauthAvatar =
        (authUser.user_metadata?.avatar_url as string | undefined) ||
        (authUser.user_metadata?.picture as string | undefined) ||
        null;
      let avatarUrl: string | null = profile?.avatar_url ?? oauthAvatar;
      if (params.avatarFile) {
        avatarUrl = await storageService.uploadAthleteMedia(
          'avatars',
          authUser.id,
          params.avatarFile
        );
      }
      const updated = await profileService.upsertProfile(authUser.id, {
        full_name: params.fullName.trim(),
        username: params.username.trim().toLowerCase(),
        location: params.location.trim(),
        bio: params.bio.trim(),
        preferred_activities: params.preferredActivities,
        avatar_url: avatarUrl,
        preferred_latitude: params.preferredLatitude ?? null,
        preferred_longitude: params.preferredLongitude ?? null,
        preferred_location_label: params.preferredLocationLabel ?? (params.location.trim() || null),
      });
      setProfile(updated);
      showToast('success', 'Athlete profile ready!');
    },
    [authUser, profile?.avatar_url, showToast]
  );

  const updateMyProfile = useCallback(
    async (
      updates: Partial<Profile>,
      files?: { avatarFile?: File | null; coverFile?: File | null }
    ) => {
      if (!authUser) throw new Error('Sign in required');
      const nextPayload: Partial<Profile> = { ...updates };

      if (files?.avatarFile) {
        nextPayload.avatar_url = await storageService.uploadAthleteMedia(
          'avatars',
          authUser.id,
          files.avatarFile
        );
      }
      if (files?.coverFile) {
        nextPayload.cover_url = await storageService.uploadAthleteMedia(
          'covers',
          authUser.id,
          files.coverFile
        );
      }

      const updated = await profileService.updateProfile(authUser.id, nextPayload);
      setProfile(updated);
      await refreshAllData();
      showToast('success', 'Profile updated.');
    },
    [authUser, refreshAllData, showToast]
  );

  const updateSettings = useCallback(
    async (
      updates: Partial<Omit<UserSettings, 'user_id' | 'created_at' | 'updated_at'>>
    ) => {
      if (!authUser) throw new Error('Sign in required');
      const merged = { ...userSettings, ...updates, user_id: authUser.id };
      setUserSettings(merged);
      try {
        const saved = await settingsService.upsertUserSettings(authUser.id, updates);
        setUserSettings(saved);
        showToast('success', 'Settings saved.');
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Could not save settings.'));
        throw err;
      }
    },
    [authUser, showToast, userSettings]
  );

  const toggleKudo = useCallback(
    async (activityId: string) => {
      if (!authUser) return;
      const target = activities.find((a) => a.id === activityId);
      if (!target) return;
      const nextKudoed = !target.has_kudoed;

      setActivities((prev) =>
        prev.map((a) =>
          a.id === activityId
            ? {
                ...a,
                has_kudoed: nextKudoed,
                kudos_count: Math.max(0, a.kudos_count + (nextKudoed ? 1 : -1)),
              }
            : a
        )
      );

      try {
        if (nextKudoed) {
          await kudoService.giveKudo(activityId, authUser.id);
        } else {
          await kudoService.removeKudo(activityId, authUser.id);
        }
      } catch (err) {
        setActivities((prev) =>
          prev.map((a) =>
            a.id === activityId
              ? {
                  ...a,
                  has_kudoed: !nextKudoed,
                  kudos_count: Math.max(0, a.kudos_count + (nextKudoed ? -1 : 1)),
                }
              : a
          )
        );
        showToast('error', extractErrorMessage(err, 'Could not update kudos.'));
      }
    },
    [activities, authUser, showToast]
  );

  const postComment = useCallback(
    async (activityId: string, content: string): Promise<CommentWithAuthor> => {
      const trimmed = content.trim();
      if (!trimmed) throw new Error('Comment cannot be empty.');
      if (!authUser) throw new Error('Sign in required');
      const created = await commentService.addComment(activityId, authUser.id, trimmed);
      setActivities((prev) =>
        prev.map((a) =>
          a.id === activityId
            ? {
                ...a,
                comments_count: a.comments_count + 1,
                comments: [...(a.comments ?? []), created],
              }
            : a
        )
      );
      return created;
    },
    [authUser]
  );

  const removeComment = useCallback(async (activityId: string, commentId: string) => {
    await commentService.deleteComment(commentId);
    setActivities((prev) =>
      prev.map((a) =>
        a.id === activityId
          ? {
              ...a,
              comments_count: Math.max(0, a.comments_count - 1),
              comments: (a.comments ?? []).filter((c) => c.id !== commentId),
            }
          : a
      )
    );
  }, []);

  const toggleSaveActivityAction = useCallback(
    async (activityId: string) => {
      if (!authUser) return;
      const currentlySaved = savedActivityIds.includes(activityId);
      setSavedActivityIds((prev) =>
        currentlySaved ? prev.filter((id) => id !== activityId) : [...prev, activityId]
      );
      try {
        await activityService.toggleSaveActivity(authUser.id, activityId, currentlySaved);
        showToast('success', currentlySaved ? 'Removed from saved activities.' : 'Activity saved.');
      } catch (err) {
        setSavedActivityIds((prev) =>
          currentlySaved ? [...prev, activityId] : prev.filter((id) => id !== activityId)
        );
        showToast('error', extractErrorMessage(err, 'Could not update saved activities.'));
      }
    },
    [authUser, savedActivityIds, showToast]
  );

  const toggleSaveRouteAction = useCallback(
    async (routeId: string) => {
      if (!authUser) return;
      const currentlySaved = savedRouteIds.includes(routeId);
      setSavedRouteIds((prev) =>
        currentlySaved ? prev.filter((id) => id !== routeId) : [...prev, routeId]
      );
      try {
        await routeService.toggleSaveRoute(authUser.id, routeId, currentlySaved);
        showToast('success', currentlySaved ? 'Route removed from saved.' : 'Route saved.');
      } catch (err) {
        setSavedRouteIds((prev) =>
          currentlySaved ? [...prev, routeId] : prev.filter((id) => id !== routeId)
        );
        showToast('error', extractErrorMessage(err, 'Could not update saved route.'));
      }
    },
    [authUser, savedRouteIds, showToast]
  );

  const followOrRequest = useCallback(
    async (targetUserId: string) => {
      if (!authUser) return;
      try {
        const result = await followService.sendFollowOrRequest(targetUserId);
        if (result === 'requested') {
          setOutgoingFollowRequestIds((prev) =>
            prev.includes(targetUserId) ? prev : [...prev, targetUserId]
          );
          showToast('info', 'Follow request sent.');
        } else {
          setFollowingIds((prev) =>
            prev.includes(targetUserId) ? prev : [...prev, targetUserId]
          );
          showToast('success', 'Now following athlete.');
        }
        return result;
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Follow action failed.'));
      }
    },
    [authUser, showToast]
  );

  const requestUnfollow = useCallback((target: UnfollowTarget) => {
    setPendingUnfollow(target);
  }, []);

  const confirmUnfollow = useCallback(async () => {
    if (!authUser || !pendingUnfollow) return;
    setUnfollowLoading(true);
    try {
      await followService.unfollowAthlete(authUser.id, pendingUnfollow.id);
      setFollowingIds((prev) => prev.filter((id) => id !== pendingUnfollow.id));
      showToast('info', `Unfollowed @${pendingUnfollow.username}.`);
      setPendingUnfollow(null);
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not unfollow athlete.'));
    } finally {
      setUnfollowLoading(false);
    }
  }, [authUser, pendingUnfollow, showToast]);

  const cancelFollowRequestAction = useCallback(
    async (targetUserId: string) => {
      if (!authUser) return;
      try {
        await followService.cancelFollowRequest(authUser.id, targetUserId);
        setOutgoingFollowRequestIds((prev) => prev.filter((id) => id !== targetUserId));
        showToast('info', 'Follow request canceled.');
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Could not cancel request.'));
      }
    },
    [authUser, showToast]
  );

  const respondFollowRequestAction = useCallback(
    async (requestId: string, action: 'accept' | 'decline') => {
      try {
        await followService.respondToFollowRequest(requestId, action);
        setIncomingFollowRequests((prev) => prev.filter((r) => r.id !== requestId));
        showToast(
          action === 'accept' ? 'success' : 'info',
          action === 'accept' ? 'Follow request accepted.' : 'Follow request declined.'
        );
        await refreshAllData();
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Could not respond to follow request.'));
      }
    },
    [refreshAllData, showToast]
  );

  const removeFollowerAction = useCallback(
    async (followerId: string) => {
      try {
        await followService.removeFollower(followerId);
        showToast('info', 'Follower removed.');
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Could not remove follower.'));
      }
    },
    [showToast]
  );

  const blockUserAction = useCallback(
    async (targetUserId: string) => {
      if (!authUser) return;
      try {
        await privacyService.blockUser(authUser.id, targetUserId);
        setFollowingIds((prev) => prev.filter((id) => id !== targetUserId));
        setOutgoingFollowRequestIds((prev) => prev.filter((id) => id !== targetUserId));
        await refreshAllData();
        showToast('info', 'User blocked. Their content and profile are now hidden.');
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Could not block user.'));
      }
    },
    [authUser, refreshAllData, showToast]
  );

  const unblockUserAction = useCallback(
    async (targetUserId: string) => {
      if (!authUser) return;
      try {
        await privacyService.unblockUser(authUser.id, targetUserId);
        setBlockedUsers((prev) => prev.filter((b) => b.blocked_id !== targetUserId));
        await refreshAllData();
        showToast('info', 'User unblocked.');
      } catch (err) {
        showToast('error', extractErrorMessage(err, 'Could not unblock user.'));
      }
    },
    [authUser, refreshAllData, showToast]
  );

  const saveRecordedActivity = useCallback(
    async (payload: {
      title: string;
      description?: string;
      activityType: ActivityType;
      distanceMeters: number;
      durationSeconds: number;
      movingTimeSeconds: number;
      averagePace: number;
      averageSpeed: number;
      elevationGain: number;
      calories: number;
      startTime: string;
      endTime: string;
      routeGeometry: RoutePoint[];
      visibility: ActivityVisibility;
      photoFile?: File | null;
      routeId?: string | null;
      locationName?: string | null;
      publishAsRoute?: boolean;
      routeDifficulty?: RouteDifficulty;
    }): Promise<ActivityWithDetails> => {
      if (!authUser) throw new Error('Authentication required to save activity.');
      let photoUrl: string | null = null;
      if (payload.photoFile) {
        photoUrl = await storageService.uploadAthleteMedia(
          'activity-photos',
          authUser.id,
          payload.photoFile
        );
      }

      const saved = await activityService.createActivityWithPoints({
        userId: authUser.id,
        title: payload.title,
        description: payload.description,
        activityType: payload.activityType,
        distanceMeters: payload.distanceMeters,
        durationSeconds: payload.durationSeconds,
        movingTimeSeconds: payload.movingTimeSeconds,
        averagePace: payload.averagePace,
        averageSpeed: payload.averageSpeed,
        elevationGain: payload.elevationGain,
        calories: payload.calories,
        photoUrl,
        startTime: payload.startTime,
        endTime: payload.endTime,
        routeGeometry: payload.routeGeometry,
        visibility: payload.visibility,
        routeId: payload.routeId,
        locationName: payload.locationName,
      });

      if (
        payload.publishAsRoute &&
        payload.routeGeometry.length >= 2 &&
        payload.visibility === 'public'
      ) {
        const origin = payload.routeGeometry[0];
        await routeService
          .createRoute({
            creatorId: authUser.id,
            activityId: saved.id,
            title: payload.title,
            description: payload.description || '',
            activityType: payload.activityType,
            distanceMeters: payload.distanceMeters,
            estimatedDurationSeconds:
              payload.movingTimeSeconds > 0
                ? payload.movingTimeSeconds
                : estimateDurationSeconds(payload.distanceMeters, payload.activityType),
            elevationGain: payload.elevationGain,
            difficulty:
              payload.routeDifficulty ??
              computeRouteDifficulty(
                payload.distanceMeters,
                payload.elevationGain,
                payload.activityType
              ),
            startLatitude: origin.lat,
            startLongitude: origin.lng,
            locationLabel: payload.locationName || profile?.location || '',
            routeGeometry: payload.routeGeometry,
            isPublic: true,
          })
          .catch(() => undefined);
      }

      await refreshAllData();
      showToast('success', 'Activity saved to PULSERA!');
      return saved;
    },
    [authUser, profile?.location, refreshAllData, showToast]
  );

  const editActivity = useCallback(
    async (
      activityId: string,
      updates: {
        title?: string;
        description?: string;
        visibility?: ActivityVisibility;
        is_hidden?: boolean;
      }
    ) => {
      await activityService.updateActivityDetails(activityId, updates);
      setActivities((prev) =>
        prev.map((a) => (a.id === activityId ? { ...a, ...updates } : a))
      );
      showToast('success', 'Activity updated.');
    },
    [showToast]
  );

  const removeActivity = useCallback(
    async (activityId: string) => {
      await activityService.deleteActivity(activityId);
      setActivities((prev) => prev.filter((a) => a.id !== activityId));
      await refreshAllData();
      showToast('info', 'Activity deleted.');
    },
    [refreshAllData, showToast]
  );

  const joinChallengeAction = useCallback(
    async (challengeId: string) => {
      if (!authUser) return;
      await challengeService.joinChallenge(challengeId);
      await refreshAllData();
      showToast('success', 'Joined challenge!');
    },
    [authUser, refreshAllData, showToast]
  );

  const leaveChallengeAction = useCallback(
    async (challengeId: string) => {
      if (!authUser) return;
      await challengeService.leaveChallenge(challengeId, authUser.id);
      await refreshAllData();
      showToast('info', 'Left challenge.');
    },
    [authUser, refreshAllData, showToast]
  );

  const createChallengeAction = useCallback(
    async (payload: {
      title: string;
      description: string;
      challengeType: ChallengeType;
      cadence: ChallengeCadence;
      targetValue: number;
      activityType: ChallengeActivityFilter;
      startDate: string;
      endDate: string;
    }) => {
      if (!authUser) return;
      await challengeService.createChallenge({
        creatorId: authUser.id,
        ...payload,
      });
      await refreshAllData();
      showToast('success', 'Challenge created!');
    },
    [authUser, refreshAllData, showToast]
  );

  const markNotificationAsRead = useCallback(async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
    );
    await notificationService.markNotificationRead(notificationId);
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    if (!authUser) return;
    await notificationService.markAllNotificationsRead(authUser.id);
  }, [authUser]);

  const reactivateAccountAction = useCallback(async () => {
    const reactivated = await settingsService.reactivateAccount();
    setProfile(reactivated);
    await refreshAllData();
    showToast('success', 'Welcome back! Your account is active again.');
  }, [refreshAllData, showToast]);

  const getProfileByIdUnified = useCallback(async (userId: string): Promise<Profile | null> => {
    return profileService.getProfileById(userId);
  }, []);

  const getProfilePreviewUnified = useCallback(
    async (userId: string): Promise<ProfilePreview | null> => {
      return profileService.getProfilePreview(userId);
    },
    []
  );

  const getActivitiesForUserUnified = useCallback(
    async (userId: string): Promise<ActivityWithDetails[]> => {
      return activityService.fetchUserActivities(userId, authUser?.id);
    },
    [authUser?.id]
  );

  const getFollowStatsUnified = useCallback(async (userId: string) => {
    return followService.getFollowCounts(userId);
  }, []);

  const getUserAchievementsUnified = useCallback(
    async (userId: string): Promise<UserAchievement[]> => {
      return challengeService.fetchUserAchievements(userId);
    },
    []
  );

  const needsOnboarding = Boolean(
    isSupabaseConfigured && authUser && !loadingAuth && !profile
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const blockedUserIds = useMemo(
    () => blockedUsers.map((b) => b.blocked_id),
    [blockedUsers]
  );

  const value: AppContextValue = {
    isSupabaseConfigured,
    loadingAuth,
    session,
    authUser,
    profile,
    needsOnboarding,
    userSettings,
    activities,
    loadingActivities,
    followingIds,
    outgoingFollowRequestIds,
    incomingFollowRequests,
    blockedUsers,
    blockedUserIds,
    savedActivityIds,
    savedRouteIds,
    suggestedAthletes,
    challenges,
    achievements,
    userAchievements,
    notifications,
    unreadCount,
    toasts,
    dismissToast,
    showToast,
    refreshAllData,
    signIn,
    signUp,
    logout,
    completeOnboarding,
    updateMyProfile,
    updateSettings,
    toggleKudo,
    postComment,
    removeComment,
    toggleSaveActivityAction,
    toggleSaveRouteAction,
    followOrRequest,
    requestUnfollow,
    cancelFollowRequestAction,
    respondFollowRequestAction,
    removeFollowerAction,
    blockUserAction,
    unblockUserAction,
    saveRecordedActivity,
    editActivity,
    removeActivity,
    joinChallengeAction,
    leaveChallengeAction,
    createChallengeAction,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    reactivateAccountAction,
    getProfileByIdUnified,
    getProfilePreviewUnified,
    getActivitiesForUserUnified,
    getFollowStatsUnified,
    getUserAchievementsUnified,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={Boolean(pendingUnfollow)}
        title="Unfollow this user?"
        description={
          pendingUnfollow
            ? `Are you sure you want to unfollow @${pendingUnfollow.username}?`
            : ''
        }
        confirmLabel="Unfollow"
        cancelLabel="Cancel"
        destructive
        loading={unfollowLoading}
        onConfirm={() => void confirmUnfollow()}
        onCancel={() => !unfollowLoading && setPendingUnfollow(null)}
      />
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
