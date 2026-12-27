import type { ReactNode } from "react";
import { AuthCountdown } from "./AuthCountdown";
import { InfoLinks } from "./InfoLinks";
import { LanguageButton } from "./LanguageToggle";
import { LogoMark } from "./LogoMark";
import { ThemeIconButton } from "./ThemeToggle";

/** The frame of every signed-out screen: the running countdown beside a sheet with the form. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh max-lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1fr)_minmax(27rem,34rem)]">
      <AuthCountdown>
        <div className="flex items-center gap-2.5">
          <LogoMark size={36} />
          <h1 translate="no" className="font-display text-xl font-semibold text-on-surface sm:text-2xl">Countdown</h1>
        </div>
      </AuthCountdown>

      <div className="absolute top-3 right-2 z-10 flex items-center gap-1 sm:top-5 sm:right-6">
        <LanguageButton />
        <ThemeIconButton />
      </div>

      <div className="auth-sheet">
        <div className="mx-auto w-full max-w-sm">
          {children}
          <div className="mt-6">
            <InfoLinks />
          </div>
        </div>
      </div>
    </main>
  );
}
