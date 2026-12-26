-- Sign in with a username without telling anybody which email belongs to it.
--
-- Until now the browser asked get_email_for_username() for the email first, so everyone who knew a
-- username could read its email without signing in. The username-sign-in Edge Function takes over:
-- it looks the email up with the service role, checks the password, and answers with a session or
-- with nothing.
--
-- Order: 1. run this file, 2. deploy the username-sign-in function, 3. deploy the site,
-- 4. run 20261226110000_drop_email_lookup.sql.

create table if not exists public.username_sign_in_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists username_sign_in_attempts_username_attempted_at_idx
  on public.username_sign_in_attempts (username, attempted_at);

-- No policies: only the function below reads or writes this table.
alter table public.username_sign_in_attempts enable row level security;
revoke all on public.username_sign_in_attempts from public, anon, authenticated;

-- Supabase Auth limits password attempts by network address, and every username sign-in reaches it
-- from the address of the Edge Function. So the attempts are counted here, for each username.
create or replace function public.email_for_username_sign_in(p_username text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  -- Two attempts at the same moment must not both see the last free place.
  perform pg_advisory_xact_lock(hashtext('username_sign_in:' || p_username));

  if (
    select count(*) from public.username_sign_in_attempts
    where username = p_username and attempted_at > now() - interval '10 minutes'
  ) >= 10 then
    raise exception 'Too many sign-in attempts';
  end if;

  -- Counted for names that do not exist too, so the limit does not show which ones do.
  insert into public.username_sign_in_attempts (username) values (p_username);
  delete from public.username_sign_in_attempts
  where username = p_username and attempted_at <= now() - interval '10 minutes';

  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username = p_username;

  return v_email;
end;
$$;

-- Supabase grants new functions to anon and authenticated by default.
revoke all on function public.email_for_username_sign_in(text) from public, anon, authenticated;
grant execute on function public.email_for_username_sign_in(text) to service_role;
