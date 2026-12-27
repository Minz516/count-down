import Link from "next/link";
import { InfoLinks } from "@/components/InfoLinks";
import { LanguageButton } from "@/components/LanguageToggle";
import { LogoMark } from "@/components/LogoMark";
import { ThemeIconButton } from "@/components/ThemeToggle";

/** The frame of the pages that anyone can read, signed in or not. */
export default function InfoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[680px] flex-col px-4 sm:px-8">
      <header className="flex items-center justify-between gap-2 py-3 sm:py-5">
        <Link href="/" translate="no" className="flex min-h-11 items-center gap-2.5 font-display text-lg font-semibold text-on-surface">
          <LogoMark size={32} />
          Countdown
        </Link>
        <div className="flex items-center gap-1">
          <LanguageButton />
          <ThemeIconButton />
        </div>
      </header>
      <main id="main" className="flex-1 pt-6 pb-14">
        {children}
      </main>
      <footer className="border-t border-outline-variant py-3">
        <InfoLinks />
      </footer>
    </div>
  );
}
