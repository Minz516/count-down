"use client";

import { clsx } from "clsx";
import { type Countdown, useCountdown } from "@/lib/useCountdown";
import { useT } from "./LocaleProvider";

const pad = (value: number) => String(value).padStart(2, "0");

/** The time left as one line of text in the heat colour, e.g. "12 days 04:12:55". */
export function TimeLeft({ countdown, className }: { countdown: Countdown; className?: string }) {
  const t = useT();
  return (
    <span className={clsx("font-display font-semibold text-[color:var(--heat)] tabular-nums", className)}>
      {countdown.days > 0 && `${countdown.days} ${t("hero.days")} `}
      {pad(countdown.hours)}:{pad(countdown.minutes)}:{pad(countdown.seconds)}
    </span>
  );
}

/** Ticks on its own. Only mounted for an open row or an event due today, so a long list stays quiet. */
export function LiveTimeLeft({ deadline, className }: { deadline: string; className?: string }) {
  const countdown = useCountdown(deadline);
  if (!countdown) return null;
  return <TimeLeft countdown={countdown} className={className} />;
}
