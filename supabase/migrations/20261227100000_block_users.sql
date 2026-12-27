-- Block a person: what they add to a shared group is hidden from the one who blocked them.
--
-- Needs 20261227000000_leave_groups_and_delete_account.sql. Adds one table, one column and five
-- functions, and three more policies on events; the existing ones stay as they are. It also takes
-- away the right to change columns of events that neither the web site nor the app changes. The web
-- site keeps working without any change, and running this twice does no harm.
--
-- The rules:
--   - Only somebody in a shared group can be blocked. The block stays when they leave the group.
--   - The blocked person is not told and sees everything as before.
--   - Events are hidden by who MADE them. user_id cannot tell: it moves to the manager when the
--     person leaves the group.
--   - Who made an event does not prove who wrote its words: every member may change them.

-- ---- Who made an event ----

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'events' and column_name = 'author_id'
  ) then
    alter table public.events add column author_id uuid references auth.users (id) on delete set null;
    -- Only here, not on a second run: an empty author then means that the account was deleted.
    update public.events set author_id = user_id;
  end if;
end;
$$;

-- Deleting an account looks for the events of its author.
create index if not exists events_author_id_idx on public.events (author_id);

-- Whatever the app or a stranger sends as the author, or as the time of adding, is ignored.
create or replace function public.keep_event_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := new.user_id;
    if auth.uid() is not null then
      -- The limit of events per minute counts by it.
      new.created_at := now();
    end if;
  elsif new.group_id is distinct from old.group_id and auth.uid() is not null then
    -- Whoever puts an event in front of other people answers for it. Otherwise a blocked person could
    -- bring in the event of somebody else.
    new.author_id := auth.uid();
  elsif new.author_id is distinct from old.author_id then
    -- The foreign key empties it when the account is deleted. Nobody else may.
    if new.author_id is not null or exists (select 1 from auth.users where id = old.author_id) then
      new.author_id := old.author_id;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.keep_event_author() from public, anon, authenticated;

drop trigger if exists keep_event_author on public.events;
create trigger keep_event_author
before insert or update on public.events
for each row execute function public.keep_event_author();

-- Until now a member could change every column, so also hand an event to somebody outside the group,
-- who then saw it, could not block the sender and ran into the limit of events per minute.
revoke update on public.events from public, anon, authenticated;
grant update (name, description, deadline, is_recurring, recurrence_day_of_week, group_id)
  on public.events to authenticated;

-- ---- Blocks ----

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists user_blocks_blocked_id_idx on public.user_blocks (blocked_id);

-- Written by the functions below only. Reading one's own rows is what the policies on events need.
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from public, anon, authenticated;
grant select on public.user_blocks to authenticated;

drop policy if exists "Users can view their own blocks" on public.user_blocks;
create policy "Users can view their own blocks" on public.user_blocks
  for select to authenticated using (blocker_id = auth.uid());

create or replace function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot block yourself';
  end if;
  if not exists (
    select 1 from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  ) then
    raise exception 'Not a member of this group';
  end if;

  insert into public.user_blocks (blocker_id, blocked_id) values (auth.uid(), p_user_id)
  on conflict do nothing;

  -- They carry the name of an event that is hidden from now on.
  delete from public.notifications n using public.events e
  where n.event_id = e.id and n.user_id = auth.uid()
    and e.group_id is not null and e.author_id = p_user_id;
end;
$$;

create or replace function public.unblock_user(p_user_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.user_blocks where blocker_id = auth.uid() and blocked_id = p_user_id;
$$;

-- A function, because the profile of somebody without a shared group cannot be read directly.
create or replace function public.list_blocked_users()
returns table (user_id uuid, username text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.blocked_id, p.username, b.created_at
  from public.user_blocks b
  left join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc, b.blocked_id;
$$;

revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
revoke all on function public.list_blocked_users() from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.list_blocked_users() to authenticated;

-- ---- Notifications ----

-- Who gets a notification about an event. For the scheduled job (supabase/functions/daily-digest),
-- which reads past every policy and so has to be told.
create or replace function public.notification_recipients(p_event_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select e.user_id from public.events e where e.id = p_event_id and e.group_id is null
  union all
  select m.user_id
  from public.events e
  join public.group_members m on m.group_id = e.group_id
  where e.id = p_event_id and not exists (
    select 1 from public.user_blocks b where b.blocker_id = m.user_id and b.blocked_id = e.author_id
  );
$$;

revoke all on function public.notification_recipients(uuid) from public, anon, authenticated;
grant execute on function public.notification_recipients(uuid) to service_role;

-- ---- Events ----

-- A restrictive policy is added to the others with "and", so the existing ones stay as they are.
-- It covers changing and deleting too: a statement that reads no column skips the rule for reading.
-- Personal events are not concerned. The list of blocked people is read once per statement.
-- The condition has to be the same in all three.
drop policy if exists "Group events of blocked people are hidden" on public.events;
create policy "Group events of blocked people are hidden" on public.events
  as restrictive for select to authenticated using (
    group_id is null or author_id is null
    or author_id not in (select blocked_id from public.user_blocks where blocker_id = (select auth.uid()))
  );

drop policy if exists "Group events of blocked people cannot be changed" on public.events;
create policy "Group events of blocked people cannot be changed" on public.events
  as restrictive for update to authenticated using (
    group_id is null or author_id is null
    or author_id not in (select blocked_id from public.user_blocks where blocker_id = (select auth.uid()))
  );

drop policy if exists "Group events of blocked people cannot be deleted" on public.events;
create policy "Group events of blocked people cannot be deleted" on public.events
  as restrictive for delete to authenticated using (
    group_id is null or author_id is null
    or author_id not in (select blocked_id from public.user_blocks where blocker_id = (select auth.uid()))
  );

-- To undo:
--   drop policy "Group events of blocked people are hidden" on public.events;
--   drop policy "Group events of blocked people cannot be changed" on public.events;
--   drop policy "Group events of blocked people cannot be deleted" on public.events;
--   put back the version of daily-digest that does not call notification_recipients(), then
--   drop function public.notification_recipients(uuid), public.block_user(uuid), public.unblock_user(uuid),
--     public.list_blocked_users();
--   drop table public.user_blocks;
--   drop trigger keep_event_author on public.events;
--   drop function public.keep_event_author();
--   alter table public.events drop column author_id;
--   grant update on public.events to anon, authenticated;
