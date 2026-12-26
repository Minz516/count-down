"use client";

import { useState, type FormEvent } from "react";
import { errorText } from "@/lib/errorText";
import { focusOnMount } from "@/lib/focus";
import { createClient } from "@/lib/supabase/client";
import { authInterface } from "@/modules/auth/auth.interface";
import { Button } from "./Button";
import { LockKey } from "./icons/LockKey";
import { useT } from "./LocaleProvider";
import { Field, inputClass } from "./PasswordFields";

interface ConfirmEmailFormProps {
  email: string;
  /** Called when the address is confirmed. The person is signed in by then. */
  onConfirmed: () => void;
  onBack: () => void;
}

/** The step after signing up: the code from the email, typed in here. */
export function ConfirmEmailForm({ email, onConfirmed, onBack }: ConfirmEmailFormProps) {
  const t = useT();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);

  /** An action that succeeds decides itself whether the form can be used again. */
  async function run(action: () => Promise<void>) {
    setError(null);
    setSentAgain(false);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await authInterface.confirmEmail(createClient(), email, code);
      onConfirmed();
    });
  }

  const sendAgain = () =>
    run(async () => {
      await authInterface.sendNewCode(createClient(), email);
      setCode("");
      setSentAgain(true);
      setBusy(false);
    });

  return (
    <>
      <h2
        ref={focusOnMount}
        tabIndex={-1}
        className="text-balance font-display text-3xl font-semibold text-on-surface outline-none"
      >
        {t("auth.checkEmail.title")}
      </h2>
      <p className="mt-2 font-body text-base wrap-anywhere text-on-surface-variant">{t("auth.code.sent", { email })}</p>
      <form method="post" onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <Field
          label={t("auth.code.label")}
          icon={<LockKey aria-hidden="true" size={18} className="shrink-0 text-text-muted" />}
        >
          <input
            type="text"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            required
            className={`${inputClass} tabular-nums tracking-widest`}
          />
        </Field>
        {error && <p role="alert" className="font-body text-sm text-error">{error}</p>}
        <Button type="submit" disabled={busy} className="mt-2 w-full">
          {busy ? t("common.pleaseWait") : t("auth.code.submit")}
        </Button>
      </form>
      <p role="status" className="mt-6 font-body text-sm text-text-muted">
        {sentAgain ? t("auth.code.sentAgain") : t("auth.forgot.notThere")}
      </p>
      <Button type="button" variant="ghost" disabled={busy} onClick={sendAgain} className="mt-3 w-full">
        {t("auth.code.again")}
      </Button>
      <p className="mt-6 text-center font-body text-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-block py-2 text-primary underline underline-offset-2 hover:text-on-surface"
        >
          {t("auth.backToSignIn")}
        </button>
      </p>
    </>
  );
}
