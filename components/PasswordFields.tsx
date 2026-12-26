"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { PASSWORD_REQUIREMENTS } from "@/lib/passwordStrength";
import { Eye } from "./icons/Eye";
import { EyeSlash } from "./icons/EyeSlash";
import { LockKey } from "./icons/LockKey";
import { useT } from "./LocaleProvider";

export const inputClass =
  "w-full bg-transparent font-body text-base text-on-surface placeholder:text-text-muted focus:outline-none";

export function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-body text-sm font-medium text-on-surface-variant">
        {label}
      </span>
      <div className="field flex items-center gap-2.5">
        {icon}
        {children}
      </div>
    </label>
  );
}

/** Password input with a show/hide toggle - used for both Password and Confirm Password. */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  const t = useT();
  const [visible, setVisible] = useState(false);

  return (
    <Field label={label} icon={<LockKey aria-hidden="true" size={18} className="shrink-0 text-text-muted" />}>
      <input
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("auth.placeholder.password")}
        name={autoComplete === "new-password" ? "new-password" : "password"}
        required
        minLength={8}
        autoComplete={autoComplete}
        className={inputClass}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}
        className="icon-button -my-3 -mr-3 shrink-0"
      >
        {visible ? <EyeSlash aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
      </button>
    </Field>
  );
}

/** Live guidance while typing (new passwords only) - each requirement ticks off as it's met,
 * rather than only surfacing the rule after a failed submit. */
export function PasswordRequirementsList({ password }: { password: string }) {
  const t = useT();
  return (
    <ul className="flex flex-col gap-1">
      {PASSWORD_REQUIREMENTS.map((requirement) => {
        const met = requirement.test(password);
        return (
          <li
            key={requirement.label}
            className={clsx(
              "flex items-center gap-1.5 font-body text-xs transition-colors",
              met ? "text-primary" : "text-text-muted",
            )}
          >
            <span
              aria-hidden
              className={clsx(
                "size-1.5 shrink-0 rounded-full",
                met ? "bg-primary" : "bg-outline-variant",
              )}
            />
            {t.text(requirement.label)}
          </li>
        );
      })}
    </ul>
  );
}
