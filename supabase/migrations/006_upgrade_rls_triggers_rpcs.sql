-- =============================================================================
-- PULSERA Database Migration 006: Upgraded RLS, Blocking, Follow-Request RPCs,
-- Spatial Route Search, Triggers & Explicit Grants
-- =============================================================================

-- 1. Blocking helper (bidirectional check)
create or replace function public.is_blocked_between(p_user_a uuid, p_user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when p_user_a is null or p_user_b is null then false
      else exists (
        select 1
        from public.blocked_users b
        where (b.blocker_id = p_user_a and b.blocked_id = p_user_b)
           or (b.blocker_id = p_user_b and b.blocked_id = p_user_a)
      )
    end;
$$;

-- 2. Update activity visibility check (respects blocking, deactivation, hidden flag, privacy)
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
      when public.is_blocked_between(auth.uid(), p_activity_user_id) then false
      when exists (
        select 1 from public.profiles pr
        where pr.id = p_activity_user_id and pr.is_deactivated = true
      ) then false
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

-- 3. Minimal safe profile preview RPC for locked private profiles (never exposes PII/stats)
create or replace function public.get_profile_preview(p_target_id uuid)
returns table (
  id uuid,
  username text,
  full_name text,
  avatar_url text,
  is_private boolean,
  is_deactivated boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pr.id,
    pr.username,
    pr.full_name,
    pr.avatar_url,
    pr.is_private,
    pr.is_deactivated
  from public.profiles pr
  where pr.id = p_target_id
    and pr.is_deactivated = false
    and not public.is_blocked_between(auth.uid(), pr.id);
$$;

-- 4. Spatial sync triggers for routes & activities
create or replace function public.sync_route_geog()
returns trigger
language plpgsql
as $$
begin
  if new.start_latitude is not null and new.start_longitude is not null then
    new.start_geog = ST_SetSRID(ST_MakePoint(new.start_longitude, new.start_latitude), 4326)::geography;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_routes_sync_geog on public.routes;
create trigger trg_routes_sync_geog
  before insert or update on public.routes
  for each row execute function public.sync_route_geog();

create or replace function public.sync_activity_geog()
returns trigger
language plpgsql
as $$
declare
  v_first jsonb;
  v_lat double precision;
  v_lng double precision;
begin
  if (new.start_latitude is null or new.start_longitude is null)
     and jsonb_typeof(new.route_geometry) = 'array'
     and jsonb_array_length(new.route_geometry) > 0 then
    v_first := new.route_geometry->0;
    v_lat := (v_first->>'lat')::double precision;
    v_lng := (v_first->>'lng')::double precision;
    if v_lat between -90 and 90 and v_lng between -180 and 180 then
      new.start_latitude := v_lat;
      new.start_longitude := v_lng;
    end if;
  end if;

  if new.start_latitude is not null and new.start_longitude is not null then
    new.start_geog := ST_SetSRID(ST_MakePoint(new.start_longitude, new.start_latitude), 4326)::geography;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_activities_sync_geog on public.activities;
create trigger trg_activities_sync_geog
  before insert or update on public.activities
  for each row execute function public.sync_activity_geog();

-- Updated_at triggers for new tables
drop trigger if exists trg_follow_requests_updated_at on public.follow_requests;
create trigger trg_follow_requests_updated_at
  before update on public.follow_requests
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.handle_updated_at();

-- 5. Spatial RPC: Find nearby routes sorted by distance
create or replace function public.find_nearby_routes(
  p_lat double precision,
  p_lng double precision,
  p_radius_meters double precision default 5000,
  p_activity_type text default 'all',
  p_limit integer default 30
)
returns table (
  id uuid,
  creator_id uuid,
  activity_id uuid,
  title text,
  description text,
  activity_type text,
  distance_meters double precision,
  estimated_duration_seconds integer,
  elevation_gain double precision,
  difficulty text,
  start_latitude double precision,
  start_longitude double precision,
  location_label text,
  route_geometry jsonb,
  encoded_polyline text,
  is_public boolean,
  popularity_score integer,
  created_at timestamptz,
  distance_from_user_meters double precision
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.id,
    r.creator_id,
    r.activity_id,
    r.title,
    r.description,
    r.activity_type,
    r.distance_meters,
    r.estimated_duration_seconds,
    r.elevation_gain,
    r.difficulty,
    r.start_latitude,
    r.start_longitude,
    r.location_label,
    r.route_geometry,
    r.encoded_polyline,
    r.is_public,
    r.popularity_score,
    r.created_at,
    ST_Distance(
      r.start_geog,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
    ) as distance_from_user_meters
  from public.routes r
  where
    (r.is_public = true or r.creator_id = auth.uid())
    and (r.creator_id is null or not public.is_blocked_between(auth.uid(), r.creator_id))
    and (p_activity_type = 'all' or r.activity_type = p_activity_type)
    and ST_DWithin(
      r.start_geog,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      greatest(p_radius_meters, 500)
    )
  order by distance_from_user_meters asc, r.popularity_score desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- 6. Follow Request & Follower Management RPCs
create or replace function public.send_follow_or_request(p_target_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_private boolean;
  v_is_deactivated boolean;
  v_notify_req boolean := true;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if v_uid = p_target_id then
    raise exception 'You cannot follow yourself';
  end if;
  if public.is_blocked_between(v_uid, p_target_id) then
    raise exception 'Cannot follow this athlete';
  end if;

  select is_private, is_deactivated into v_is_private, v_is_deactivated
  from public.profiles where id = p_target_id;

  if not found or v_is_deactivated then
    raise exception 'Athlete account is unavailable';
  end if;

  if exists (select 1 from public.follows where follower_id = v_uid and following_id = p_target_id) then
    return 'following';
  end if;

  if v_is_private then
    insert into public.follow_requests (requester_id, target_id, status)
    values (v_uid, p_target_id, 'pending')
    on conflict (requester_id, target_id)
    do update set status = 'pending', updated_at = now();

    select coalesce(notify_follow_requests, true) into v_notify_req
    from public.user_settings where user_id = p_target_id;

    if coalesce(v_notify_req, true) then
      insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
      values (p_target_id, v_uid, 'follow_request', v_uid, 'requested to follow you');
    end if;

    return 'requested';
  else
    insert into public.follows (follower_id, following_id)
    values (v_uid, p_target_id)
    on conflict (follower_id, following_id) do nothing;
    return 'following';
  end if;
end;
$$;

create or replace function public.respond_to_follow_request(p_request_id uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.follow_requests%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_req from public.follow_requests
  where id = p_request_id and target_id = v_uid;

  if not found then
    raise exception 'Follow request not found';
  end if;

  if p_action = 'accept' then
    update public.follow_requests set status = 'accepted', updated_at = now() where id = p_request_id;
    insert into public.follows (follower_id, following_id)
    values (v_req.requester_id, v_req.target_id)
    on conflict (follower_id, following_id) do nothing;

    insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
    values (v_req.requester_id, v_uid, 'follow_accepted', v_uid, 'accepted your follow request');
    return 'accepted';
  elsif p_action = 'decline' then
    delete from public.follow_requests where id = p_request_id;
    return 'declined';
  else
    raise exception 'Invalid action';
  end if;
end;
$$;

create or replace function public.remove_follower(p_follower_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  delete from public.follows where follower_id = p_follower_id and following_id = v_uid;
  delete from public.follow_requests where requester_id = p_follower_id and target_id = v_uid;
end;
$$;

create or replace function public.reactivate_my_account()
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  update public.profiles
  set is_deactivated = false, deactivated_at = null, updated_at = now()
  where id = v_uid
  returning * into v_profile;
  return v_profile;
end;
$$;

-- 7. Blocking cleanup trigger (automatically removes follows & pending requests in both directions)
create or replace function public.cleanup_relationships_on_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);

  delete from public.follow_requests
  where (requester_id = new.blocker_id and target_id = new.blocked_id)
     or (requester_id = new.blocked_id and target_id = new.blocker_id);

  return new;
end;
$$;

drop trigger if exists trg_blocked_users_cleanup on public.blocked_users;
create trigger trg_blocked_users_cleanup
  after insert on public.blocked_users
  for each row execute function public.cleanup_relationships_on_block();

-- 8. Update notification triggers to respect user_settings preferences
create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enabled boolean := true;
begin
  select coalesce(notify_new_followers, true) into v_enabled
  from public.user_settings where user_id = new.following_id;

  if coalesce(v_enabled, true) then
    insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
    values (new.following_id, new.follower_id, 'follow', new.id, 'started following you');
  end if;
  return new;
end;
$$;

create or replace function public.notify_on_kudo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_title text;
  v_enabled boolean := true;
begin
  select user_id, title into v_owner, v_title from public.activities where id = new.activity_id;
  if v_owner is not null and v_owner <> new.user_id then
    select coalesce(notify_kudos, true) into v_enabled
    from public.user_settings where user_id = v_owner;
    if coalesce(v_enabled, true) then
      insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
      values (v_owner, new.user_id, 'kudo', new.activity_id, 'gave kudos to "' || v_title || '"');
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_title text;
  v_enabled boolean := true;
begin
  select user_id, title into v_owner, v_title from public.activities where id = new.activity_id;
  if v_owner is not null and v_owner <> new.user_id then
    select coalesce(notify_comments, true) into v_enabled
    from public.user_settings where user_id = v_owner;
    if coalesce(v_enabled, true) then
      insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
      values (v_owner, new.user_id, 'comment', new.activity_id, 'commented on "' || v_title || '"');
    end if;
  end if;
  return new;
end;
$$;

-- 9. Update existing policies for Profiles, Activities, Follows, Challenges
drop policy if exists "Profiles are viewable by authenticated users when public or followed" on public.profiles;
create policy "Profiles are viewable when active, unblocked, and public or followed"
  on public.profiles for select
  using (
    auth.uid() = id
    or (
      is_deactivated = false
      and not public.is_blocked_between(auth.uid(), id)
      and (
        is_private = false
        or exists (
          select 1 from public.follows f
          where f.follower_id = auth.uid() and f.following_id = profiles.id
        )
      )
    )
  );

drop policy if exists "Activities are viewable based on visibility and follow status" on public.activities;
create policy "Activities are viewable based on visibility, hidden state, and blocks"
  on public.activities for select
  using (
    (auth.uid() = user_id or is_hidden = false)
    and public.can_view_activity(user_id, visibility)
  );

drop policy if exists "Users can follow other athletes as themselves" on public.follows;
create policy "Users can follow active public unblocked athletes directly"
  on public.follows for insert
  with check (
    auth.uid() = follower_id
    and follower_id <> following_id
    and not public.is_blocked_between(auth.uid(), following_id)
    and exists (
      select 1 from public.profiles pr
      where pr.id = following_id
        and pr.is_private = false
        and pr.is_deactivated = false
    )
  );

drop policy if exists "Authenticated users can create challenges" on public.challenges;
create policy "Authenticated users can create challenges"
  on public.challenges for insert
  with check (auth.uid() is not null and (creator_id is null or creator_id = auth.uid()));

-- 10. Enable RLS & policies on all new tables
alter table public.routes enable row level security;
alter table public.saved_routes enable row level security;
alter table public.saved_activities enable row level security;
alter table public.route_reports enable row level security;
alter table public.follow_requests enable row level security;
alter table public.blocked_users enable row level security;
alter table public.user_reports enable row level security;
alter table public.user_settings enable row level security;

-- ROUTES policies
drop policy if exists "Public routes are readable unless blocked" on public.routes;
create policy "Public routes are readable unless blocked"
  on public.routes for select
  using (
    (is_public = true or creator_id = auth.uid())
    and (creator_id is null or not public.is_blocked_between(auth.uid(), creator_id))
  );

drop policy if exists "Users can create their own routes" on public.routes;
create policy "Users can create their own routes"
  on public.routes for insert
  with check (auth.uid() = creator_id);

drop policy if exists "Users can update their own routes" on public.routes;
create policy "Users can update their own routes"
  on public.routes for update
  using (auth.uid() = creator_id)
  with check (auth.uid() = creator_id);

drop policy if exists "Users can delete their own routes" on public.routes;
create policy "Users can delete their own routes"
  on public.routes for delete
  using (auth.uid() = creator_id);

-- SAVED ROUTES policies
drop policy if exists "Users manage their own saved routes" on public.saved_routes;
create policy "Users manage their own saved routes"
  on public.saved_routes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- SAVED ACTIVITIES policies
drop policy if exists "Users manage their own saved activities" on public.saved_activities;
create policy "Users manage their own saved activities"
  on public.saved_activities for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ROUTE REPORTS policies
drop policy if exists "Users can read their own route reports" on public.route_reports;
create policy "Users can read their own route reports"
  on public.route_reports for select
  using (auth.uid() = reporter_id);

drop policy if exists "Authenticated users can submit route reports" on public.route_reports;
create policy "Authenticated users can submit route reports"
  on public.route_reports for insert
  with check (auth.uid() = reporter_id);

-- FOLLOW REQUESTS policies
drop policy if exists "Users view incoming or outgoing follow requests" on public.follow_requests;
create policy "Users view incoming or outgoing follow requests"
  on public.follow_requests for select
  using (auth.uid() = requester_id or auth.uid() = target_id);

drop policy if exists "Users can send follow requests" on public.follow_requests;
create policy "Users can send follow requests"
  on public.follow_requests for insert
  with check (
    auth.uid() = requester_id
    and requester_id <> target_id
    and not public.is_blocked_between(auth.uid(), target_id)
  );

drop policy if exists "Targets can update and requesters can cancel follow requests" on public.follow_requests;
create policy "Targets can update follow requests"
  on public.follow_requests for update
  using (auth.uid() = target_id)
  with check (auth.uid() = target_id);

drop policy if exists "Requesters or targets can delete follow requests" on public.follow_requests;
create policy "Requesters or targets can delete follow requests"
  on public.follow_requests for delete
  using (auth.uid() = requester_id or auth.uid() = target_id);

-- BLOCKED USERS policies
drop policy if exists "Users manage their own block list" on public.blocked_users;
create policy "Users manage their own block list"
  on public.blocked_users for all
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id and blocker_id <> blocked_id);

-- USER REPORTS policies
drop policy if exists "Users can view their own submitted reports" on public.user_reports;
create policy "Users can view their own submitted reports"
  on public.user_reports for select
  using (auth.uid() = reporter_id);

drop policy if exists "Users can submit reports" on public.user_reports;
create policy "Users can submit reports"
  on public.user_reports for insert
  with check (auth.uid() = reporter_id and reporter_id <> reported_user_id);

-- USER SETTINGS policies
drop policy if exists "Users manage their own settings" on public.user_settings;
create policy "Users manage their own settings"
  on public.user_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 11. Explicit GRANTs for authenticated & anon roles
grant select, insert, update, delete on public.routes to authenticated;
grant select on public.routes to anon;
grant select, insert, delete on public.saved_routes to authenticated;
grant select, insert, delete on public.saved_activities to authenticated;
grant select, insert on public.route_reports to authenticated;
grant select, insert, update, delete on public.follow_requests to authenticated;
grant select, insert, delete on public.blocked_users to authenticated;
grant select, insert on public.user_reports to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;
grant insert on public.challenges to authenticated;

grant execute on function public.is_blocked_between(uuid, uuid) to anon, authenticated;
grant execute on function public.get_profile_preview(uuid) to authenticated;
grant execute on function public.find_nearby_routes(double precision, double precision, double precision, text, integer) to authenticated, anon;
grant execute on function public.send_follow_or_request(uuid) to authenticated;
grant execute on function public.respond_to_follow_request(uuid, text) to authenticated;
grant execute on function public.remove_follower(uuid) to authenticated;
grant execute on function public.reactivate_my_account() to authenticated;

-- 12. Add new tables to Supabase Realtime publication
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'follow_requests'
  ) then
    alter publication supabase_realtime add table public.follow_requests;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'routes'
  ) then
    alter publication supabase_realtime add table public.routes;
  end if;
end $$;
