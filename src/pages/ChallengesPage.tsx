import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Compass,
  Flame,
  Plus,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { Avatar } from '../components/Avatar';
import {
  ChallengeActivityFilter,
  ChallengeCadence,
  ChallengeType,
  ChallengeWithDetails,
} from '../types/database';
import {
  activityTypeLabel,
  extractErrorMessage,
  formatDistanceKm,
  formatDurationHuman,
  sanitizeImageUrl,
} from '../utils/format';

const CADENCE_FILTERS: Array<{ value: ChallengeCadence | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom' },
];

export const ChallengesPage: React.FC = () => {
  const {
    profile,
    userSettings,
    challenges,
    achievements,
    userAchievements,
    joinChallengeAction,
    leaveChallengeAction,
    createChallengeAction,
    showToast,
  } = useApp();

  const [selectedChallenge, setSelectedChallenge] =
    useState<ChallengeWithDetails | null>(null);
  const [cadenceFilter, setCadenceFilter] = useState<ChallengeCadence | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create challenge modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cadence, setCadence] = useState<ChallengeCadence>('weekly');
  const [challengeType, setChallengeType] = useState<ChallengeType>('distance');
  const [activityType, setActivityType] = useState<ChallengeActivityFilter>('all');
  const [targetInput, setTargetInput] = useState('25');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10)
  );

  const visibleChallenges = useMemo(() => {
    if (cadenceFilter === 'all') return challenges;
    return challenges.filter((c) => (c.cadence || 'monthly') === cadenceFilter);
  }, [cadenceFilter, challenges]);

  const activeLeaderboardChallenge =
    selectedChallenge && visibleChallenges.find((c) => c.id === selectedChallenge.id)
      ? visibleChallenges.find((c) => c.id === selectedChallenge.id)!
      : visibleChallenges[0] ?? null;

  const formatChallengeValue = (ch: ChallengeWithDetails, val: number) => {
    if (ch.challenge_type === 'distance') {
      return formatDistanceKm(val, 1, userSettings.distance_unit);
    }
    if (ch.challenge_type === 'duration') return formatDurationHuman(val);
    return `${Math.round(val)} activities`;
  };

  const handleJoin = async (challengeId: string) => {
    setBusyId(challengeId);
    try {
      await joinChallengeAction(challengeId);
    } finally {
      setBusyId(null);
    }
  };

  const handleLeave = async (challengeId: string) => {
    setBusyId(challengeId);
    try {
      await leaveChallengeAction(challengeId);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericTarget = Number(targetInput);
    if (!title.trim() || !Number.isFinite(numericTarget) || numericTarget <= 0) {
      showToast('error', 'Enter a valid challenge title and target value.');
      return;
    }

    // Convert user unit to canonical storage unit (meters, seconds, or count)
    let targetValue = numericTarget;
    if (challengeType === 'distance') {
      targetValue =
        userSettings.distance_unit === 'mi'
          ? Math.round(numericTarget * 1609.344)
          : Math.round(numericTarget * 1000);
    } else if (challengeType === 'duration') {
      targetValue = Math.round(numericTarget * 60); // input is minutes
    } else {
      targetValue = Math.round(numericTarget);
    }

    setCreating(true);
    try {
      await createChallengeAction({
        title: title.trim(),
        description: description.trim(),
        challengeType,
        cadence,
        targetValue,
        activityType,
        startDate: new Date(`${startDate}T00:00:00`).toISOString(),
        endDate: new Date(`${endDate}T23:59:59`).toISOString(),
      });
      setCreateOpen(false);
      setTitle('');
      setDescription('');
    } catch (err) {
      showToast('error', extractErrorMessage(err, 'Could not create challenge.'));
    } finally {
      setCreating(false);
    }
  };

  const earnedIds = new Set(userAchievements.map((ua) => ua.achievement_id));

  const getAchievementIcon = (icon: string) => {
    if (icon === 'zap') return Zap;
    if (icon === 'flame') return Flame;
    if (icon === 'compass') return Compass;
    if (icon === 'trophy') return Trophy;
    return Award;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950 dark:text-zinc-50">
            Challenges &amp; Leaderboards
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Progress is verified automatically from your completed GPS activities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="min-h-[42px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create Challenge</span>
        </button>
      </div>

      {/* Cadence Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CADENCE_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setCadenceFilter(f.value)}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              cadenceFilter === f.value
                ? 'bg-zinc-950 text-white dark:bg-[#FC4C02]'
                : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Challenges Grid + Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {visibleChallenges.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-3">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No challenges match this cadence yet.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="min-h-[40px] px-4 rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-xs font-semibold"
              >
                Create the First Challenge
              </button>
            </div>
          ) : (
            visibleChallenges.map((ch) => {
              const joined = Boolean(ch.my_participation);
              const progressVal = ch.my_participation?.progress ?? 0;
              const pct = Math.min(Math.round((progressVal / ch.target_value) * 100), 100);
              const completed = Boolean(ch.my_participation?.completed_at) || pct >= 100;
              const badgeUrl = sanitizeImageUrl(ch.badge_image);
              const isSelected = activeLeaderboardChallenge?.id === ch.id;

              return (
                <article
                  key={ch.id}
                  className={`bg-white dark:bg-zinc-900 rounded-2xl border p-5 transition-colors ${
                    isSelected
                      ? 'border-zinc-900 dark:border-[#FC4C02]'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {badgeUrl ? (
                      <img
                        src={badgeUrl}
                        alt={ch.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-zinc-200 dark:border-zinc-700 shrink-0 bg-zinc-50"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center shrink-0">
                        <Trophy className="w-7 h-7 text-[#FC4C02]" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          <span className="uppercase font-semibold text-[#FC4C02] mr-1.5">
                            {ch.cadence || 'monthly'}
                          </span>
                          ·{' '}
                          {ch.activity_type === 'all'
                            ? 'All Sports'
                            : activityTypeLabel(ch.activity_type)}{' '}
                          · Target {formatChallengeValue(ch, ch.target_value)} ·{' '}
                          <span className="font-mono-num">
                            {new Date(ch.end_date).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>{' '}
                          end
                        </p>
                        {completed && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Completed</span>
                          </span>
                        )}
                      </div>

                      <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">
                        {ch.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                        {ch.description}
                      </p>
                    </div>
                  </div>

                  {joined && (
                    <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          Your Progress:{' '}
                          <span className="font-mono-num">
                            {formatChallengeValue(ch, progressVal)}
                          </span>
                        </span>
                        <span className="font-mono-num font-semibold text-[#FC4C02]">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            completed ? 'bg-emerald-600' : 'bg-[#FC4C02]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <Users className="w-4 h-4" />
                      <span className="font-mono-num">{ch.participant_count}</span>
                      <span>athletes joined</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedChallenge(ch)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                      >
                        Leaderboard
                      </button>

                      {joined ? (
                        <button
                          type="button"
                          disabled={busyId === ch.id}
                          onClick={() => void handleLeave(ch.id)}
                          className="min-h-[40px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
                        >
                          Leave
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === ch.id}
                          onClick={() => void handleJoin(ch.id)}
                          className="min-h-[40px] px-4 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] disabled:opacity-50"
                        >
                          {busyId === ch.id ? 'Joining...' : 'Join Challenge'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Leaderboard Panel */}
        <aside className="lg:col-span-5 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sticky top-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-zinc-100 dark:border-zinc-800">
            <div>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Challenge Standings
              </p>
              <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                {activeLeaderboardChallenge?.title ?? 'Leaderboard'}
              </h2>
            </div>
            <Trophy className="w-5 h-5 text-[#FC4C02] shrink-0" />
          </div>

          {!activeLeaderboardChallenge || activeLeaderboardChallenge.leaderboard.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No participants yet. Join this challenge to claim the top spot.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 mt-2">
              {activeLeaderboardChallenge.leaderboard.map((entry, idx) => {
                const isMe = profile?.id === entry.user_id;
                const name =
                  entry.athlete?.full_name || entry.athlete?.username || 'Athlete';
                return (
                  <div
                    key={entry.id}
                    className={`py-3 flex items-center justify-between gap-3 ${
                      isMe ? 'bg-orange-50/60 dark:bg-orange-950/30 -mx-2 px-2 rounded-xl' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono-num w-6 text-xs font-bold text-center ${
                          idx === 0 ? 'text-[#FC4C02]' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <Link
                        to={`/athlete/${entry.user_id}`}
                        className="flex items-center gap-2.5 min-w-0 group"
                      >
                        <Avatar src={entry.athlete?.avatar_url} name={name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 truncate group-hover:text-[#FC4C02]">
                            {name} {isMe && '(You)'}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            @{entry.athlete?.username ?? 'athlete'}
                          </p>
                        </div>
                      </Link>
                    </div>

                    <span className="font-mono-num text-xs font-bold text-zinc-950 dark:text-zinc-100 shrink-0">
                      {formatChallengeValue(activeLeaderboardChallenge, entry.progress)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      {/* Achievements Showcase */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
            Athlete Achievements
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Milestones unlocked automatically from your verified activity records.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {achievements.map((ach) => {
            const unlocked = earnedIds.has(ach.id);
            const Icon = getAchievementIcon(ach.icon);
            return (
              <div
                key={ach.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  unlocked
                    ? 'bg-white dark:bg-zinc-900 border-zinc-900 dark:border-[#FC4C02]'
                    : 'bg-zinc-50 dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      unlocked
                        ? 'bg-[#FC4C02] text-white'
                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      unlocked
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {unlocked ? 'Earned' : 'Locked'}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-100 mt-3">
                  {ach.title}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                  {ach.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Create Challenge Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Create Challenge"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-zinc-50">
                Create Fitness Challenge
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateChallenge} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Weekly 25K Consistency Run"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Log distance or sessions with the PULSERA community."
                  className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Cadence
                  </label>
                  <select
                    value={cadence}
                    onChange={(e) => setCadence(e.target.value as ChallengeCadence)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Sport Filter
                  </label>
                  <select
                    value={activityType}
                    onChange={(e) =>
                      setActivityType(e.target.value as ChallengeActivityFilter)
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  >
                    <option value="all">All Sports</option>
                    <option value="running">Running</option>
                    <option value="walking">Walking</option>
                    <option value="cycling">Cycling</option>
                    <option value="hiking">Hiking</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Goal Metric
                  </label>
                  <select
                    value={challengeType}
                    onChange={(e) => setChallengeType(e.target.value as ChallengeType)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  >
                    <option value="distance">
                      Distance ({userSettings.distance_unit})
                    </option>
                    <option value="duration">Duration (minutes)</option>
                    <option value="activities">Activity Count</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Target (
                    {challengeType === 'distance'
                      ? userSettings.distance_unit
                      : challengeType === 'duration'
                      ? 'mins'
                      : 'workouts'}
                    )
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[42px] px-5 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Publish Challenge'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
