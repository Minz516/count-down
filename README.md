# Countdown

Track your deadlines with a live, real-time countdown. Personal event tracking plus
shared "Group Countdown" boards for friends/teams, with Discord digest notifications
and in-app alerts.

## Features

- Event CRUD with a live-ticking hero countdown, a unified past/today/future timeline,
  and weekly recurring events that auto-roll forward instead of disappearing
- Per-event todo checklists
- Group Countdown: shared boards joined via invite code, per-member todo checklists,
  a group member roster with avatars
- Username-based auth (sign up with a username, sign in with username or email) plus
  Google OAuth
- Profile editing with avatar upload (Supabase Storage)
- Discord webhook daily digest of the next 5 days (personal and per-group), in English or
  Vietnamese, configurable per user/group
- In-app notification bell (event passed / due today / due tomorrow)
- Rate limiting on event creation and group invite-code join attempts
- Optional Sentry error tracking (dormant until a DSN is configured)

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + TypeScript + [Tailwind CSS v4](https://tailwindcss.com)
- [Supabase](https://supabase.com) — Postgres, Auth, Storage, and a scheduled Edge Function
- [Motion](https://motion.dev) for animation, [Phosphor Icons](https://phosphoricons.com) (the ones in use are in `components/icons/`)
- No custom backend server — the frontend talks to Supabase directly via `@supabase/ssr`

## Getting started

### Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.local.example .env.local
```

Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from your Supabase
project's API settings. The app will not run without these — `proxy.ts` needs a Supabase
client to check the session on every request.

Sentry variables in `.env.local.example` are optional; the app builds and runs fine with
them unset.

### 3. Set up the database

In the Supabase SQL editor, run `supabase/schema.sql` — it creates every table (`events`,
`todos`, `user_settings`, `groups`, `group_members`, `group_settings`, `profiles`,
`notifications`), their RLS policies, the `create_group`/`join_group_by_code`/
`email_for_username_sign_in` functions, the signup trigger, and the `avatars` Storage bucket.

Then run `supabase/cleanup_and_rollover.sql`, and any files under `supabase/migrations/`
in timestamp order if they weren't already folded into `schema.sql`.

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the dev server (Turbopack) |
| `npm run build` | Production build (also runs the TypeScript check) |
| `npm run start` | Start the production server |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type-check only, faster than a full build |
| `npm run test:unit` | Backend tests, no browser or build needed |
| `npm run test:a11y` | Accessibility tests against the production build |

## Signing in with a username

`supabase/functions/username-sign-in/` checks a username and its password on the server, so that the
email behind a username never reaches the browser. Signing in with a username does not work until it
is deployed (signing in with an email or a provider does):

```bash
supabase functions deploy username-sign-in --no-verify-jwt
```

## Account emails

Confirming a new account and resetting a password both need Supabase Auth to send email. Its built-in
mail server only delivers to members of the Supabase project, so set these up in the dashboard, under
Authentication:

- **SMTP settings:** your own mail server. A Gmail account with an app password works:
  `smtp.gmail.com`, port `465`.
- **Email templates:** paste the files from `supabase/templates/`. The link in `recovery.html` opens
  `/reset-password`; Supabase's own template does not work with this site.

| Template | File | Subject |
| --- | --- | --- |
| Confirm sign up | `confirmation.html` | Xác nhận email cho Countdown \| Confirm your email for Countdown |
| Reset password | `recovery.html` | Đặt lại mật khẩu Countdown \| Reset your Countdown password |

- **Password rules:** at least 8 characters with lowercase, uppercase, digits and symbols, the same as
  `lib/passwordStrength.ts`.
- **Email OTP length:** 8. The sign-up email shows this code, and the person types it in.
  Supabase also accepts a code of the same length instead of the link that resets a password, so a short one makes
  it easier to guess the way into an account.

## Scheduled job (Discord digest + notifications)

`supabase/functions/daily-digest/` is a Supabase Edge Function that sends the daily
Discord digest (personal and group), rolls recurring events forward, cleans up expired
events, and generates in-app notifications. `message.ts` next to it holds what the digest looks
like; the "Send Test Message" buttons of the site use it too. Deploy and schedule it once, daily
(after any new file in `supabase/migrations/` has been run):

```bash
supabase functions deploy daily-digest
```

`SUPABASE_SERVICE_ROLE_KEY` is auto-injected by Supabase — nothing to configure there.
Set `DIGEST_CRON_SECRET` to a long random text and let the schedule send it as the header `x-cron-secret`;
without it the job refuses to run. Optional: `HEALTH_WEBHOOK_URL` for a Discord alert if a run fails.

## Content rules in groups

- **Blocking:** a member can block another one with `block_user`. What that person adds to a shared group is
  then hidden by the policies on `events`, and they are not told. The site has no button for it yet.
- **Listed words:** names of groups, events of groups and usernames are compared with the table
  `blocked_terms`. It starts empty, and nothing is refused until you fill it in the SQL editor. The words are
  small letters without punctuation: `insert into public.blocked_terms (term) values ('...');`
- **Usernames at sign-up:** to tell people why a name was refused, switch on Authentication > Hooks > Before User
  Created with the function `check_new_username`. Without it they only read that something went wrong.
- **Reports:** `report_group` keeps a copy of the group in `content_reports`, which only you can read. Set
  `handled_at` when you have dealt with one; it is deleted 180 days later.

`supabase/functions/report-notice/` sends you one email when there are new reports. It needs the secrets
`REPORT_NOTICE_SECRET` (a long random text), `SMTP_USER` (a Gmail address) and `SMTP_PASSWORD` (an app password of
that address), and a schedule that calls it every hour with the header `x-cron-secret`. With `HEALTH_WEBHOOK_URL`
set, it also tells you on Discord when it fails:

```bash
supabase functions deploy report-notice --no-verify-jwt
```

## Deployment

- **Frontend:** [Vercel](https://vercel.com) — set the same environment variables from
  `.env.local` in the project's Production (and Preview) environment settings.
- **Backend:** Supabase Cloud — schema and the scheduled function are deployed manually
  (see above), not as part of any build step.

## CI

On every pull request to `main` and every push to `main`:

- `.github/workflows/frontend.yml` runs lint, the colour contrast check, the production build
  (with the TypeScript check), the bundle size check and the accessibility tests.
- `.github/workflows/backend.yml` runs `npm run test:unit`: SQL functions, MCP route, proxy and services.

Vercel deploys every commit on `main` by itself. `.github/workflows/production-deploy.yml` waits for that
deployment and fails when it fails. Set the repository variable `PRODUCTION_URL` to the address of the
live site to have the sign-in page checked as well.

`.github/workflows/backup.yml` runs a weekly `pg_dump` and uploads it as a 90-day GitHub
Actions artifact; it needs a one-time `SUPABASE_DB_URL` repo secret (the direct connection
string, not the pooler one).
