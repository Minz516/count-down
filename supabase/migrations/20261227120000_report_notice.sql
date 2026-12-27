-- Tell the owner of the project that somebody has sent a report.
--
-- Needs 20261227100000_block_users.sql. Adds one column and two functions for the scheduled function
-- supabase/functions/report-notice, and lets report_group() keep a little more.
--
-- To deal with a report, in the SQL editor of Supabase:
--   select * from public.content_reports where handled_at is null order by created_at;
--   update public.content_reports set handled_at = now() where id = '...';
-- It is deleted 180 days after that, as the privacy page promises.
--
-- Careful before closing an account: author_id says who added an event, not who wrote its words, because
-- every member may change them. And an avatar_url can be any address: only open those of this project.

alter table public.content_reports add column if not exists notified_at timestamptz;

-- The reports nobody was told about yet. Deletes the old ones first, because this is what runs often.
create or replace function public.reports_to_announce()
returns setof uuid
language sql
security definer
set search_path = public
as $$
  delete from public.content_reports where handled_at < now() - interval '180 days';
  select id from public.content_reports
  where notified_at is null and handled_at is null
  order by created_at, id;
$$;

-- Called after the email went out, so a failed email is tried again an hour later.
create or replace function public.mark_reports_announced(p_ids uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  update public.content_reports set notified_at = now() where id = any (p_ids);
$$;

revoke all on function public.reports_to_announce() from public, anon, authenticated;
revoke all on function public.mark_reports_announced(uuid[]) from public, anon, authenticated;
grant execute on function public.reports_to_announce() to service_role;
grant execute on function public.mark_reports_announced(uuid[]) to service_role;

-- As in 20261227000000_leave_groups_and_delete_account.sql, plus the names and pictures of the
-- members and the author of each event.
create or replace function public.report_group(p_group_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := btrim(p_reason);
begin
  if not public.is_group_member(p_group_id) then
    raise exception 'Not a member of this group';
  end if;
  if v_reason is null or char_length(v_reason) not between 1 and 1000 then
    raise exception 'Invalid input: reason';
  end if;
  if (
    select count(*) from public.content_reports
    where reporter_id = auth.uid() and created_at > now() - interval '1 day'
  ) >= 10 then
    raise exception 'Too many reports';
  end if;

  insert into public.content_reports (reporter_id, group_id, reason, content)
  select auth.uid(), g.id, v_reason, jsonb_build_object(
    'group', g.name,
    'members', (select jsonb_agg(user_id) from public.group_members where group_id = g.id),
    'people', (
      select jsonb_agg(
        -- Cut, because the table profiles has no limit for either.
        jsonb_build_object(
          'user_id', m.user_id, 'username', left(p.username, 100), 'avatar_url', left(p.avatar_url, 500)
        )
        order by m.joined_at, m.user_id
      )
      from public.group_members m left join public.profiles p on p.id = m.user_id
      where m.group_id = g.id
    ),
    'events', (
      select jsonb_agg(jsonb_build_object(
        'id', id, 'user_id', user_id, 'author_id', author_id, 'name', name, 'description', description
      ))
      from public.events where group_id = g.id
    )
  )
  from public.groups g where g.id = p_group_id;
end;
$$;

-- To undo:
--   delete the schedule and the function report-notice, then
--   drop function public.reports_to_announce(), public.mark_reports_announced(uuid[]);
--   alter table public.content_reports drop column notified_at;
--   and run "create or replace function public.report_group" from
--   20261227000000_leave_groups_and_delete_account.sql.
