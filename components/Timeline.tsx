"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { EventListItem } from "./EventListItem";
import { heatOf } from "@/lib/heat";
import { getEventStatus } from "@/modules/events/events.interface";
import type { EventDTO } from "@/modules/events/events.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";

interface TimelineProps {
  /** Today/soon/later events only, sorted ascending by deadline - past events live in PastEventsSection. */
  events: EventDTO[];
  todosByEvent: Record<string, TodoDTO[]>;
  onEdit: (event: EventDTO) => void;
  onDelete: (event: EventDTO) => void;
}

const DAY = 24 * 60 * 60 * 1000;

/** Space under a row for the time until the next one: longer waits are further apart, compressed so that a year still fits. */
function gapBetween(event: EventDTO, next: EventDTO | undefined): number {
  if (!next) return 0;
  const days = Math.max(0, (new Date(next.deadline).getTime() - new Date(event.deadline).getTime()) / DAY);
  return Math.min(84, Math.round(6 + 10 * Math.log2(1 + days)));
}

/**
 * Today and future events on one wire. Each row draws its own piece from its node to the next node,
 * fading from its own heat to the heat of the next row, so the pieces compose into one continuous
 * line with no measuring and no glitch while rows are added or removed.
 */
export function Timeline({ events, todosByEvent, onEdit, onDelete }: TimelineProps) {
  return (
    <ul className="flex flex-col">
      <AnimatePresence initial={false}>
        {events.map((event, index) => {
          const status = getEventStatus(event.deadline);
          const next = events[index + 1];

          return (
            <m.li
              key={event.id}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.45 }}
              data-heat={heatOf(status.status)}
              // Resolved here, so it keeps this row's heat inside the piece of wire that already
              // carries the next row's (see .rail in globals.css).
              style={{ "--heat-from": "var(--heat)" } as React.CSSProperties}
              className="flex gap-3 sm:gap-5"
            >
              <div aria-hidden="true" className="relative w-5 shrink-0">
                {next && <span data-heat={heatOf(getEventStatus(next.deadline).status)} className="rail" />}
                <span className="rail-node" />
              </div>

              <div className="min-w-0 flex-1" style={{ paddingBottom: gapBetween(event, next) }}>
                <EventListItem
                  event={event}
                  status={status}
                  todos={todosByEvent[event.id] ?? []}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              </div>
            </m.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
