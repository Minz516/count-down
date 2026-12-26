"use client";

import { useRef } from "react";
import { DockedCountdown } from "./DockedCountdown";
import { EmptyState } from "./EmptyState";
import { HeroCountdown } from "./HeroCountdown";
import { PastEventsSection } from "./PastEventsSection";
import { RecurringEventsSection } from "./RecurringEventsSection";
import { Timeline } from "./Timeline";
import { getEventStatus } from "@/modules/events/events.interface";
import type { EventDTO } from "@/modules/events/events.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";
import { useT } from "./LocaleProvider";

interface EventsBoardProps {
  events: EventDTO[];
  recurringEvents: EventDTO[];
  nearestEvent: EventDTO | null;
  todosByEvent: Record<string, TodoDTO[]>;
  onAdd: () => void;
  onEdit: (event: EventDTO) => void;
  onDelete: (event: EventDTO) => void;
}

/** What the personal dashboard and a group's dashboard have in common: the countdown and everything under it. */
export function EventsBoard({
  events,
  recurringEvents,
  nearestEvent,
  todosByEvent,
  onAdd,
  onEdit,
  onDelete,
}: EventsBoardProps) {
  const t = useT();
  const heroRef = useRef<HTMLDivElement>(null);

  if (events.length === 0 && recurringEvents.length === 0) return <EmptyState onAddEvent={onAdd} />;

  // Past events are pulled out of the Timeline into their own compact section - status is
  // presentational/client-side only, so this split is just a render-time filter.
  const activeEvents = events.filter((event) => getEventStatus(event.deadline).status !== "past");
  const pastEvents = events.filter((event) => getEventStatus(event.deadline).status === "past");
  const hasAside = recurringEvents.length > 0 || pastEvents.length > 0;
  const shared = { todosByEvent, onEdit, onDelete };

  return (
    <>
      {nearestEvent && (
        <>
          <div ref={heroRef}>
            {/* A new event is a new wire: the key lets the digits form again. */}
            <HeroCountdown key={nearestEvent.id} event={nearestEvent} />
          </div>
          <DockedCountdown event={nearestEvent} heroRef={heroRef} />
        </>
      )}

      <div
        className={`mx-auto grid max-w-[1240px] gap-14 px-4 pt-6 pb-32 sm:px-8 md:pb-20 lg:items-start lg:gap-16 lg:px-12 ${
          activeEvents.length > 0 && hasAside ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]" : ""
        }`}
      >
        {activeEvents.length > 0 && (
          <section className="min-w-0">
            <h2 className="mb-5 font-display text-2xl font-semibold text-on-surface">{t("dashboard.timeline")}</h2>
            <Timeline events={activeEvents} {...shared} />
          </section>
        )}

        {hasAside && (
          <div className="flex min-w-0 flex-col gap-12">
            <RecurringEventsSection events={recurringEvents} {...shared} />
            <PastEventsSection events={pastEvents} {...shared} />
          </div>
        )}
      </div>
    </>
  );
}
