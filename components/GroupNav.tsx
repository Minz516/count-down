"use client";

import Link from "next/link";
import { ArrowLeft } from "./icons/ArrowLeft";
import { Gear } from "./icons/Gear";
import { Plus } from "./icons/Plus";
import { Button } from "./Button";
import { NotificationBell } from "./NotificationBell";
import { UserMenu } from "./UserMenu";
import { useT } from "./LocaleProvider";

interface GroupNavProps {
  groupName: string;
  memberCount: number;
  onAddEvent: () => void;
  onOpenSettings: () => void;
}

/**
 * Group Dashboard's header - same building blocks as Nav.tsx, scoped to one group instead of
 * the personal dashboard. On small screens the name gets its own full-width row under the
 * action bar so it is never truncated to a few letters, and the member count stays on one line.
 */
export function GroupNav({ groupName, memberCount, onAddEvent, onOpenSettings }: GroupNavProps) {
  const t = useT();
  return (
    <header className="relative z-30">
      <div className="mx-auto flex max-w-[1240px] flex-col px-4 sm:px-8 lg:px-12">
        <div className="flex h-18 items-center justify-between gap-2 sm:gap-4">
          <div className="flex min-w-0 items-center gap-1 sm:gap-3">
            <Link
              href="/groups"
              aria-label={t("nav.backToGroups")}
              className="icon-button shrink-0"
            >
              <ArrowLeft aria-hidden="true" size={20} />
            </Link>
            <div className="hidden min-w-0 sm:block">
              <h1 className="truncate font-display text-lg font-semibold text-on-surface">{groupName}</h1>
              <p className="whitespace-nowrap font-body text-sm text-text-muted">
                {t("nav.members", { n: memberCount })}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button onClick={onAddEvent} className="min-h-11 max-sm:px-4">
              <Plus aria-hidden="true" size={16} weight="bold" />
              <span className="sm:hidden">{t("nav.addEventShort")}</span>
              <span className="hidden sm:inline">{t("nav.addEvent")}</span>
            </Button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={t("nav.groupSettings")}
              className="icon-button"
            >
              <Gear aria-hidden="true" size={20} />
            </button>
            <NotificationBell />
            <UserMenu />
          </div>
        </div>

        <div className="min-w-0 pb-4 sm:hidden">
          <h1 className="break-words font-display text-2xl font-semibold text-on-surface">{groupName}</h1>
          <p className="whitespace-nowrap font-body text-sm text-text-muted">
            {t("nav.members", { n: memberCount })}
          </p>
        </div>
      </div>
    </header>
  );
}
