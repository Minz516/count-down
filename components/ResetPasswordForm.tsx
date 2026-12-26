"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorText } from "@/lib/errorText";
import { focusOnMount } from "@/lib/focus";
import { createClient } from "@/lib/supabase/client";
import { authInterface } from "@/modules/auth/auth.interface";
import { AppError } from "@/modules/shared/errors";
import { Button } from "./Button";
import { BackToSignIn } from "./ForgotPasswordForm";
import { useT } from "./LocaleProvider";
import { PasswordField, PasswordRequirementsList } from "./PasswordFields";

/**
 * Opened from the password email as /reset-password#token_hash=... The secret sits after the "#" so
 * that it never reaches a server log, and it is only used when the form is sent: mail programs that
 * open links to check them cannot use it up.
 */
export function ResetPasswordForm() {
  const t = useT();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [linkInvalid, setLinkInvalid] = useState(false);
  const tokenHash = useRef<string | null>(null);

  useEffect(() => {
    // Also on "hashchange": a second link opened in this tab does not load the page again.
    function takeLink() {
      const found = new URLSearchParams(window.location.hash.slice(1)).get("token_hash");
      if (found) {
        tokenHash.current = found;
        window.history.replaceState(null, "", window.location.pathname);
      }
      setLinkInvalid(tokenHash.current === null);
    }
    takeLink();
    window.addEventListener("hashchange", takeLink);
    return () => window.removeEventListener("hashchange", takeLink);
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await authInterface.resetPassword(createClient(), {
        tokenHash: tokenHash.current,
        password,
        confirmPassword,
        onLinkUsed: () => {
          tokenHash.current = null;
        },
      });
    } catch (err) {
      if (err instanceof AppError && err.code === "reset_link_invalid") setLinkInvalid(true);
      else setError(errorText(err, t));
      setSubmitting(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  if (linkInvalid) {
    return (
      <>
        <h2
          ref={focusOnMount}
          tabIndex={-1}
          className="text-balance font-display text-3xl font-semibold text-on-surface outline-none"
        >
          {t("auth.reset.invalidTitle")}
        </h2>
        <p className="mt-2 font-body text-base text-on-surface-variant">{t("auth.reset.invalidBody")}</p>
        <Link
          href="/forgot-password"
          className="button-metal mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 py-2 font-body text-sm font-semibold text-on-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {t("auth.reset.newLink")}
        </Link>
        <BackToSignIn />
      </>
    );
  }

  return (
    <>
      <h2 className="text-balance font-display text-3xl font-semibold text-on-surface">{t("auth.reset.title")}</h2>
      <p className="mt-2 font-body text-base text-on-surface-variant">{t("auth.reset.subtitle")}</p>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <PasswordField
          label={t("auth.field.newPassword")}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
        <PasswordRequirementsList password={password} />
        <PasswordField
          label={t("auth.field.confirmPassword")}
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
        />
        {error && <p role="alert" className="font-body text-sm text-error">{error}</p>}
        <Button type="submit" disabled={submitting} className="mt-2 w-full">
          {submitting ? t("common.pleaseWait") : t("auth.reset.submit")}
        </Button>
      </form>
    </>
  );
}
