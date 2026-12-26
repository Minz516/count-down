"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { getEventStatus } from "@/modules/events/events.interface";
import { heatOf } from "@/lib/heat";
import { useCountdown } from "@/lib/useCountdown";
import { FilamentCountdown } from "./FilamentCountdown";
import { useT } from "./LocaleProvider";

const subscribeNever = () => () => {};
/** The next 1 January in the visitor's own time zone. Unknown on the server, so it is empty there. */
const nextYear = () => new Date().getFullYear() + 1;

/** The product itself, running, next to the sign-in form: a real countdown to the coming New Year. */
export function AuthCountdown({ children }: { children: ReactNode }) {
  const t = useT();
  const year = useSyncExternalStore(subscribeNever, nextYear, () => null);

  return (
    <section
      data-heat="cold"
      className="heat-scope relative isolate flex flex-col gap-8 overflow-hidden px-4 pt-5 pb-8 sm:px-8 lg:justify-between lg:px-14 lg:pt-10 lg:pb-14"
    >
      {children}
      {year === null ? <div className="min-h-40 lg:min-h-96" /> : <NewYear year={year} />}
      <p className="hidden font-body text-lg text-on-surface-variant lg:block">{t("auth.tagline")}</p>
    </section>
  );
}

function NewYear({ year }: { year: number }) {
  const t = useT();
  const deadline = new Date(year, 0, 1).toISOString();
  const countdown = useCountdown(deadline);
  const heat = countdown ? heatOf(getEventStatus(deadline, new Date(countdown.now)).status) : "cold";

  return (
    <div data-heat={heat} className="heat-scope">
      <div aria-hidden="true" className="heat-light absolute inset-0 -z-20" />
      <p className="font-display text-xl font-semibold text-on-surface lg:text-[clamp(2rem,3.6vw,3.25rem)] lg:leading-tight">
        {t("auth.newYear", { year })}
      </p>
      <FilamentCountdown countdown={countdown} oneRow className="mt-4 lg:mt-12" />
    </div>
  );
}
