import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {Award, CheckCircle2, Trophy, Users, Zap, Flame, Compass} from 'lucide-react';
import {useApp} from '../contexts/AppContext';
import {Avatar} from '../components/Avatar';
import {ChallengeWithDetails} from '../types/database';
import {
  activityTypeLabel,
  formatDistanceKm,
  formatDurationHuman,
  sanitizeImageUrl,
} from '../utils/format';

export const ChallengesPage: React.FC = () => {
  const {
    profile,
    challenges,
    achievements,
    userAchievements,
    joinChallengeAction,
    leaveChallengeAction,
  } = useApp();

  const [selectedChallenge, setSelectedChallenge] =
    useState<ChallengeWithDetails | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const activeLeaderboardChallenge =
    selectedChallenge && challenges.find((c) => c.id === selectedChallenge.id)
      ? challenges.find((c) => c.id === selectedChallenge.id)!
      : challenges[0] ?? null;

  const formatChallengeValue = (ch: ChallengeWithDetails, val: number) => {
    if (ch.challenge_type === 'distance') return formatDistanceKm(val, 1);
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
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-zinc-950">
          Challenges &amp; Leaderboards
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Progress is verified automatically from your completed GPS activities.
        </p>
      </div>

      {/* Challenges Grid + Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {challenges.length === 0 ? (
            <div className="bg-white rounded-2xl border border-zinc-200 p-8 text-center text-sm text-zinc-500">
              No active challenges found. Run <code className="font-mono text-xs">supabase/seed.sql</code> to populate initial challenges.
            </div>
          ) : (
            challenges.map((ch) => {
              const joined = Boolean(ch.my_participation);
              const progressVal = ch.my_participation?.progress ?? 0;
              const pct = Math.min(Math.round((progressVal / ch.target_value) * 100), 100);
              const completed = Boolean(ch.my_participation?.completed_at) || pct >= 100;
              const badgeUrl = sanitizeImageUrl(ch.badge_image);
              const isSelected = activeLeaderboardChallenge?.id === ch.id;

              return (
                <article
                  key={ch.id}
                  className={`bg-white rounded-2xl border p-5 transition-colors ${
                    isSelected ? 'border-zinc-900' : 'border-zinc-200'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {badgeUrl ? (
                      <img
                        src={badgeUrl}
                        alt={ch.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-zinc-200 shrink-0 bg-zinc-50"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-zinc-100 flex items-center justify-center shrink-0">
                        <Trophy className="w-7 h-7 text-[#FC4C02]" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-zinc-500">
                          {ch.activity_type === 'all'
                            ? 'All Sports'
                            : activityTypeLabel(ch.activity_type)}{' '}
                          · Target {formatChallengeValue(ch, ch.target_value)} ·{' '}
                          <span className="font-mono-num">
                            {new Date(ch.end_date).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>{' '}
                          end
                        </p>
                        {completed && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Completed</span>
                          </span>
                        )}
                      </div>

                      <h2 className="font-display text-2xl font-bold text-zinc-950 mt-0.5">
                        {ch.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                        {ch.description}
                      </p>
                    </div>
                  </div>

                  {joined && (
                    <div className="mt-4 pt-4 border-t border-zinc-100">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-zinc-900">
                          Your Progress:{' '}
                          <span className="font-mono-num">
                            {formatChallengeValue(ch, progressVal)}
                          </span>
                        </span>
                        <span className="font-mono-num font-semibold text-[#FC4C02]">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            completed ? 'bg-emerald-600' : 'bg-[#FC4C02]'
                          }`}
                          style={{width: `${pct}%`}}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                      <Users className="w-4 h-4" />
                      <span className="font-mono-num">{ch.participant_count}</span>
                      <span>athletes joined</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedChallenge(ch)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-semibold hover:bg-zinc-200 transition-colors"
                      >
                        Leaderboard
                      </button>

                      {joined ? (
                        <button
                          type="button"
                          disabled={busyId === ch.id}
                          onClick={() => void handleLeave(ch.id)}
                          className="min-h-[40px] px-4 rounded-xl border border-zinc-300 text-zinc-700 text-xs font-semibold hover:bg-zinc-50 disabled:opacity-50"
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
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200 p-5 sticky top-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-zinc-100">
            <div>
              <p className="text-[11px] font-medium text-zinc-500">Challenge Standings</p>
              <h2 className="font-display text-xl font-bold text-zinc-950">
                {activeLeaderboardChallenge?.title ?? 'Leaderboard'}
              </h2>
            </div>
            <Trophy className="w-5 h-5 text-[#FC4C02] shrink-0" />
          </div>

          {!activeLeaderboardChallenge || activeLeaderboardChallenge.leaderboard.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              No participants yet. Join this challenge to claim the top spot.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 mt-2">
              {activeLeaderboardChallenge.leaderboard.map((entry, idx) => {
                const isMe = profile?.id === entry.user_id;
                const name =
                  entry.athlete?.full_name || entry.athlete?.username || 'Athlete';
                return (
                  <div
                    key={entry.id}
                    className={`py-3 flex items-center justify-between gap-3 ${
                      isMe ? 'bg-orange-50/60 -mx-2 px-2 rounded-xl' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono-num w-6 text-xs font-bold text-center ${
                          idx === 0 ? 'text-[#FC4C02]' : 'text-zinc-500'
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
                          <p className="text-xs font-semibold text-zinc-950 truncate group-hover:text-[#FC4C02]">
                            {name} {isMe && '(You)'}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            @{entry.athlete?.username ?? 'athlete'}
                          </p>
                        </div>
                      </Link>
                    </div>

                    <span className="font-mono-num text-xs font-bold text-zinc-950 shrink-0">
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
          <h2 className="font-display text-2xl font-bold text-zinc-950">
            Athlete Achievements
          </h2>
          <p className="text-xs text-zinc-500">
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
                    ? 'bg-white border-zinc-900'
                    : 'bg-zinc-50 border-zinc-200 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      unlocked
                        ? 'bg-[#FC4C02] text-white'
                        : 'bg-zinc-200 text-zinc-500'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      unlocked ? 'text-emerald-700' : 'text-zinc-500'
                    }`}
                  >
                    {unlocked ? 'Earned' : 'Locked'}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-zinc-950 mt-3">{ach.title}</h3>
                <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                  {ach.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
