"use client";

import { clsx } from "clsx";
import { heatOf } from "@/lib/heat";
import type { EventStatus } from "@/modules/events/events.interface";
import { useT } from "./LocaleProvider";

/** How long is left, in words and in the heat colour - never colour alone. */
export function StatusLabel({
  status,
  daysRemaining,
  className,
}: {
  status: EventStatus;
  daysRemaining: number;
  className?: string;
}) {
  const t = useT();
  const label =
    status === "past"
      ? t("status.past")
      : status === "today"
        ? t("status.today")
        : daysRemaining === 1
          ? t("status.dayLeft")
          : t("status.daysLeft", { n: daysRemaining });

  return (
    <span
      data-heat={heatOf(status)}
      className={clsx("font-display font-semibold whitespace-nowrap text-[color:var(--heat)] tabular-nums", className)}
    >
      {label}
    </span>
  );
}
