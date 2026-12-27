-- Refuse listed words where other people read them: names of groups, events of groups, usernames.
--
-- Adds one table, three functions and three triggers, and replaces handle_new_user(). With an empty
-- list nothing is refused, so this can run before the list is filled.
--
-- The list itself is NOT in this repository, which is public. It is loaded by hand, for example
--   insert into public.blocked_terms (term) values ('...') on conflict do nothing;
--
-- The rules:
--   - Whole words and phrases are compared, with their Vietnamese marks: without the marks, ordinary
--     words would be refused.
--   - Personal events are not checked, because nobody else sees them.
--   - Only a text that is new or was changed is checked, so older content can still be moved, handed
--     over and deleted.

-- Small letters, one space between words, no digits or punctuation. Characters that nobody sees go
-- first, then nfkc turns letters that are only drawn differently (full-width, bold) into plain ones.
-- Letters of other alphabets that look alike still pass, as does "r a d i s h": those are for reports.
create or replace function public.plain_words(p_text text)
returns text
language sql
immutable
set search_path = public
as $$
  select btrim(regexp_replace(
    lower(normalize(
      regexp_replace(
        coalesce(p_text, ''),
        U&'[\00AD\034F\061C\115F\1160\17B4\17B5\180B-\180F\200B-\200F\202A-\202E\2060-\206F\3164\FE00-\FE0F\FEFF\FFA0\+0E0000-\+0E0FFF]',
        '', 'g'
      ),
      nfkc
    )),
    U&'[[:space:][:punct:][:digit:]\00A0\00B7\2010-\2027\2030-\205E\3000-\3002]+', ' ', 'g'
  ));
$$;

create table if not exists public.blocked_terms (
  term text primary key check (term <> '' and term = public.plain_words(term))
);

-- No policy at all: only the owner of the project reads or changes the list.
alter table public.blocked_terms enable row level security;
revoke all on public.blocked_terms from public, anon, authenticated;

create or replace function public.has_blocked_term(p_text text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocked_terms
    -- In a query of its own, so that a long text is prepared once and not again for each word.
    where position(' ' || term || ' ' in (select ' ' || public.plain_words(p_text) || ' ')) > 0
  );
$$;

-- The app and the web site look for this sentence and show their own in its place.
create or replace function public.refuse_blocked_terms()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}' end;
  v_new jsonb := to_jsonb(new);
  v_field text;
begin
  if tg_table_name = 'events' and v_new ->> 'group_id' is null then
    return new;
  end if;
  foreach v_field in array tg_argv loop
    if (
      v_new ->> v_field is distinct from v_old ->> v_field
      -- Moved into a group: others see it for the first time.
      or (tg_table_name = 'events' and v_new ->> 'group_id' is distinct from v_old ->> 'group_id')
    ) and public.has_blocked_term(v_new ->> v_field) then
      raise exception 'Content not allowed';
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.plain_words(text) from public, anon, authenticated;
revoke all on function public.has_blocked_term(text) from public, anon, authenticated;
revoke all on function public.refuse_blocked_terms() from public, anon, authenticated;

drop trigger if exists refuse_blocked_terms on public.groups;
create trigger refuse_blocked_terms
before insert or update on public.groups
for each row execute function public.refuse_blocked_terms('name');

drop trigger if exists refuse_blocked_terms on public.events;
create trigger refuse_blocked_terms
before insert or update on public.events
for each row execute function public.refuse_blocked_terms('name', 'description');

drop trigger if exists refuse_blocked_terms on public.profiles;
create trigger refuse_blocked_terms
before insert or update on public.profiles
for each row execute function public.refuse_blocked_terms('username');

-- As in supabase/schema.sql, with one more step for the names that are made from an email or from the
-- account of another company.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_base text;
  v_suffix int := 0;
begin
  v_username := new.raw_user_meta_data ->> 'username';

  if v_username is not null then
    -- A real, user-chosen username - a collision here is a genuine conflict, not
    -- something to paper over.
    begin
      insert into public.profiles (id, username) values (new.id, v_username);
    exception when unique_violation then
      raise exception 'Username already taken';
    end;
    return new;
  end if;

  -- OAuth path: sanitize *each* candidate before coalescing (not after) - split_part()/->>
  -- can return '' rather than null, which coalesce() would not skip, silently
  -- short-circuiting the fallback chain to an empty string.
  v_base := coalesce(
    nullif(regexp_replace(lower(split_part(new.email, '@', 1)), '[^a-z0-9_]', '', 'g'), ''),
    nullif(regexp_replace(lower(new.raw_user_meta_data ->> 'user_name'), '[^a-z0-9_]', '', 'g'), ''),
    nullif(regexp_replace(lower(new.raw_user_meta_data ->> 'preferred_username'), '[^a-z0-9_]', '', 'g'), ''),
    nullif(regexp_replace(lower(new.raw_user_meta_data ->> 'name'), '[^a-z0-9_]', '', 'g'), ''),
    'user'
  );

  -- Nobody chose this name, so it must not stop them from signing in.
  if public.has_blocked_term(v_base) then
    v_base := 'user';
  end if;

  v_username := v_base;
  loop
    begin
      insert into public.profiles (id, username) values (new.id, v_username);
      exit;
    exception when unique_violation then
      -- Auto-generated collision is expected/harmless - retry with a numeric suffix,
      -- same loop-and-retry shape as create_group()'s invite_code collision handling.
      v_suffix := v_suffix + 1;
      if v_suffix > 1000 then
        raise exception 'Could not generate a unique username';
      end if;
      v_username := v_base || v_suffix::text;
    end;
  end loop;

  return new;
end;
$$;

-- To undo:
--   drop trigger refuse_blocked_terms on public.groups;
--   drop trigger refuse_blocked_terms on public.events;
--   drop trigger refuse_blocked_terms on public.profiles;
--   run "create or replace function public.handle_new_user()" from supabase/schema.sql,
--   drop function public.refuse_blocked_terms(), public.has_blocked_term(text);
--   drop table public.blocked_terms;
--   drop function public.plain_words(text);
