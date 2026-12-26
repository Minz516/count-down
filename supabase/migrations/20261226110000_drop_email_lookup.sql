-- Last step of 20261226100000_username_sign_in.sql. Run it only when the site that signs in through
-- the username-sign-in function is live: older versions still call this function.
drop function if exists public.get_email_for_username(text);
