-- Language of the Discord digest, for each user and each group. Rows that exist keep Vietnamese, the
-- only language the digest had until now. Run this before deploying the site or the daily-digest
-- function that use the column.
alter table public.user_settings
  add column if not exists digest_language text not null default 'vi'
  constraint user_settings_digest_language_check check (digest_language in ('en', 'vi'));

alter table public.group_settings
  add column if not exists digest_language text not null default 'vi'
  constraint group_settings_digest_language_check check (digest_language in ('en', 'vi'));
