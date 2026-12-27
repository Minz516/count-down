"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DiscordLogo } from "./icons/DiscordLogo";
import { Envelope } from "./icons/Envelope";
import { GithubLogo } from "./icons/GithubLogo";
import { GoogleLogo } from "./icons/GoogleLogo";
import { User } from "./icons/User";
import { errorText } from "@/lib/errorText";
import { createClient } from "@/lib/supabase/client";
import { authInterface, type OAuthProvider } from "@/modules/auth/auth.interface";
import { EmailNotConfirmedError } from "@/modules/shared/errors";
import { Button } from "./Button";
import { ConfirmEmailForm } from "./ConfirmEmailForm";
import { useT } from "./LocaleProvider";
import { Field, inputClass, PasswordField, PasswordRequirementsList } from "./PasswordFields";

const OAUTH_PROVIDERS: { provider: OAuthProvider; label: string; icon: React.ReactNode }[] = [
  { provider: "google", label: "Google", icon: <GoogleLogo aria-hidden="true" size={18} className="shrink-0" /> },
  { provider: "discord", label: "Discord", icon: <DiscordLogo aria-hidden="true" size={18} className="shrink-0" /> },
  { provider: "github", label: "GitHub", icon: <GithubLogo aria-hidden="true" size={18} className="shrink-0" /> },
];

interface AuthFormProps {
  mode: "login" | "signup";
}

const COPY = {
  login: {
    title: "auth.signIn.title",
    subtitle: "auth.signIn.subtitle",
    submitLabel: "auth.signIn.submit",
    switchPrompt: "auth.signIn.switchPrompt",
    switchLabel: "auth.signIn.switchLabel",
    switchHref: "/signup",
  },
  signup: {
    title: "auth.signUp.title",
    subtitle: "auth.signUp.subtitle",
    submitLabel: "auth.signUp.submit",
    switchPrompt: "auth.signUp.switchPrompt",
    switchLabel: "auth.signUp.switchLabel",
    switchHref: "/login",
  },
} as const;

export function AuthForm({ mode }: AuthFormProps) {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const copy = COPY[mode];

  const [username, setUsername] = useState("");
  const [identifier, setIdentifier] = useState(""); // login: username or email
  const [email, setEmail] = useState(""); // signup only
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // Seeded from app/auth/callback/route.ts's ?error=oauth_failed redirect - a plain useState
  // initializer (not an effect) since it only needs to reflect the URL once, on mount.
  const [error, setError] = useState<string | null>(() =>
    searchParams.get("error") === "oauth_failed" ? t("auth.oauthFailed") : null,
  );
  const [submitting, setSubmitting] = useState(false);
  // The address that waits for the code from its email. Set instead of redirecting: there is no
  // session until then, so proxy.ts would send "/" back to /login with no explanation.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);

  function openDashboard() {
    router.push("/");
    router.refresh();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const supabase = createClient();

    try {
      if (mode === "login") {
        await authInterface.signInWithIdentifier(supabase, identifier, password);
      } else {
        const { hasSession } = await authInterface.signUp(supabase, {
          username,
          email,
          password,
          confirmPassword,
        });
        if (!hasSession) {
          setUnconfirmedEmail(email.trim());
          setSubmitting(false);
          return;
        }
      }
    } catch (err) {
      const address = identifier.trim();
      if (err instanceof EmailNotConfirmedError && address.includes("@")) {
        // The code of the sign-up may be long gone. If the new one cannot be sent, the next screen
        // has a button to ask again.
        await authInterface.sendNewCode(supabase, address).catch(() => undefined);
        setUnconfirmedEmail(address);
      } else {
        setError(errorText(err, t));
      }
      setSubmitting(false);
      return;
    }

    openDashboard();
  }

  async function handleOAuth(provider: OAuthProvider) {
    setError(null);
    const supabase = createClient();
    try {
      // Navigates the browser away to the provider's consent screen on success - no
      // further redirect/loading-state handling needed here.
      await authInterface.signInWithOAuth(supabase, provider, `${window.location.origin}/auth/callback`);
    } catch (err) {
      setError(errorText(err, t));
    }
  }

  function goToSignIn() {
    if (mode === "signup") router.push("/login");
    else setUnconfirmedEmail(null);
  }

  if (unconfirmedEmail) {
    return <ConfirmEmailForm email={unconfirmedEmail} onConfirmed={openDashboard} onBack={goToSignIn} />;
  }

  return (
    <>
      <h2 className="text-balance font-display text-3xl font-semibold text-on-surface">{t(copy.title)}</h2>
      <p className="mt-2 font-body text-base text-on-surface-variant">{t(copy.subtitle)}</p>

      <div className="mt-6 grid grid-cols-3 gap-2">
        {OAUTH_PROVIDERS.map(({ provider, label, icon }) => (
          <Button
            key={provider}
            type="button"
            variant="ghost"
            onClick={() => handleOAuth(provider)}
            className="gap-1.5 px-2!"
          >
            {icon}
            {label}
          </Button>
        ))}
      </div>

      <div className="mt-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-outline-variant" />
        <span className="font-body text-sm text-text-muted">{t("auth.or")}</span>
        <span className="h-px flex-1 bg-outline-variant" />
      </div>

      {/* "post": sent before the page is ready, the browser must not put the password in the address. */}
      <form method="post" onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        {mode === "signup" && (
          <Field label={t("common.username")} icon={<User aria-hidden="true" size={18} className="shrink-0 text-text-muted" />}>
            <input
              type="text"
              value={username}
              onChange={(inputEvent) => setUsername(inputEvent.target.value)}
              maxLength={50}
              placeholder="janedoe…"
              name="username"
              spellCheck={false}
              autoCapitalize="none"
              required
              autoComplete="username"
              className={inputClass}
            />
          </Field>
        )}

        {mode === "signup" ? (
          <Field label={t("auth.field.email")} icon={<Envelope aria-hidden="true" size={18} className="shrink-0 text-text-muted" />}>
            <input
              type="email"
              value={email}
              onChange={(inputEvent) => setEmail(inputEvent.target.value)}
              placeholder="name@example.com…"
              name="email"
              inputMode="email"
              spellCheck={false}
              autoCapitalize="none"
              required
              autoComplete="email"
              className={inputClass}
            />
          </Field>
        ) : (
          <Field
            label={t("auth.field.identifier")}
            icon={<User aria-hidden="true" size={18} className="shrink-0 text-text-muted" />}
          >
            <input
              type="text"
              value={identifier}
              onChange={(inputEvent) => setIdentifier(inputEvent.target.value)}
              placeholder="janedoe or name@example.com…"
              name="identifier"
              spellCheck={false}
              autoCapitalize="none"
              required
              autoComplete="username"
              className={inputClass}
            />
          </Field>
        )}

        <PasswordField
          label={t("auth.field.password")}
          value={password}
          onChange={setPassword}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
        />

        {mode === "login" && (
          <Link
            href="/forgot-password"
            className="-my-2 self-end py-2 font-body text-sm text-primary underline underline-offset-2 hover:text-on-surface"
          >
            {t("auth.forgot.link")}
          </Link>
        )}

        {mode === "signup" && (
          <>
            <PasswordRequirementsList password={password} />

            <PasswordField
              label={t("auth.field.confirmPassword")}
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
            />
          </>
        )}

        {error && <p role="alert" className="font-body text-sm text-error">{error}</p>}

        <Button type="submit" disabled={submitting} className="mt-2 w-full">
          {submitting ? t("common.pleaseWait") : t(copy.submitLabel)}
        </Button>
      </form>

      <p className="mt-6 text-center font-body text-sm text-text-muted">
        {t(copy.switchPrompt)}{" "}
        <Link href={copy.switchHref} className="text-primary underline underline-offset-2 hover:text-on-surface">
          {t(copy.switchLabel)}
        </Link>
      </p>
    </>
  );
}
