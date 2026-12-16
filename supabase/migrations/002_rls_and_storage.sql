-- =============================================================================
-- PULSERA Database Migration 002: Row Level Security (RLS), Storage & Realtime
-- =============================================================================

-- Helper function: determine if viewer can access a target activity
create or replace function public.can_view_activity(p_activity_user_id uuid, p_visibility text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when auth.uid() = p_activity_user_id then true
      when p_visibility = 'private' then false
      when p_visibility = 'public' then
        not exists (
          select 1 from public.profiles pr
          where pr.id = p_activity_user_id and pr.is_private = true
        )
        or exists (
          select 1 from public.follows f
          where f.follower_id = auth.uid() and f.following_id = p_activity_user_id
        )
      when p_visibility = 'followers' then
        exists (
          select 1 from public.follows f
          where f.follower_id = auth.uid() and f.following_id = p_activity_user_id
        )
      else false
    end;
$$;

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.activities enable row level security;
alter table public.activity_points enable row level security;
alter table public.follows enable row level security;
alter table public.kudos enable row level security;
alter table public.comments enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;
alter table public.notifications enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;

-- Grant base table & schema privileges (RLS policies still enforce row access)
grant usage on schema public to anon, authenticated;
grant select on public.challenges, public.achievements to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.activities to authenticated;
grant select, insert, delete on public.activity_points to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select, insert, delete on public.kudos to authenticated;
grant select, insert, update, delete on public.comments to authenticated;
grant select, insert, delete on public.challenge_participants to authenticated;
grant select, update, delete on public.notifications to authenticated;
grant select on public.user_achievements to authenticated;
grant execute on function public.can_view_activity(uuid, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- PROFILES POLICIES
-- -----------------------------------------------------------------------------
create policy "Profiles are viewable by authenticated users when public or followed"
  on public.profiles for select
  using (
    auth.uid() = id
    or is_private = false
    or exists (
      select 1 from public.follows f
      where f.follower_id = auth.uid() and f.following_id = profiles.id
    )
  );

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update only their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- -----------------------------------------------------------------------------
-- ACTIVITIES POLICIES
-- -----------------------------------------------------------------------------
create policy "Activities are viewable based on visibility and follow status"
  on public.activities for select
  using (public.can_view_activity(user_id, visibility));

create policy "Authenticated users can create their own activities"
  on public.activities for insert
  with check (auth.uid() = user_id);

create policy "Users can update only their own activities"
  on public.activities for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete only their own activities"
  on public.activities for delete
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- ACTIVITY POINTS POLICIES
-- -----------------------------------------------------------------------------
create policy "Activity points inherit activity visibility"
  on public.activity_points for select
  using (
    exists (
      select 1 from public.activities a
      where a.id = activity_points.activity_id
        and public.can_view_activity(a.user_id, a.visibility)
    )
  );

create policy "Users can insert GPS points only for their own activities"
  on public.activity_points for insert
  with check (
    exists (
      select 1 from public.activities a
      where a.id = activity_points.activity_id
        and a.user_id = auth.uid()
    )
  );

create policy "Users can delete GPS points only for their own activities"
  on public.activity_points for delete
  using (
    exists (
      select 1 from public.activities a
      where a.id = activity_points.activity_id
        and a.user_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- FOLLOWS POLICIES
-- -----------------------------------------------------------------------------
create policy "Follow relationships are readable"
  on public.follows for select
  using (auth.uid() is not null);

create policy "Users can follow other athletes as themselves"
  on public.follows for insert
  with check (auth.uid() = follower_id and follower_id <> following_id);

create policy "Users can unfollow athletes they follow"
  on public.follows for delete
  using (auth.uid() = follower_id);

-- -----------------------------------------------------------------------------
-- KUDOS POLICIES
-- -----------------------------------------------------------------------------
create policy "Kudos are readable on visible activities"
  on public.kudos for select
  using (
    exists (
      select 1 from public.activities a
      where a.id = kudos.activity_id
        and public.can_view_activity(a.user_id, a.visibility)
    )
  );

create policy "Authenticated users can give kudos on visible activities"
  on public.kudos for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.activities a
      where a.id = kudos.activity_id
        and public.can_view_activity(a.user_id, a.visibility)
    )
  );

create policy "Users can remove their own kudos"
  on public.kudos for delete
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- COMMENTS POLICIES
-- -----------------------------------------------------------------------------
create policy "Comments are readable on visible activities"
  on public.comments for select
  using (
    exists (
      select 1 from public.activities a
      where a.id = comments.activity_id
        and public.can_view_activity(a.user_id, a.visibility)
    )
  );

create policy "Authenticated users can comment on visible activities"
  on public.comments for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.activities a
      where a.id = comments.activity_id
        and public.can_view_activity(a.user_id, a.visibility)
    )
  );

create policy "Users can update their own comments"
  on public.comments for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own comments or comments on their activity"
  on public.comments for delete
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.activities a
      where a.id = comments.activity_id and a.user_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- CHALLENGES & PARTICIPANTS POLICIES
-- -----------------------------------------------------------------------------
create policy "Challenges are publicly readable"
  on public.challenges for select
  using (true);

create policy "Challenge participants are readable for leaderboards"
  on public.challenge_participants for select
  using (auth.uid() is not null);

-- Progress is strictly server-calculated via triggers/RPC; initial insert starts at 0
create policy "Users can join challenges with zero initial client progress"
  on public.challenge_participants for insert
  with check (auth.uid() = user_id and progress = 0 and completed_at is null);

create policy "Users can leave challenges"
  on public.challenge_participants for delete
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- NOTIFICATIONS POLICIES
-- -----------------------------------------------------------------------------
create policy "Users can view only their own notifications"
  on public.notifications for select
  using (auth.uid() = recipient_id);

create policy "Users can mark their own notifications as read"
  on public.notifications for update
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

create policy "Users can delete their own notifications"
  on public.notifications for delete
  using (auth.uid() = recipient_id);

-- -----------------------------------------------------------------------------
-- ACHIEVEMENTS POLICIES
-- -----------------------------------------------------------------------------
create policy "Achievements definitions are publicly readable"
  on public.achievements for select
  using (true);

create policy "Earned user achievements are readable"
  on public.user_achievements for select
  using (auth.uid() is not null);

-- -----------------------------------------------------------------------------
-- STORAGE BUCKETS & POLICIES
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('covers', 'covers', true),
  ('activity-photos', 'activity-photos', true),
  ('achievements', 'achievements', true)
on conflict (id) do nothing;

create policy "Public read access for PULSERA media buckets"
  on storage.objects for select
  using (bucket_id in ('avatars', 'covers', 'activity-photos', 'achievements'));

create policy "Authenticated users can upload media into their own folder"
  on storage.objects for insert
  with check (
    bucket_id in ('avatars', 'covers', 'activity-photos')
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update their own uploaded media"
  on storage.objects for update
  using (
    bucket_id in ('avatars', 'covers', 'activity-photos')
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete their own uploaded media"
  on storage.objects for delete
  using (
    bucket_id in ('avatars', 'covers', 'activity-photos')
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- -----------------------------------------------------------------------------
-- REALTIME PUBLICATION
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activities'
  ) then
    alter publication supabase_realtime add table public.activities;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kudos'
  ) then
    alter publication supabase_realtime add table public.kudos;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comments'
  ) then
    alter publication supabase_realtime add table public.comments;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'challenge_participants'
  ) then
    alter publication supabase_realtime add table public.challenge_participants;
  end if;
end $$;
