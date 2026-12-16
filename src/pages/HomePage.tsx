import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleDot, Clock, UserPlus, UserCheck, Target } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Avatar } from '../components/Avatar';
import { ActivityCard } from '../components/ActivityCard';
import { WeeklyVolumeChart } from '../components/WeeklyVolumeChart';
import { formatDistanceKm, formatDurationHuman } from '../utils/format';

export const HomePage: React.FC = () => {
  const {
    profile,
    userSettings,
    activities,
    loadingActivities,
    followingIds,
    outgoingFollowRequestIds,
    suggestedAthletes,
    followOrRequest,
    requestUnfollow,
    cancelFollowRequestAction,
  } = useApp();

  const [feedScope, setFeedScope] = useState<'following' | 'all'>('following');

  const myActivities = useMemo(
    () => (profile ? activities.filter((a) => a.user_id === profile.id) : []),
    [activities, profile]
  );

  // Weekly metrics for signed-in athlete
  const weeklyStats = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 86400 * 1000;
    const recent = myActivities.filter(
      (a) => new Date(a.start_time).getTime() >= sevenDaysAgo
    );
    const totalMeters = recent.reduce((sum, a) => sum + a.distance_meters, 0);
    const totalSeconds = recent.reduce((sum, a) => sum + a.moving_time_seconds, 0);
    return {
      count: recent.length,
      distanceMeters: totalMeters,
      durationSeconds: totalSeconds,
      recentActivities: recent,
    };
  }, [myActivities]);

  const distanceGoalPct = useMemo(() => {
    if (!userSettings.weekly_distance_goal_meters) return 0;
    return Math.min(
      Math.round(
        (weeklyStats.distanceMeters / userSettings.weekly_distance_goal_meters) * 100
      ),
      100
    );
  }, [weeklyStats.distanceMeters, userSettings.weekly_distance_goal_meters]);

  const durationGoalPct = useMemo(() => {
    if (!userSettings.weekly_duration_goal_seconds) return 0;
    return Math.min(
      Math.round(
        (weeklyStats.durationSeconds / userSettings.weekly_duration_goal_seconds) * 100
      ),
      100
    );
  }, [weeklyStats.durationSeconds, userSettings.weekly_duration_goal_seconds]);

  const visibleActivities = useMemo(() => {
    if (feedScope === 'all' || !profile) return activities;
    return activities.filter(
      (a) => a.user_id === profile.id || followingIds.includes(a.user_id)
    );
  }, [activities, feedScope, followingIds, profile]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const firstName = profile?.full_name?.split(' ')[0] || profile?.username || 'Athlete';

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Record CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {profile && (
            <Link to="/profile">
              <Avatar
                src={profile.avatar_url}
                name={profile.full_name || profile.username}
                size="lg"
              />
            </Link>
          )}
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-white leading-none mt-0.5">
              {greeting}, {firstName}
            </h1>
          </div>
        </div>

        <Link
          to="/record"
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-semibold hover:bg-[#E04402] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <CircleDot className="w-4 h-4" />
          <span>Start GPS Activity</span>
        </Link>
      </div>

      {/* Main 2-Column Layout on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left / Main Feed Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Weekly Summary & Goals Card */}
          <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-zinc-950 dark:text-white">This Week</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Last 7 days training volume &amp; weekly goals
                </p>
              </div>
              <Link
                to="/profile"
                className="text-xs font-semibold text-[#FC4C02] hover:underline inline-flex items-center gap-1"
              >
                <span>Full stats</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Distance</p>
                <p className="font-mono-num text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white mt-0.5">
                  {formatDistanceKm(
                    weeklyStats.distanceMeters,
                    1,
                    userSettings.distance_unit
                  )}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Workout Time</p>
                <p className="font-mono-num text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white mt-0.5">
                  {formatDurationHuman(weeklyStats.durationSeconds)}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Activities</p>
                <p className="font-mono-num text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white mt-0.5">
                  {weeklyStats.count}
                </p>
              </div>
            </div>

            {/* Weekly Goals Progress Bars */}
            {(userSettings.weekly_distance_goal_meters > 0 ||
              userSettings.weekly_duration_goal_seconds > 0) && (
              <div className="py-4 border-b border-zinc-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {userSettings.weekly_distance_goal_meters > 0 && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="inline-flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-300">
                        <Target className="w-3.5 h-3.5 text-[#FC4C02]" />
                        Distance Goal (
                        {formatDistanceKm(
                          userSettings.weekly_distance_goal_meters,
                          0,
                          userSettings.distance_unit
                        )}
                        )
                      </span>
                      <span className="font-mono-num font-bold text-[#FC4C02]">
                        {distanceGoalPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FC4C02] transition-all"
                        style={{ width: `${distanceGoalPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {userSettings.weekly_duration_goal_seconds > 0 && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="inline-flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-300">
                        <Clock className="w-3.5 h-3.5 text-[#FC4C02]" />
                        Time Goal (
                        {formatDurationHuman(userSettings.weekly_duration_goal_seconds)})
                      </span>
                      <span className="font-mono-num font-bold text-[#FC4C02]">
                        {durationGoalPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${durationGoalPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <WeeklyVolumeChart activities={myActivities} />
          </section>

          {/* Feed Filter Segmented Bar */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => setFeedScope('following')}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  feedScope === 'following'
                    ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                Following
              </button>
              <button
                type="button"
                onClick={() => setFeedScope('all')}
                className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  feedScope === 'all'
                    ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                All Athletes
              </button>
            </div>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
              {visibleActivities.length} activities
            </span>
          </div>

          {/* Activity Feed */}
          {loadingActivities ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-32 bg-zinc-200 dark:bg-zinc-800 rounded" />
                      <div className="h-3 w-24 bg-zinc-100 dark:bg-zinc-800 rounded" />
                    </div>
                  </div>
                  <div className="h-44 bg-zinc-100 dark:bg-zinc-800 rounded-xl" />
                </div>
              ))}
            </div>
          ) : visibleActivities.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
              <h3 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
                Your feed is waiting
              </h3>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
                Record your first GPS workout or follow athletes from the community to see their sessions here.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link
                  to="/record"
                  className="min-h-[44px] px-5 rounded-xl bg-[#FC4C02] text-white text-sm font-semibold inline-flex items-center"
                >
                  Record First Activity
                </Link>
                <button
                  type="button"
                  onClick={() => setFeedScope('all')}
                  className="min-h-[44px] px-5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm font-semibold inline-flex items-center"
                >
                  Browse All Athletes
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {visibleActivities.map((activity) => (
                <ActivityCard key={activity.id} activity={activity} />
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Suggested Athletes */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
                Suggested Athletes
              </h2>
              <Link
                to="/explore"
                className="text-xs font-semibold text-[#FC4C02] hover:underline"
              >
                Explore
              </Link>
            </div>

            {suggestedAthletes.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No additional athletes to suggest right now.
              </p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {suggestedAthletes.slice(0, 5).map((athlete) => {
                  const isFollowing = followingIds.includes(athlete.id);
                  const isRequested = outgoingFollowRequestIds.includes(athlete.id);
                  return (
                    <div
                      key={athlete.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <Link
                        to={`/athlete/${athlete.id}`}
                        className="flex items-center gap-3 min-w-0 group"
                      >
                        <Avatar
                          src={athlete.avatar_url}
                          name={athlete.full_name || athlete.username}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-950 dark:text-white truncate group-hover:text-[#FC4C02]">
                            {athlete.full_name || athlete.username}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {athlete.location || `@${athlete.username}`}
                          </p>
                        </div>
                      </Link>

                      {isFollowing ? (
                        <button
                          type="button"
                          onClick={() =>
                            requestUnfollow({
                              id: athlete.id,
                              username: athlete.username,
                              full_name: athlete.full_name,
                            })
                          }
                          className="min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors shrink-0"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Following</span>
                        </button>
                      ) : isRequested ? (
                        <button
                          type="button"
                          onClick={() => void cancelFollowRequestAction(athlete.id)}
                          className="min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shrink-0"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Requested</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void followOrRequest(athlete.id)}
                          className="min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-zinc-950 dark:bg-[#FC4C02] text-white hover:bg-zinc-800 dark:hover:bg-[#E04402] transition-colors shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Follow</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
