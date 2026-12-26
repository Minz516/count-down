"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { errorText } from "@/lib/errorText";
import { focusOnMount } from "@/lib/focus";
import { createClient } from "@/lib/supabase/client";
import { authInterface } from "@/modules/auth/auth.interface";
import { Button } from "./Button";
import { Envelope } from "./icons/Envelope";
import { useT } from "./LocaleProvider";
import { Field, inputClass } from "./PasswordFields";

export function ForgotPasswordForm() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await authInterface.requestPasswordReset(createClient(), email);
      setSent(true);
    } catch (err) {
      setError(errorText(err, t));
    }
    setSubmitting(false);
  }

  if (sent) {
    return (
      <>
        <h2
          ref={focusOnMount}
          tabIndex={-1}
          className="text-balance font-display text-3xl font-semibold text-on-surface outline-none"
        >
          {t("auth.checkEmail.title")}
        </h2>
        <p className="mt-2 font-body text-base wrap-anywhere text-on-surface-variant">
          {t("auth.forgot.sent", { email: email.trim() })}
        </p>
        <p className="mt-3 font-body text-base text-on-surface-variant">{t("auth.forgot.notThere")}</p>
        <Button type="button" variant="ghost" onClick={() => setSent(false)} className="mt-6 w-full">
          {t("auth.forgot.again")}
        </Button>
        <BackToSignIn />
      </>
    );
  }

  return (
    <>
      <h2 className="text-balance font-display text-3xl font-semibold text-on-surface">{t("auth.forgot.title")}</h2>
      <p className="mt-2 font-body text-base text-on-surface-variant">{t("auth.forgot.subtitle")}</p>
      <form method="post" onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <Field
          label={t("auth.field.email")}
          icon={<Envelope aria-hidden="true" size={18} className="shrink-0 text-text-muted" />}
        >
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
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
        {error && <p role="alert" className="font-body text-sm text-error">{error}</p>}
        <Button type="submit" disabled={submitting} className="mt-2 w-full">
          {submitting ? t("common.pleaseWait") : t("auth.forgot.submit")}
        </Button>
      </form>
      <BackToSignIn />
    </>
  );
}

export function BackToSignIn() {
  const t = useT();
  return (
    <p className="mt-6 text-center font-body text-sm">
      <Link href="/login" className="inline-block py-2 text-primary underline underline-offset-2 hover:text-on-surface">
        {t("auth.backToSignIn")}
      </Link>
    </p>
  );
}
