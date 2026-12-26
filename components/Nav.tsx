"use client";

import { useRef, type PointerEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gear } from "./icons/Gear";
import { Plus } from "./icons/Plus";
import { User } from "./icons/User";
import { UsersThree } from "./icons/UsersThree";
import { clsx } from "clsx";
import { Button } from "./Button";
import { LogoMark } from "./LogoMark";
import { NotificationBell } from "./NotificationBell";
import { UserMenu } from "./UserMenu";
import { useT } from "./LocaleProvider";

interface NavProps {
  /** Omitted on screens with no "add event" action (e.g. the Groups list) - hides the button entirely. */
  onAddEvent?: () => void;
}

const TABS = [
  { href: "/", label: "nav.personal" as const, icon: User, isActive: (path: string) => path === "/" },
  { href: "/groups", label: "nav.group" as const, icon: UsersThree, isActive: (path: string) => path.startsWith("/groups") },
];

/**
 * Top-level nav, shared by the Personal Dashboard and the Groups list
 * (references/dashboard-nav-bar.png) - a single group's own dashboard keeps
 * its separate `GroupNav` instead (a drill-down view, not a top-level tab).
 *
 * Small screens: the top bar keeps only the logo, one Add Event button, the bell and the
 * account menu (Settings moves into that menu), and the Personal/Group tabs move to a
 * labelled bottom bar until `md`: between `sm` and `md` they would run under the Add Event button. The header's
 * inner width matches the page content width (max-w-[1240px]) so the two line up.
 */
export function Nav({ onAddEvent }: NavProps) {
  const t = useT();
  const pathname = usePathname();
  const pillRef = useRef<HTMLSpanElement>(null);

  /** The pill slides from tab to tab with the pointer, but appears in place on the first one. */
  function movePill({ currentTarget: tab }: PointerEvent<HTMLAnchorElement>) {
    const pill = pillRef.current;
    if (!pill) return;
    pill.style.transitionProperty = getComputedStyle(pill).opacity === "0" ? "opacity" : "";
    pill.style.setProperty("--x", `${tab.offsetLeft}px`);
    pill.style.setProperty("--w", `${tab.offsetWidth}px`);
  }

  return (
    <>
      <header className="relative z-30">
        <div className="mx-auto flex h-18 max-w-[1240px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-8 lg:px-12">
          <div className="flex min-w-0 items-center gap-6 sm:gap-10">
            <div className="flex shrink-0 items-center gap-2">
              <LogoMark />
              <span
                translate="no"
                className={clsx(
                  "font-display text-lg font-semibold text-on-surface",
                  // The narrowest phones have room for the mark or the name beside the button, not both.
                  onAddEvent && "max-[371px]:sr-only",
                )}
              >
                Countdown
              </span>
            </div>

            <nav
              aria-label={t("nav.primary")}
              className="relative isolate hidden items-center md:flex"
            >
              <span ref={pillRef} aria-hidden="true" className="nav-pill" />
              {TABS.map(({ href, label, icon: Icon, isActive }) => {
                const active = isActive(pathname);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onPointerEnter={movePill}
                    className={clsx(
                      "flex min-h-10 items-center gap-2 rounded-full px-4 font-body text-sm font-semibold transition-colors",
                      "focus-visible:outline-2 focus-visible:outline-primary",
                      active ? "bg-surface-container-high text-primary" : "text-text-muted hover:text-on-surface",
                    )}
                  >
                    <Icon aria-hidden="true" size={16} weight={active ? "bold" : "regular"} />
                    {t(label)}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {onAddEvent && (
              <Button onClick={onAddEvent} className="min-h-11 max-sm:px-4">
                <Plus aria-hidden="true" size={16} weight="bold" />
                <span className="sm:hidden">{t("nav.addEventShort")}</span>
                <span className="hidden sm:inline">{t("nav.addEvent")}</span>
              </Button>
            )}
            <NotificationBell />
            <Link
              href="/settings"
              aria-label={t("nav.settings")}
              className="icon-button hidden sm:inline-flex"
            >
              <Gear aria-hidden="true" size={20} />
            </Link>
            <UserMenu />
          </div>
        </div>
      </header>

      <nav
        aria-label={t("nav.primary")}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-outline-variant glass pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-2">
          {TABS.map(({ href, label, icon: Icon, isActive }) => {
            const active = isActive(pathname);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 font-body text-xs font-semibold transition-colors",
                    active ? "text-primary" : "text-text-muted",
                  )}
                >
                  <span
                    className={clsx(
                      "flex h-8 w-16 items-center justify-center rounded-full transition-colors",
                      active && "bg-surface-container-highest",
                    )}
                  >
                    <Icon aria-hidden="true" size={20} weight={active ? "bold" : "regular"} />
                  </span>
                  {t(label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
