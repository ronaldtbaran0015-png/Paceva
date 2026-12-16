-- =============================================================================
-- PULSERA Database Migration 004: Explicit Schema, Table & Function Grants
-- =============================================================================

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
grant execute on function public.join_challenge_and_sync(uuid) to authenticated;
