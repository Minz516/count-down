"use client";

import { RecurringEventCard } from "./RecurringEventCard";
import type { EventDTO } from "@/modules/events/events.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";
import { useT } from "./LocaleProvider";

interface RecurringEventsSectionProps {
  events: EventDTO[];
  todosByEvent: Record<string, TodoDTO[]>;
  onEdit: (event: EventDTO) => void;
  onDelete: (event: EventDTO) => void;
}

/** Pinned separately from the Timeline; does not participate in its sort order. */
export function RecurringEventsSection({
  events,
  todosByEvent,
  onEdit,
  onDelete,
}: RecurringEventsSectionProps) {
  const t = useT();
  if (events.length === 0) return null;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-xl font-semibold text-on-surface">{t("dashboard.recurring")}</h2>
      <div className="-mx-4 flex flex-col gap-3">
        {events.map((event) => (
          <RecurringEventCard
            key={event.id}
            event={event}
            todos={todosByEvent[event.id] ?? []}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
    </section>
  );
}
