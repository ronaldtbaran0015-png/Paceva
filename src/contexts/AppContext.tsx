import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {Session, User} from '@supabase/supabase-js';
import {isSupabaseConfigured, supabase} from '../services/supabase/client';
import {extractErrorMessage} from '../utils/format';
import * as authService from '../services/supabase/auth';
import * as profileService from '../services/supabase/profiles';
import * as activityService from '../services/supabase/activities';
import * as followService from '../services/supabase/follows';
import * as kudoService from '../services/supabase/kudos';
import * as commentService from '../services/supabase/comments';
import * as challengeService from '../services/supabase/challenges';
import * as notificationService from '../services/supabase/notifications';
import * as storageService from '../services/supabase/storage';
import {
  Achievement,
  ActivityType,
  ActivityVisibility,
  ActivityWithDetails,
  ChallengeWithDetails,
  CommentWithAuthor,
  NotificationWithSender,
  Profile,
  RoutePoint,
  UserAchievement,
} from '../types/database';
import {
  DEMO_ACHIEVEMENTS,
  DEMO_ACTIVITIES,
  DEMO_CHALLENGES,
  DEMO_CURRENT_USER_ID,
  DEMO_INITIAL_FOLLOWING_IDS,
  DEMO_NOTIFICATIONS,
  DEMO_PROFILES,
  DEMO_USER_ACHIEVEMENTS,
} from '../data/demoData';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  isSupabaseConfigured: boolean;
  isDemoMode: boolean;
  loadingAuth: boolean;
  session: Session | null;
  authUser: User | null;
  profile: Profile | null;
  needsOnboarding: boolean;
  activities: ActivityWithDetails[];
  loadingActivities: boolean;
  followingIds: string[];
  suggestedAthletes: Profile[];
  challenges: ChallengeWithDetails[];
  achievements: Achievement[];
  userAchievements: UserAchievement[];
  notifications: NotificationWithSender[];
  unreadCount: number;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  showToast: (type: ToastMessage['type'], text: string) => void;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  refreshAllData: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    username: string;
  }) => Promise<{needsEmailConfirmation: boolean}>;
  logout: () => Promise<void>;
  completeOnboarding: (params: {
    fullName: string;
    username: string;
    location: string;
    bio: string;
    preferredActivities: ActivityType[];
    avatarFile?: File | null;
  }) => Promise<void>;
  updateMyProfile: (
    updates: Partial<Profile>,
    files?: {avatarFile?: File | null; coverFile?: File | null}
  ) => Promise<void>;
  toggleKudo: (activityId: string) => Promise<void>;
  postComment: (activityId: string, content: string) => Promise<CommentWithAuthor>;
  removeComment: (activityId: string, commentId: string) => Promise<void>;
  toggleFollow: (targetUserId: string) => Promise<void>;
  saveRecordedActivity: (payload: {
    title: string;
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
  }) => Promise<ActivityWithDetails>;
  editActivity: (
    activityId: string,
    updates: {title?: string; visibility?: ActivityVisibility}
  ) => Promise<void>;
  removeActivity: (activityId: string) => Promise<void>;
  joinChallengeAction: (challengeId: string) => Promise<void>;
  leaveChallengeAction: (challengeId: string) => Promise<void>;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  getProfileByIdUnified: (userId: string) => Promise<Profile | null>;
  getActivitiesForUserUnified: (userId: string) => Promise<ActivityWithDetails[]>;
  getFollowStatsUnified: (
    userId: string
  ) => Promise<{followersCount: number; followingCount: number}>;
  getUserAchievementsUnified: (userId: string) => Promise<UserAchievement[]>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const DEMO_STORAGE_KEY = 'pulsera_demo_active_v1';

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (isSupabaseConfigured) return false;
    return localStorage.getItem(DEMO_STORAGE_KEY) === 'true';
  });

  const [activities, setActivities] = useState<ActivityWithDetails[]>([]);
  const [loadingActivities, setLoadingActivities] = useState<boolean>(false);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [suggestedAthletes, setSuggestedAthletes] = useState<Profile[]>([]);
  const [challenges, setChallenges] = useState<ChallengeWithDetails[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [userAchievements, setUserAchievements] = useState<UserAchievement[]>([]);
  const [notifications, setNotifications] = useState<NotificationWithSender[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, {id, type, text}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load demo state
  const hydrateDemoData = useCallback(() => {
    setProfile(DEMO_PROFILES[0]);
    setActivities(DEMO_ACTIVITIES);
    setFollowingIds(DEMO_INITIAL_FOLLOWING_IDS);
    setSuggestedAthletes(DEMO_PROFILES.slice(1));
    setChallenges(DEMO_CHALLENGES);
    setAchievements(DEMO_ACHIEVEMENTS);
    setUserAchievements(DEMO_USER_ACHIEVEMENTS);
    setNotifications(DEMO_NOTIFICATIONS);
  }, []);

  // Load live Supabase data
  const refreshAllData = useCallback(async () => {
    if (isDemoMode) {
      return;
    }
    if (!isSupabaseConfigured || !authUser) return;

    setLoadingActivities(true);
    try {
      const [
        myProfile,
        feedData,
        myFollows,
        athletesList,
        challengeList,
        allAch,
        myAch,
        notifList,
      ] = await Promise.all([
        profileService.getProfileById(authUser.id),
        activityService.fetchFeedActivities({
          currentUserId: authUser.id,
          filter: 'explore',
          limit: 40,
        }),
        followService.getFollowingIds(authUser.id),
        profileService.searchAthletes('', authUser.id),
        challengeService.fetchChallengesWithLeaderboards(authUser.id),
        challengeService.fetchAllAchievements(),
        challengeService.fetchUserAchievements(authUser.id),
        notificationService.fetchNotifications(authUser.id),
      ]);

      setProfile(myProfile);
      setActivities(feedData);
      setFollowingIds(myFollows);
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
  }, [authUser, isDemoMode, showToast]);

  // Auth Bootstrap
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      if (isDemoMode) {
        hydrateDemoData();
      }
      setLoadingAuth(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({data}) => {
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

    const {data: sub} = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setAuthUser(newSession?.user ?? null);
      if (!newSession?.user) {
        setProfile(null);
        setActivities([]);
        setNotifications([]);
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
  }, [hydrateDemoData, isDemoMode]);

  useEffect(() => {
    if (isSupabaseConfigured && authUser && profile && !isDemoMode) {
      void refreshAllData();
    }
  }, [authUser, profile?.id, isDemoMode, refreshAllData]);

  // Supabase Realtime Subscriptions
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !authUser || isDemoMode) return;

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
            // ignore transient realtime fetch error
          }
        }
      )
      .on(
        'postgres_changes',
        {event: '*', schema: 'public', table: 'kudos'},
        () => {
          void refreshAllData();
        }
      )
      .on(
        'postgres_changes',
        {event: 'INSERT', schema: 'public', table: 'comments'},
        () => {
          void refreshAllData();
        }
      )
      .on(
        'postgres_changes',
        {event: 'INSERT', schema: 'public', table: 'activities'},
        () => {
          void refreshAllData();
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [authUser, isDemoMode, refreshAllData]);

  const enterDemoMode = useCallback(() => {
    localStorage.setItem(DEMO_STORAGE_KEY, 'true');
    setIsDemoMode(true);
    hydrateDemoData();
    showToast('info', 'Demo mode active using local sample data.');
  }, [hydrateDemoData, showToast]);

  const exitDemoMode = useCallback(() => {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    setIsDemoMode(false);
    setProfile(null);
    setActivities([]);
    setNotifications([]);
  }, []);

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
    async (params: {email: string; password: string; fullName: string; username: string}) => {
      const data = await authService.signUpWithEmail(params);
      const needsEmailConfirmation = !data.session;
      if (needsEmailConfirmation) {
        showToast('info', 'Account created. Check your email to verify your address.');
      } else {
        showToast('success', 'Account created! Finish setting up your athlete profile.');
      }
      return {needsEmailConfirmation};
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    if (isDemoMode) {
      exitDemoMode();
      return;
    }
    await authService.signOut();
    setProfile(null);
    setSession(null);
    setAuthUser(null);
    showToast('info', 'Signed out.');
  }, [exitDemoMode, isDemoMode, showToast]);

  const completeOnboarding = useCallback(
    async (params: {
      fullName: string;
      username: string;
      location: string;
      bio: string;
      preferredActivities: ActivityType[];
      avatarFile?: File | null;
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
      });
      setProfile(updated);
      showToast('success', 'Athlete profile ready!');
    },
    [authUser, profile?.avatar_url, showToast]
  );

  const updateMyProfile = useCallback(
    async (
      updates: Partial<Profile>,
      files?: {avatarFile?: File | null; coverFile?: File | null}
    ) => {
      if (isDemoMode && profile) {
        const nextAvatar = files?.avatarFile
          ? URL.createObjectURL(files.avatarFile)
          : updates.avatar_url ?? profile.avatar_url;
        const nextCover = files?.coverFile
          ? URL.createObjectURL(files.coverFile)
          : updates.cover_url ?? profile.cover_url;
        const updatedDemo: Profile = {
          ...profile,
          ...updates,
          avatar_url: nextAvatar,
          cover_url: nextCover,
          updated_at: new Date().toISOString(),
        };
        setProfile(updatedDemo);
        setActivities((prev) =>
          prev.map((a) =>
            a.user_id === updatedDemo.id
              ? {
                  ...a,
                  athlete: {
                    id: updatedDemo.id,
                    username: updatedDemo.username,
                    full_name: updatedDemo.full_name,
                    avatar_url: updatedDemo.avatar_url,
                    location: updatedDemo.location,
                  },
                }
              : a
          )
        );
        showToast('success', 'Profile updated in local demo session.');
        return;
      }

      if (!authUser) throw new Error('Sign in required');
      const nextPayload: Partial<Profile> = {...updates};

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
    [authUser, isDemoMode, profile, refreshAllData, showToast]
  );

  const toggleKudo = useCallback(
    async (activityId: string) => {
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

      if (isDemoMode) return;
      if (!authUser) return;

      try {
        if (nextKudoed) {
          await kudoService.giveKudo(activityId, authUser.id);
        } else {
          await kudoService.removeKudo(activityId, authUser.id);
        }
      } catch (err) {
        // Revert optimistic update on error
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
    [activities, authUser, isDemoMode, showToast]
  );

  const postComment = useCallback(
    async (activityId: string, content: string): Promise<CommentWithAuthor> => {
      const trimmed = content.trim();
      if (!trimmed) throw new Error('Comment cannot be empty.');

      if (isDemoMode && profile) {
        const newComment: CommentWithAuthor = {
          id: `demo-c-${Date.now()}`,
          activity_id: activityId,
          user_id: profile.id,
          content: trimmed,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          author: {
            id: profile.id,
            username: profile.username,
            full_name: profile.full_name,
            avatar_url: profile.avatar_url,
          },
        };
        setActivities((prev) =>
          prev.map((a) =>
            a.id === activityId
              ? {
                  ...a,
                  comments_count: a.comments_count + 1,
                  comments: [...(a.comments ?? []), newComment],
                }
              : a
          )
        );
        return newComment;
      }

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
    [authUser, isDemoMode, profile]
  );

  const removeComment = useCallback(
    async (activityId: string, commentId: string) => {
      if (isDemoMode) {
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
        return;
      }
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
    },
    [isDemoMode]
  );

  const toggleFollow = useCallback(
    async (targetUserId: string) => {
      const isFollowing = followingIds.includes(targetUserId);
      setFollowingIds((prev) =>
        isFollowing ? prev.filter((id) => id !== targetUserId) : [...prev, targetUserId]
      );

      if (isDemoMode) {
        showToast('success', isFollowing ? 'Unfollowed athlete.' : 'Following athlete.');
        return;
      }
      if (!authUser) return;
      try {
        if (isFollowing) {
          await followService.unfollowAthlete(authUser.id, targetUserId);
        } else {
          await followService.followAthlete(authUser.id, targetUserId);
        }
      } catch (err) {
        setFollowingIds((prev) =>
          isFollowing ? [...prev, targetUserId] : prev.filter((id) => id !== targetUserId)
        );
        showToast('error', extractErrorMessage(err, 'Follow action failed.'));
      }
    },
    [authUser, followingIds, isDemoMode, showToast]
  );

  const saveRecordedActivity = useCallback(
    async (payload: {
      title: string;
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
    }): Promise<ActivityWithDetails> => {
      if (isDemoMode && profile) {
        const photoUrl = payload.photoFile ? URL.createObjectURL(payload.photoFile) : null;
        const created: ActivityWithDetails = {
          id: `demo-act-${Date.now()}`,
          user_id: profile.id,
          title: payload.title.trim(),
          activity_type: payload.activityType,
          distance_meters: payload.distanceMeters,
          duration_seconds: payload.durationSeconds,
          moving_time_seconds: payload.movingTimeSeconds,
          average_pace: payload.averagePace,
          average_speed: payload.averageSpeed,
          elevation_gain: payload.elevationGain,
          calories: payload.calories,
          photo_url: photoUrl,
          start_time: payload.startTime,
          end_time: payload.endTime,
          route_geometry: payload.routeGeometry,
          visibility: payload.visibility,
          created_at: new Date().toISOString(),
          athlete: {
            id: profile.id,
            username: profile.username,
            full_name: profile.full_name,
            avatar_url: profile.avatar_url,
            location: profile.location,
          },
          kudos_count: 0,
          comments_count: 0,
          has_kudoed: false,
          comments: [],
        };
        setActivities((prev) => [created, ...prev]);

        // Update joined demo challenges progress from verified saved workout
        setChallenges((prev) =>
          prev.map((ch) => {
            if (!ch.my_participation) return ch;
            const matchesSport =
              ch.activity_type === 'all' || ch.activity_type === payload.activityType;
            if (!matchesSport) return ch;
            const delta =
              ch.challenge_type === 'distance'
                ? payload.distanceMeters
                : ch.challenge_type === 'duration'
                ? payload.movingTimeSeconds
                : 1;
            const newProgress = ch.my_participation.progress + delta;
            const completedAt =
              newProgress >= ch.target_value
                ? ch.my_participation.completed_at ?? new Date().toISOString()
                : ch.my_participation.completed_at;
            return {
              ...ch,
              my_participation: {
                ...ch.my_participation,
                progress: newProgress,
                completed_at: completedAt,
              },
              leaderboard: ch.leaderboard
                .map((entry) =>
                  entry.user_id === profile.id
                    ? {...entry, progress: newProgress, completed_at: completedAt}
                    : entry
                )
                .sort((a, b) => b.progress - a.progress),
            };
          })
        );

        showToast('success', 'Activity saved to local demo feed!');
        return created;
      }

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
        ...payload,
        photoUrl,
      });
      await refreshAllData();
      showToast('success', 'Activity saved to PULSERA!');
      return saved;
    },
    [authUser, isDemoMode, profile, refreshAllData, showToast]
  );

  const editActivity = useCallback(
    async (
      activityId: string,
      updates: {title?: string; visibility?: ActivityVisibility}
    ) => {
      if (isDemoMode) {
        setActivities((prev) =>
          prev.map((a) => (a.id === activityId ? {...a, ...updates} : a))
        );
        showToast('success', 'Activity updated.');
        return;
      }
      await activityService.updateActivityDetails(activityId, updates);
      setActivities((prev) =>
        prev.map((a) => (a.id === activityId ? {...a, ...updates} : a))
      );
      showToast('success', 'Activity updated.');
    },
    [isDemoMode, showToast]
  );

  const removeActivity = useCallback(
    async (activityId: string) => {
      if (isDemoMode) {
        setActivities((prev) => prev.filter((a) => a.id !== activityId));
        showToast('info', 'Activity deleted.');
        return;
      }
      await activityService.deleteActivity(activityId);
      setActivities((prev) => prev.filter((a) => a.id !== activityId));
      await refreshAllData();
      showToast('info', 'Activity deleted.');
    },
    [isDemoMode, refreshAllData, showToast]
  );

  const joinChallengeAction = useCallback(
    async (challengeId: string) => {
      if (isDemoMode && profile) {
        setChallenges((prev) =>
          prev.map((ch) => {
            if (ch.id !== challengeId || ch.my_participation) return ch;
            const eligibleProgress = activities
              .filter(
                (a) =>
                  a.user_id === profile.id &&
                  a.start_time >= ch.start_date &&
                  a.start_time <= ch.end_date &&
                  (ch.activity_type === 'all' || a.activity_type === ch.activity_type)
              )
              .reduce((acc, a) => {
                if (ch.challenge_type === 'distance') return acc + a.distance_meters;
                if (ch.challenge_type === 'duration') return acc + a.moving_time_seconds;
                return acc + 1;
              }, 0);

            const entry = {
              id: `cp-${Date.now()}`,
              challenge_id: challengeId,
              user_id: profile.id,
              progress: eligibleProgress,
              joined_at: new Date().toISOString(),
              completed_at:
                eligibleProgress >= ch.target_value ? new Date().toISOString() : null,
              athlete: {
                id: profile.id,
                username: profile.username,
                full_name: profile.full_name,
                avatar_url: profile.avatar_url,
                location: profile.location,
              },
            };

            return {
              ...ch,
              participant_count: ch.participant_count + 1,
              my_participation: entry,
              leaderboard: [...ch.leaderboard, entry].sort((a, b) => b.progress - a.progress),
            };
          })
        );
        showToast('success', 'Joined challenge!');
        return;
      }

      if (!authUser) return;
      await challengeService.joinChallenge(challengeId);
      await refreshAllData();
      showToast('success', 'Joined challenge!');
    },
    [activities, authUser, isDemoMode, profile, refreshAllData, showToast]
  );

  const leaveChallengeAction = useCallback(
    async (challengeId: string) => {
      if (isDemoMode && profile) {
        setChallenges((prev) =>
          prev.map((ch) => {
            if (ch.id !== challengeId || !ch.my_participation) return ch;
            return {
              ...ch,
              participant_count: Math.max(0, ch.participant_count - 1),
              my_participation: null,
              leaderboard: ch.leaderboard.filter((e) => e.user_id !== profile.id),
            };
          })
        );
        showToast('info', 'Left challenge.');
        return;
      }
      if (!authUser) return;
      await challengeService.leaveChallenge(challengeId, authUser.id);
      await refreshAllData();
      showToast('info', 'Left challenge.');
    },
    [authUser, isDemoMode, profile, refreshAllData, showToast]
  );

  const markNotificationAsRead = useCallback(
    async (notificationId: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? {...n, is_read: true} : n))
      );
      if (isDemoMode) return;
      await notificationService.markNotificationRead(notificationId);
    },
    [isDemoMode]
  );

  const markAllNotificationsAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({...n, is_read: true})));
    if (isDemoMode || !authUser) return;
    await notificationService.markAllNotificationsRead(authUser.id);
  }, [authUser, isDemoMode]);

  const getProfileByIdUnified = useCallback(
    async (userId: string): Promise<Profile | null> => {
      if (isDemoMode) {
        if (profile && userId === profile.id) return profile;
        return DEMO_PROFILES.find((p) => p.id === userId) ?? null;
      }
      return profileService.getProfileById(userId);
    },
    [isDemoMode, profile]
  );

  const getActivitiesForUserUnified = useCallback(
    async (userId: string): Promise<ActivityWithDetails[]> => {
      if (isDemoMode) {
        return activities.filter((a) => a.user_id === userId);
      }
      return activityService.fetchUserActivities(userId, authUser?.id);
    },
    [activities, authUser?.id, isDemoMode]
  );

  const getFollowStatsUnified = useCallback(
    async (userId: string) => {
      if (isDemoMode) {
        const isCurrent = userId === DEMO_CURRENT_USER_ID;
        const followingCount = isCurrent ? followingIds.length : 12;
        const followersCount = isCurrent
          ? 2
          : followingIds.includes(userId)
          ? 19
          : 18;
        return {followersCount, followingCount};
      }
      return followService.getFollowCounts(userId);
    },
    [followingIds, isDemoMode]
  );

  const getUserAchievementsUnified = useCallback(
    async (userId: string): Promise<UserAchievement[]> => {
      if (isDemoMode) {
        return userId === DEMO_CURRENT_USER_ID ? userAchievements : [];
      }
      return challengeService.fetchUserAchievements(userId);
    },
    [isDemoMode, userAchievements]
  );

  const needsOnboarding = Boolean(
    isSupabaseConfigured && !isDemoMode && authUser && !loadingAuth && !profile
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const value: AppContextValue = {
    isSupabaseConfigured,
    isDemoMode,
    loadingAuth,
    session,
    authUser,
    profile,
    needsOnboarding,
    activities,
    loadingActivities,
    followingIds,
    suggestedAthletes,
    challenges,
    achievements,
    userAchievements,
    notifications,
    unreadCount,
    toasts,
    dismissToast,
    showToast,
    enterDemoMode,
    exitDemoMode,
    refreshAllData,
    signIn,
    signUp,
    logout,
    completeOnboarding,
    updateMyProfile,
    toggleKudo,
    postComment,
    removeComment,
    toggleFollow,
    saveRecordedActivity,
    editActivity,
    removeActivity,
    joinChallengeAction,
    leaveChallengeAction,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    getProfileByIdUnified,
    getActivitiesForUserUnified,
    getFollowStatsUnified,
    getUserAchievementsUnified,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
