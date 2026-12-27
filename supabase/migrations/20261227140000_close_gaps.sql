-- Close four gaps: who may start the clean-up, where a digest may go, what a profile may hold, and the
-- rights on the tokens. Needs supabase/cleanup_and_rollover.sql and the migrations before this one.

-- 1. The clean-up deletes old events of everybody. Only the daily-digest function starts it.
revoke all on function public.cleanup_and_roll_events() from public, anon, authenticated;
grant execute on function public.cleanup_and_roll_events() to service_role;

-- 2. The server posts to these addresses every day, and the check of the site can be passed by. The same
-- rule is in supabase/functions/daily-digest/message.ts.
alter table public.user_settings
  drop constraint if exists user_settings_webhook_is_discord,
  add constraint user_settings_webhook_is_discord
    check (discord_webhook_url ~ '^https://(discord|discordapp)\.com/api/webhooks/');
alter table public.group_settings
  drop constraint if exists group_settings_webhook_is_discord,
  add constraint group_settings_webhook_is_discord
    check (discord_webhook_url ~ '^https://(discord|discordapp)\.com/api/webhooks/');

-- 3. A profile is shown to the members of the groups. A picture at any other address would tell its owner
-- who looks at it and when. The host is checked by the app and the site, which know the project.
alter table public.profiles
  drop constraint if exists profiles_username_length,
  add constraint profiles_username_length check (char_length(username) between 1 and 50),
  drop constraint if exists profiles_avatar_url,
  add constraint profiles_avatar_url check (
    char_length(avatar_url) <= 500
    and avatar_url ~ ('^https?://[^/?#@]+/storage/v1/object/public/avatars/' || id || '/')
  );

-- As in 20261227110000_word_filter.sql, but a name that is made from an email is cut to fit.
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
  -- An email can have 64 characters before the "@". Room stays for the number below.
  v_base := left(v_base, 40);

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

-- 4. The rights of 20261002000000_group_with_members_rpc.sql and 20261006000000_mcp_tokens.sql once more.
-- A database that is restored into a new project gets the default rights of Supabase, which are wider.
-- The policies kept the rows closed all the time.
revoke all on public.api_tokens, public.api_token_usage from public, anon, authenticated;
grant select (id, user_id, name, token_prefix, created_at, last_used_at, expires_at, revoked_at)
  on public.api_tokens to authenticated;
revoke all on function public.api_token_user(text) from public, anon, authenticated;
revoke all on function public.create_api_token(text, timestamptz) from public, anon;
revoke all on function public.revoke_api_token(uuid) from public, anon;
revoke all on function public.get_group_with_members(uuid) from public, anon;
revoke all on function public.list_groups_with_members(int) from public, anon;
