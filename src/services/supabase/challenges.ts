import { requireSupabase } from './client';
import {
  Achievement,
  Challenge,
  ChallengeActivityFilter,
  ChallengeCadence,
  ChallengeParticipant,
  ChallengeType,
  ChallengeWithDetails,
  UserAchievement,
} from '../../types/database';

interface RawParticipantRow extends ChallengeParticipant {
  profiles: {
    id: string;
    username: string;
    full_name: string;
    avatar_url: string | null;
    location: string;
  } | null;
}

export async function fetchChallengesWithLeaderboards(
  currentUserId: string
): Promise<ChallengeWithDetails[]> {
  const supabase = requireSupabase();

  const { data: challengesData, error: challengesError } = await supabase
    .from('challenges')
    .select('*')
    .order('end_date', { ascending: true });

  if (challengesError) throw challengesError;
  const challenges = (challengesData ?? []) as Challenge[];

  const { data: participantsData, error: participantsError } = await supabase
    .from('challenge_participants')
    .select(
      `
      *,
      profiles:user_id (id, username, full_name, avatar_url, location)
    `
    )
    .order('progress', { ascending: false });

  if (participantsError) throw participantsError;
  const participants = (participantsData ?? []) as unknown as RawParticipantRow[];

  return challenges.map((ch) => {
    const chParticipants = participants
      .filter((p) => p.challenge_id === ch.id)
      .map((p) => ({
        ...p,
        athlete: p.profiles ?? {
          id: p.user_id,
          username: 'athlete',
          full_name: 'PULSERA Athlete',
          avatar_url: null,
          location: '',
        },
      }));

    return {
      ...ch,
      participant_count: chParticipants.length,
      my_participation: chParticipants.find((p) => p.user_id === currentUserId) ?? null,
      leaderboard: chParticipants.slice(0, 20),
    };
  });
}

export async function createChallenge(payload: {
  creatorId: string;
  title: string;
  description: string;
  challengeType: ChallengeType;
  cadence: ChallengeCadence;
  targetValue: number;
  activityType: ChallengeActivityFilter;
  startDate: string;
  endDate: string;
}): Promise<Challenge> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('challenges')
    .insert({
      creator_id: payload.creatorId,
      title: payload.title.trim(),
      description: payload.description.trim(),
      challenge_type: payload.challengeType,
      cadence: payload.cadence,
      target_value: payload.targetValue,
      activity_type: payload.activityType,
      start_date: payload.startDate,
      end_date: payload.endDate,
    })
    .select('*')
    .single();

  if (error) throw error;

  // Automatically enroll creator (best-effort)
  await supabase.rpc('join_challenge_and_sync', { p_challenge_id: data.id });
  return data as Challenge;
}

export async function joinChallenge(challengeId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('join_challenge_and_sync', {
    p_challenge_id: challengeId,
  });
  if (error) throw error;
  return data as ChallengeParticipant;
}

export async function leaveChallenge(challengeId: string, userId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase
    .from('challenge_participants')
    .delete()
    .eq('challenge_id', challengeId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function fetchAllAchievements(): Promise<Achievement[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('achievements').select('*');
  if (error) throw error;
  return (data ?? []) as Achievement[];
}

export async function fetchUserAchievements(userId: string): Promise<UserAchievement[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('user_achievements')
    .select(
      `
      *,
      achievement:achievement_id (*)
    `
    )
    .eq('user_id', userId)
    .order('earned_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as unknown as UserAchievement[];
}
