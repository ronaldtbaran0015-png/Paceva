-- =============================================================================
-- PULSERA Database Migration 005: PostGIS, Routes, Privacy, Follow Requests,
-- Blocking, Settings & Extended Athlete Fields (Incremental / Non-Destructive)
-- =============================================================================

-- 1. Enable PostGIS for spatial route indexing & radius search
create extension if not exists postgis;

-- 2. Extend profiles with contact, deactivation, preferred location, privacy & home blur
alter table public.profiles
  add column if not exists phone text,
  add column if not exists is_deactivated boolean not null default false,
  add column if not exists deactivated_at timestamptz,
  add column if not exists preferred_latitude double precision,
  add column if not exists preferred_longitude double precision,
  add column if not exists preferred_location_label text,
  add column if not exists profile_visibility_details jsonb not null default '{"show_location": true, "show_bio": true, "show_stats": true}'::jsonb,
  add column if not exists home_privacy_radius_meters integer not null default 0 check (home_privacy_radius_meters in (0, 200, 500, 1000)),
  add column if not exists last_active_at timestamptz not null default now();

create index if not exists idx_profiles_active on public.profiles (is_deactivated);

-- 3. Routes table for nearby route discovery & curated community courses
create table if not exists public.routes (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references public.profiles(id) on delete set null,
  activity_id uuid references public.activities(id) on delete set null,
  title text not null check (char_length(trim(title)) > 0 and char_length(title) <= 160),
  description text not null default '',
  activity_type text not null check (activity_type in ('running', 'walking', 'cycling', 'hiking')),
  distance_meters double precision not null default 0 check (distance_meters >= 0),
  estimated_duration_seconds integer not null default 0 check (estimated_duration_seconds >= 0),
  elevation_gain double precision not null default 0 check (elevation_gain >= 0),
  difficulty text not null default 'moderate' check (difficulty in ('easy', 'moderate', 'hard')),
  start_latitude double precision not null check (start_latitude between -90 and 90),
  start_longitude double precision not null check (start_longitude between -180 and 180),
  start_geog geography(Point, 4326),
  location_label text not null default '',
  route_geometry jsonb not null default '[]'::jsonb,
  encoded_polyline text,
  is_public boolean not null default true,
  popularity_score integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_routes_start_geog on public.routes using gist (start_geog);
create index if not exists idx_routes_type_public on public.routes (activity_type, is_public, popularity_score desc, created_at desc);

-- 4. Extend activities with description, visibility hiding, route reference & spatial origin
alter table public.activities
  add column if not exists description text not null default '',
  add column if not exists is_hidden boolean not null default false,
  add column if not exists route_id uuid references public.routes(id) on delete set null,
  add column if not exists start_latitude double precision,
  add column if not exists start_longitude double precision,
  add column if not exists start_geog geography(Point, 4326),
  add column if not exists location_name text;

create index if not exists idx_activities_start_geog on public.activities using gist (start_geog);

-- 5. Saved / Favorite Routes
create table if not exists public.saved_routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  route_id uuid not null references public.routes(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint saved_routes_unique unique (user_id, route_id)
);

create index if not exists idx_saved_routes_user on public.saved_routes (user_id, created_at desc);

-- 6. Saved / Favorite Activities
create table if not exists public.saved_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint saved_activities_unique unique (user_id, activity_id)
);

create index if not exists idx_saved_activities_user on public.saved_activities (user_id, created_at desc);

-- 7. Route Reports (inaccurate or unsafe routes)
create table if not exists public.route_reports (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('unsafe', 'inaccurate_distance', 'closed_trail', 'private_property', 'other')),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_route_reports_route on public.route_reports (route_id, created_at desc);

-- 8. Follow Requests (Private account approval workflow)
create table if not exists public.follow_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint follow_requests_no_self check (requester_id <> target_id),
  constraint follow_requests_unique unique (requester_id, target_id)
);

create index if not exists idx_follow_requests_target_status on public.follow_requests (target_id, status, created_at desc);
create index if not exists idx_follow_requests_requester on public.follow_requests (requester_id, status);

-- 9. Blocked Users
create table if not exists public.blocked_users (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint blocked_users_no_self check (blocker_id <> blocked_id),
  constraint blocked_users_unique unique (blocker_id, blocked_id)
);

create index if not exists idx_blocked_users_blocker on public.blocked_users (blocker_id);
create index if not exists idx_blocked_users_blocked on public.blocked_users (blocked_id);

-- 10. User Reports
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('harassment', 'spam', 'fake_activities', 'impersonation', 'other')),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at timestamptz not null default now(),
  constraint user_reports_no_self check (reporter_id <> reported_user_id)
);

-- 11. User Settings (Preferences, Goals, Notification Toggles, Default Privacy)
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  distance_unit text not null default 'km' check (distance_unit in ('km', 'mi')),
  pace_unit text not null default 'per_km' check (pace_unit in ('per_km', 'per_mi')),
  preferred_activity text not null default 'running' check (preferred_activity in ('running', 'walking', 'cycling', 'hiking')),
  map_type text not null default 'roadmap' check (map_type in ('roadmap', 'terrain', 'satellite', 'hybrid')),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  language text not null default 'en',
  default_activity_visibility text not null default 'public' check (default_activity_visibility in ('public', 'followers', 'private')),
  weekly_distance_goal_meters double precision not null default 20000 check (weekly_distance_goal_meters >= 0),
  weekly_duration_goal_seconds integer not null default 7200 check (weekly_duration_goal_seconds >= 0),
  notify_new_followers boolean not null default true,
  notify_follow_requests boolean not null default true,
  notify_kudos boolean not null default true,
  notify_comments boolean not null default true,
  notify_challenges boolean not null default true,
  notify_achievements boolean not null default true,
  notify_announcements boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 12. Extend challenges with creator_id & cadence (daily/weekly/monthly/custom)
alter table public.challenges
  add column if not exists creator_id uuid references public.profiles(id) on delete set null,
  add column if not exists cadence text not null default 'monthly' check (cadence in ('daily', 'weekly', 'monthly', 'custom'));

-- 13. Expand notification types to support follow requests & acceptance
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications
  add constraint notifications_notification_type_check check (
    notification_type in (
      'follow',
      'follow_request',
      'follow_accepted',
      'kudo',
      'comment',
      'challenge_joined',
      'challenge_completed',
      'achievement_earned'
    )
  );
