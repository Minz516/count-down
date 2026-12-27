-- Say why a username is refused at sign-up.
--
-- handle_new_user() refuses a listed word and a name that somebody has, but that happens while the
-- account is being written, and Supabase Auth then answers only with an error 500. This check runs
-- before the account is written, where Supabase Auth passes the reason on. The trigger stays, for two
-- people who choose the same name in the same moment.
--
-- It only works after it is switched on: Dashboard > Authentication > Hooks > Before User Created,
-- with this function. Switch it off there before removing the function, or nobody can sign up.
--
-- security definer, because Supabase Auth can read neither the profiles nor the list of words.
create or replace function public.check_new_username(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- Accounts of Google, GitHub and Discord bring no "username": handle_new_user() makes one for them.
  v_username text := event -> 'user' -> 'user_metadata' ->> 'username';
  v_reason text;
begin
  -- The app and the web site look for these sentences and show their own in their place.
  if public.has_blocked_term(v_username) then
    v_reason := 'Content not allowed';
  elsif exists (select 1 from public.profiles where username = v_username) then
    v_reason := 'Username already taken';
  else
    return '{}';
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 400, 'message', v_reason));
end;
$$;

revoke all on function public.check_new_username(jsonb) from public, anon, authenticated;
grant execute on function public.check_new_username(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
