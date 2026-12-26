"use client";

import { isLocale, type Locale } from "@/lib/i18n";
import { useT } from "./LocaleProvider";

interface DigestLanguageFieldProps {
  value: Locale;
  onChange: (language: Locale) => void;
}

/** Language of the Discord digest (SettingsForm, GroupSettingsModal). It is saved with the settings and
 * not taken from the language of the site: that one lives in a cookie of each browser, which the
 * scheduled job cannot see, and the members of a group can differ in it. */
export function DigestLanguageField({ value, onChange }: DigestLanguageFieldProps) {
  const t = useT();

  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-body text-sm font-medium text-on-surface-variant">{t("settings.digestLanguage")}</span>
      <select
        name="digest_language"
        value={value}
        onChange={(event) => {
          if (isLocale(event.target.value)) onChange(event.target.value);
        }}
        className="field w-full [&>option]:bg-surface-container [&>option]:text-on-surface"
      >
        <option value="en" lang="en">English</option>
        <option value="vi" lang="vi">Tiếng Việt</option>
      </select>
    </label>
  );
}
