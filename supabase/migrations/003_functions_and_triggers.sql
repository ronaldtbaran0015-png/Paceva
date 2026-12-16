-- =============================================================================
-- PULSERA Database Migration 003: Server-Side Triggers & Verified RPCs
-- =============================================================================

-- 1. Automatic updated_at timestamp
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_comments_updated_at on public.comments;
create trigger trg_comments_updated_at
  before update on public.comments
  for each row execute function public.handle_updated_at();

-- 2. Recompute verified challenge progress for a given user & challenge
create or replace function public.recompute_user_challenge_progress(p_user_id uuid, p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_challenge public.challenges%rowtype;
  v_progress double precision := 0;
  v_prev_completed timestamptz;
begin
  select * into v_challenge from public.challenges where id = p_challenge_id;
  if not found then
    return;
  end if;

  select completed_at into v_prev_completed
  from public.challenge_participants
  where challenge_id = p_challenge_id and user_id = p_user_id;

  if not found then
    return;
  end if;

  select
    case
      when v_challenge.challenge_type = 'distance' then coalesce(sum(a.distance_meters), 0)
      when v_challenge.challenge_type = 'duration' then coalesce(sum(a.moving_time_seconds), 0)
      when v_challenge.challenge_type = 'activities' then count(*)::double precision
      else 0
    end
  into v_progress
  from public.activities a
  where a.user_id = p_user_id
    and a.start_time >= v_challenge.start_date
    and a.start_time <= v_challenge.end_date
    and (v_challenge.activity_type = 'all' or a.activity_type = v_challenge.activity_type);

  update public.challenge_participants
  set
    progress = v_progress,
    completed_at = case
      when v_progress >= v_challenge.target_value and v_prev_completed is null then now()
      when v_progress < v_challenge.target_value then null
      else v_prev_completed
    end
  where challenge_id = p_challenge_id and user_id = p_user_id;

  if v_progress >= v_challenge.target_value and v_prev_completed is null then
    insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
    values (
      p_user_id,
      p_user_id,
      'challenge_completed',
      p_challenge_id,
      'Completed challenge: ' || v_challenge.title
    );
  end if;
end;
$$;

-- RPC callable by authenticated client right after joining a challenge
create or replace function public.join_challenge_and_sync(p_challenge_id uuid)
returns public.challenge_participants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.challenge_participants%rowtype;
  v_title text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select title into v_title from public.challenges where id = p_challenge_id;
  if not found then
    raise exception 'Challenge not found';
  end if;

  insert into public.challenge_participants (challenge_id, user_id, progress, completed_at)
  values (p_challenge_id, v_uid, 0, null)
  on conflict (challenge_id, user_id) do nothing;

  perform public.recompute_user_challenge_progress(v_uid, p_challenge_id);

  insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
  values (v_uid, v_uid, 'challenge_joined', p_challenge_id, 'Joined challenge: ' || v_title);

  select * into v_row
  from public.challenge_participants
  where challenge_id = p_challenge_id and user_id = v_uid;

  return v_row;
end;
$$;

-- 3. Trigger on activities to sync challenges and award achievements
create or replace function public.sync_user_progress_on_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_cp record;
  v_ach record;
  v_total_distance double precision;
  v_max_single_distance double precision;
  v_total_activities integer;
  v_total_elevation double precision;
  v_challenges_completed integer;
  v_qualifies boolean;
begin
  v_user_id := coalesce(new.user_id, old.user_id);

  -- Recompute all active/joined challenges for this user
  for v_cp in
    select challenge_id from public.challenge_participants where user_id = v_user_id
  loop
    perform public.recompute_user_challenge_progress(v_user_id, v_cp.challenge_id);
  end loop;

  -- Compute aggregate athlete stats for achievements
  select
    coalesce(sum(distance_meters), 0),
    coalesce(max(distance_meters), 0),
    count(*)::integer,
    coalesce(sum(elevation_gain), 0)
  into v_total_distance, v_max_single_distance, v_total_activities, v_total_elevation
  from public.activities
  where user_id = v_user_id;

  select count(*)::integer into v_challenges_completed
  from public.challenge_participants
  where user_id = v_user_id and completed_at is not null;

  for v_ach in select * from public.achievements loop
    v_qualifies := case v_ach.requirement_type
      when 'total_distance_meters' then v_total_distance >= v_ach.requirement_value
      when 'single_activity_meters' then v_max_single_distance >= v_ach.requirement_value
      when 'total_activities' then v_total_activities >= v_ach.requirement_value
      when 'total_elevation_meters' then v_total_elevation >= v_ach.requirement_value
      when 'challenges_completed' then v_challenges_completed >= v_ach.requirement_value
      else false
    end;

    if v_qualifies then
      insert into public.user_achievements (user_id, achievement_id)
      values (v_user_id, v_ach.id)
      on conflict (user_id, achievement_id) do nothing;

      if found then
        insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
        values (
          v_user_id,
          v_user_id,
          'achievement_earned',
          v_ach.id,
          'Unlocked achievement: ' || v_ach.title
        );
      end if;
    end if;
  end loop;

  return null;
end;
$$;

drop trigger if exists trg_activities_sync_progress on public.activities;
create trigger trg_activities_sync_progress
  after insert or update or delete on public.activities
  for each row execute function public.sync_user_progress_on_activity();

-- 4. Social Notification Triggers (Follows, Kudos, Comments)
create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
  values (new.following_id, new.follower_id, 'follow', new.id, 'started following you');
  return new;
end;
$$;

drop trigger if exists trg_follows_notify on public.follows;
create trigger trg_follows_notify
  after insert on public.follows
  for each row execute function public.notify_on_follow();

create or replace function public.notify_on_kudo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_title text;
begin
  select user_id, title into v_owner, v_title from public.activities where id = new.activity_id;
  if v_owner is not null and v_owner <> new.user_id then
    insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
    values (v_owner, new.user_id, 'kudo', new.activity_id, 'gave kudos to "' || v_title || '"');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_kudos_notify on public.kudos;
create trigger trg_kudos_notify
  after insert on public.kudos
  for each row execute function public.notify_on_kudo();

create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_title text;
begin
  select user_id, title into v_owner, v_title from public.activities where id = new.activity_id;
  if v_owner is not null and v_owner <> new.user_id then
    insert into public.notifications (recipient_id, sender_id, notification_type, reference_id, message)
    values (v_owner, new.user_id, 'comment', new.activity_id, 'commented on "' || v_title || '"');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_comments_notify on public.comments;
create trigger trg_comments_notify
  after insert on public.comments
  for each row execute function public.notify_on_comment();
