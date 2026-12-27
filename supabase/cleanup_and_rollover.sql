-- Run once in the Supabase SQL editor, after enabling the pg_cron extension
-- (Database > Extensions). Schedules a daily job that must run server-side,
-- not client-side, since it has to happen even when no one has the app open.

create extension if not exists pg_cron;

create or replace function public.cleanup_and_roll_events()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 1. Hard-delete non-recurring events 24h past their deadline. Irreversible.
  delete from public.events
  where is_recurring = false
    and deadline < now() - interval '1 day';

  -- 2. Roll recurring events forward. Adding whole weeks always preserves the
  --    original weekday, so this stays in sync with recurrence_day_of_week
  --    without needing to inspect it. The multiplier is looped in a single
  --    expression (not a fixed +7 days) so an event that's been overdue for
  --    several weeks - e.g. the user was away - still lands on the correct
  --    future occurrence instead of one that's still in the past.
  update public.events
  set deadline = deadline
    + (ceil(extract(epoch from (now() - deadline)) / (7 * 86400))::int * interval '7 days')
  where is_recurring = true
    and deadline < now();

  -- 3. Hard-delete notifications 24h after they were marked read - read_at, not created_at, is the clock: an unread
  --    notification is kept indefinitely regardless of age.
  delete from public.notifications
  where read_at is not null
    and read_at < now() - interval '1 day';
end;
$$;

-- Supabase lets everybody call a new function. This one is only for the daily job.
revoke all on function public.cleanup_and_roll_events() from public, anon, authenticated;
grant execute on function public.cleanup_and_roll_events() to service_role;

-- Scheduling lives in one place, not split across pg_cron and an Edge Function:
-- the `daily-digest` Edge
-- Function (supabase/functions/daily-digest/) calls this same function via
-- `.rpc("cleanup_and_roll_events")` before sending Discord digests, since the
-- digest send needs outbound HTTP that plain pg_cron/pg_net can't do as simply.
-- Schedule *that* function's cron trigger instead (Supabase Dashboard -> Edge
-- Functions -> your function -> Cron), not a `cron.schedule(...)` call here.
--
-- If `countdown-cleanup-and-rollover` was already scheduled from an earlier
-- version of this file, unschedule it to avoid double-processing:
--   select cron.unschedule('countdown-cleanup-and-rollover');
