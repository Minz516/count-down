"use client";

import { useEffect, useState, type RefObject } from "react";
import { getEventStatus } from "@/modules/events/events.interface";
import type { EventDTO } from "@/modules/events/events.interface";
import { heatOf } from "@/lib/heat";
import { useCountdown } from "@/lib/useCountdown";
import { TimeLeft } from "./TimeLeft";

/**
 * Keeps the time left in sight once the hero has scrolled away: a slim bar at the top of the window
 * whose lower edge is the elapsed wire. Hidden from assistive technology because the hero already
 * says the same thing.
 */
export function DockedCountdown({ event, heroRef }: { event: EventDTO; heroRef: RefObject<HTMLElement | null> }) {
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => {
      setDocked(!entry.isIntersecting && entry.boundingClientRect.bottom < 80);
    }, { rootMargin: "-72px 0px 0px 0px" });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [heroRef]);

  return (
    <div aria-hidden="true" className="dock" data-docked={docked}>
      {docked && <DockContent event={event} />}
    </div>
  );
}

function DockContent({ event }: { event: EventDTO }) {
  const countdown = useCountdown(event.deadline);
  if (!countdown) return null;

  const start = new Date(event.created_at).getTime();
  const total = new Date(event.deadline).getTime() - start;
  const share = total > 0 ? Math.min(1, Math.max(0, (countdown.now - start) / total)) : 1;

  return (
    <div data-heat={heatOf(getEventStatus(event.deadline, new Date(countdown.now)).status)}>
      <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
        <p className="min-w-0 truncate font-display text-base font-semibold text-on-surface">{event.name}</p>
        <TimeLeft countdown={countdown} className="shrink-0 text-lg" />
      </div>
      <div className="dock-wire" style={{ "--share": share } as React.CSSProperties} />
    </div>
  );
}
