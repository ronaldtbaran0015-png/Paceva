-- =============================================================================
-- PULSERA Database Migration 001: Initial Schema, Constraints, and Indexes
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. PROFILES
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(username) >= 3 and username ~ '^[a-zA-Z0-9_]+$'),
  full_name text not null default '',
  avatar_url text,
  cover_url text,
  bio text not null default '',
  location text not null default '',
  date_of_birth date,
  preferred_activities text[] not null default array['running']::text[],
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_username on public.profiles (lower(username));
create index if not exists idx_profiles_location on public.profiles (location);

-- -----------------------------------------------------------------------------
-- 2. ACTIVITIES
-- -----------------------------------------------------------------------------
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 140),
  activity_type text not null check (activity_type in ('running', 'walking', 'cycling', 'hiking')),
  distance_meters double precision not null default 0 check (distance_meters >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  moving_time_seconds integer not null default 0 check (moving_time_seconds >= 0),
  average_pace double precision not null default 0 check (average_pace >= 0),
  average_speed double precision not null default 0 check (average_speed >= 0),
  elevation_gain double precision not null default 0 check (elevation_gain >= 0),
  calories integer not null default 0 check (calories >= 0),
  photo_url text,
  start_time timestamptz not null default now(),
  end_time timestamptz not null default now(),
  route_geometry jsonb not null default '[]'::jsonb,
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'private')),
  created_at timestamptz not null default now()
);

create index if not exists idx_activities_user_start on public.activities (user_id, start_time desc);
create index if not exists idx_activities_type_visibility on public.activities (activity_type, visibility, start_time desc);
create index if not exists idx_activities_created_at on public.activities (created_at desc);

-- -----------------------------------------------------------------------------
-- 3. ACTIVITY POINTS (GPS Breadcrumbs)
-- -----------------------------------------------------------------------------
create table if not exists public.activity_points (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  altitude double precision,
  accuracy double precision,
  recorded_at timestamptz not null default now(),
  sequence_number integer not null check (sequence_number >= 0),
  unique (activity_id, sequence_number)
);

create index if not exists idx_activity_points_activity_seq on public.activity_points (activity_id, sequence_number asc);

-- -----------------------------------------------------------------------------
-- 4. FOLLOWS
-- -----------------------------------------------------------------------------
create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint follows_no_self_follow check (follower_id <> following_id),
  constraint follows_unique_pair unique (follower_id, following_id)
);

create index if not exists idx_follows_follower on public.follows (follower_id);
create index if not exists idx_follows_following on public.follows (following_id);

-- -----------------------------------------------------------------------------
-- 5. KUDOS
-- -----------------------------------------------------------------------------
create table if not exists public.kudos (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint kudos_unique_user_activity unique (activity_id, user_id)
);

create index if not exists idx_kudos_activity on public.kudos (activity_id);
create index if not exists idx_kudos_user on public.kudos (user_id);

-- -----------------------------------------------------------------------------
-- 6. COMMENTS
-- -----------------------------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_comments_activity_created on public.comments (activity_id, created_at asc);

-- -----------------------------------------------------------------------------
-- 7. CHALLENGES
-- -----------------------------------------------------------------------------
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  challenge_type text not null check (challenge_type in ('distance', 'duration', 'activities')),
  target_value double precision not null check (target_value > 0),
  activity_type text not null check (activity_type in ('all', 'running', 'walking', 'cycling', 'hiking')),
  start_date timestamptz not null,
  end_date timestamptz not null,
  badge_image text,
  created_at timestamptz not null default now(),
  constraint challenges_valid_dates check (end_date > start_date)
);

create index if not exists idx_challenges_dates on public.challenges (start_date, end_date);

-- -----------------------------------------------------------------------------
-- 8. CHALLENGE PARTICIPANTS
-- -----------------------------------------------------------------------------
create table if not exists public.challenge_participants (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  progress double precision not null default 0 check (progress >= 0),
  joined_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint challenge_participants_unique unique (challenge_id, user_id)
);

create index if not exists idx_challenge_participants_leaderboard
  on public.challenge_participants (challenge_id, progress desc, joined_at asc);
create index if not exists idx_challenge_participants_user on public.challenge_participants (user_id);

-- -----------------------------------------------------------------------------
-- 9. NOTIFICATIONS
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  notification_type text not null check (
    notification_type in (
      'follow',
      'kudo',
      'comment',
      'challenge_joined',
      'challenge_completed',
      'achievement_earned'
    )
  ),
  reference_id uuid,
  message text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient_unread
  on public.notifications (recipient_id, is_read, created_at desc);

-- -----------------------------------------------------------------------------
-- 10. ACHIEVEMENTS
-- -----------------------------------------------------------------------------
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  title text not null unique,
  description text not null,
  icon text not null,
  requirement_type text not null check (
    requirement_type in (
      'total_distance_meters',
      'single_activity_meters',
      'total_activities',
      'total_elevation_meters',
      'challenges_completed'
    )
  ),
  requirement_value double precision not null check (requirement_value > 0)
);

-- -----------------------------------------------------------------------------
-- 11. USER ACHIEVEMENTS
-- -----------------------------------------------------------------------------
create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  earned_at timestamptz not null default now(),
  constraint user_achievements_unique unique (user_id, achievement_id)
);

create index if not exists idx_user_achievements_user on public.user_achievements (user_id, earned_at desc);
