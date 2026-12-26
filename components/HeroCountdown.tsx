"use client";

import { getEventStatus } from "@/modules/events/events.interface";
import type { EventDTO } from "@/modules/events/events.interface";
import { heatOf } from "@/lib/heat";
import { useCountdown } from "@/lib/useCountdown";
import { FilamentCountdown } from "./FilamentCountdown";
import { LocalDate } from "./LocalDate";
import { useT } from "./LocaleProvider";

/**
 * The nearest event, as wide as the page. Not a card: the digits light the room around them, and
 * the canvas of FilamentCountdown fills this whole section (its nearest positioned ancestor).
 */
export function HeroCountdown({ event }: { event: EventDTO }) {
  const countdown = useCountdown(event.deadline);
  const heat = countdown ? heatOf(getEventStatus(event.deadline, new Date(countdown.now)).status) : "cold";

  return (
    <section data-heat={heat} className="heat-scope relative isolate -mt-18 overflow-x-clip pt-18">
      {/* Taller on phones, where a group's name makes the header above this section taller too. */}
      <div aria-hidden="true" className="heat-light absolute inset-0 -z-20 max-sm:-top-32" />
      <div className="mx-auto max-w-[1240px] px-4 pt-10 pb-12 sm:px-8 sm:pt-14 sm:pb-16 lg:px-12">
        <h2 className="max-w-[24ch] text-balance break-words font-display text-[clamp(1.875rem,4.4vw,3.5rem)] tracking-tight leading-[1.06] font-semibold text-on-surface">
          {event.name}
        </h2>
        <p className="mt-3 font-body text-base text-on-surface-variant tabular-nums sm:text-lg">
          <LocalDate iso={event.deadline} kind="timeline" />
        </p>

        <FilamentCountdown countdown={countdown} className="mt-10 sm:mt-14" />

        {countdown && <ElapsedWire createdAt={event.created_at} deadline={event.deadline} now={countdown.now} />}

        {event.description && (
          <p className="mt-6 max-w-[65ch] break-words font-body text-base text-on-surface-variant">{event.description}</p>
        )}
      </div>
    </section>
  );
}

/** How much of the time between adding the event and its deadline is over. */
function ElapsedWire({ createdAt, deadline, now }: { createdAt: string; deadline: string; now: number }) {
  const t = useT();
  const start = new Date(createdAt).getTime();
  const total = new Date(deadline).getTime() - start;
  if (total <= 0) return null;

  const share = Math.min(1, Math.max(0, (now - start) / total));

  return (
    <div className="mt-10 flex items-center gap-4 sm:mt-12 sm:gap-6">
      <div aria-hidden="true" className="elapsed-wire" style={{ "--share": share } as React.CSSProperties} />
      <p className="shrink-0 font-body text-sm text-text-muted tabular-nums">
        {t("hero.elapsed", { n: Math.floor(share * 100) })}
      </p>
    </div>
  );
}
