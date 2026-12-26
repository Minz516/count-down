-- Leave a group, remove a member, report what is in a group, and delete one's own account.
--
-- Adds functions and one table, and replaces two policies on events. Nothing that exists is
-- changed or deleted by running this, and the web site keeps working without any change.
--
-- The rules:
--   - What a person added to a group stays in the group. It is handed to the manager of the group.
--   - When the manager leaves, the member who joined first becomes the manager.
--   - When the last member leaves, the group is deleted.
--   - When a member is removed, the invite code changes, so the old code does not let them back in.

-- ---- Leaving ----

-- Takes one person out of one group. Internal: the functions below decide who may call it.
create or replace function public.take_out_of_group(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_manager uuid;
begin
  -- Two members who leave at the same moment wait for each other here.
  select created_by into v_manager from public.groups where id = p_group_id for update;
  if not found then
    return;
  end if;

  if v_manager is null or v_manager = p_user_id then
    select user_id into v_manager from public.group_members
    where group_id = p_group_id and user_id <> p_user_id
    order by joined_at, user_id
    limit 1;

    if v_manager is null then
      delete from public.groups where id = p_group_id;
      return;
    end if;
    update public.groups set created_by = v_manager where id = p_group_id;
  end if;

  -- Private to the person, so it does not stay behind.
  delete from public.todos t using public.events e
  where t.event_id = e.id and e.group_id = p_group_id and t.user_id = p_user_id;
  delete from public.notifications n using public.events e
  where n.event_id = e.id and e.group_id = p_group_id and n.user_id = p_user_id;

  -- external_id is unique for each person, so it cannot move along.
  update public.events set user_id = v_manager, external_id = null
  where group_id = p_group_id and user_id = p_user_id;

  delete from public.group_members where group_id = p_group_id and user_id = p_user_id;
end;
$$;

revoke all on function public.take_out_of_group(uuid, uuid) from public, anon, authenticated;

create or replace function public.leave_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_group_member(p_group_id) then
    raise exception 'Not a member of this group';
  end if;
  perform public.take_out_of_group(p_group_id, auth.uid());
end;
$$;

-- Returns the new invite code.
create or replace function public.remove_group_member(p_group_id uuid, p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if not exists (
    select 1 from public.groups where id = p_group_id and created_by = auth.uid()
  ) then
    raise exception 'Only the group creator can remove a member';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Use leave_group to leave a group';
  end if;
  if not exists (
    select 1 from public.group_members where group_id = p_group_id and user_id = p_user_id
  ) then
    raise exception 'Not a member of this group';
  end if;

  perform public.take_out_of_group(p_group_id, p_user_id);

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      update public.groups set invite_code = v_code where id = p_group_id;
      return v_code;
    exception when unique_violation then
      -- Taken by another group: try the next one.
    end;
  end loop;
end;
$$;

-- ---- Account ----

-- Deletes the account of the caller. The picture in Storage is removed by the app before this call,
-- because Supabase does not allow deleting files with SQL. Everything else goes with the row in
-- auth.users: profile, personal events, checklists, settings, notifications and MCP tokens.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group uuid;
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  -- Always in the same order, so two accounts deleted together cannot block each other.
  for v_group in select group_id from public.group_members where user_id = v_user order by group_id loop
    perform public.take_out_of_group(v_group, v_user);
  end loop;
  delete from auth.users where id = v_user;
end;
$$;

-- ---- Reports ----

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  group_id uuid references public.groups (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 1000),
  -- The content as it was, because the group can change or delete it afterwards.
  content jsonb not null,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);

create index if not exists content_reports_reporter_id_created_at_idx
  on public.content_reports (reporter_id, created_at);

-- No policy at all: only the owner of the project reads reports, in the Supabase dashboard.
alter table public.content_reports enable row level security;
revoke all on public.content_reports from public, anon, authenticated;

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
    'events', (
      select jsonb_agg(jsonb_build_object('id', id, 'user_id', user_id, 'name', name, 'description', description))
      from public.events where group_id = g.id
    )
  )
  from public.groups g where g.id = p_group_id;
end;
$$;

revoke all on function public.leave_group(uuid) from public, anon;
revoke all on function public.remove_group_member(uuid, uuid) from public, anon;
revoke all on function public.delete_account() from public, anon;
revoke all on function public.report_group(uuid, text) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
grant execute on function public.delete_account() to authenticated;
grant execute on function public.report_group(uuid, text) to authenticated;

-- ---- Events of a group belong to its members ----

-- Until now nobody could leave a group, so these two only looked at the person. Someone who was
-- removed still knows the id of the group and could have added events to it.
drop policy "Users can insert their own events" on public.events;
create policy "Users can insert their own events" on public.events
  for insert with check (
    auth.uid() = user_id and (group_id is null or public.is_group_member(group_id))
  );

drop policy "Users can update their own or group events" on public.events;
create policy "Users can update their own or group events" on public.events
  for update using (user_id = auth.uid() or public.is_group_member(group_id))
  with check (
    (group_id is null and user_id = auth.uid()) or public.is_group_member(group_id)
  );

-- To undo:
--   drop function public.report_group(uuid, text), public.delete_account(),
--     public.remove_group_member(uuid, uuid), public.leave_group(uuid), public.take_out_of_group(uuid, uuid);
--   drop table public.content_reports;
--   and run the two "create policy" statements for events in supabase/schema.sql as they were before.
