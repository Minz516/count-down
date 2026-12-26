"use client";

import { useState } from "react";
import { dayOfWeekLabel } from "@/lib/dateFormat";
import { heatOf } from "@/lib/heat";
import { daysUntil, getEventStatus, nextOccurrence } from "@/modules/events/events.interface";
import { EventActions } from "./EventActions";
import { StatusLabel } from "./StatusLabel";
import { TodoChecklist } from "./TodoChecklist";
import type { EventDTO } from "@/modules/events/events.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";
import { useLocale, useT } from "./LocaleProvider";

interface RecurringEventCardProps {
  event: EventDTO;
  todos: TodoDTO[];
  onEdit: (event: EventDTO) => void;
  onDelete: (event: EventDTO) => void;
}

const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;

/** A weekly event is a closed loop, so it shows the week as a short wire with its own day lit. */
export function RecurringEventCard({ event, todos, onEdit, onDelete }: RecurringEventCardProps) {
  const t = useT();
  const locale = useLocale();
  // Before the early return below - hooks can't run conditionally.
  const [expanded, setExpanded] = useState(false);

  if (event.recurrence_day_of_week === null) return null;

  const next = nextOccurrence(event.deadline);
  const days = daysUntil(next);
  const { status } = getEventStatus(next.toISOString());

  return (
    <div data-heat={heatOf(status)} className="event-row">
      <div className="flex items-baseline justify-between gap-4 px-4 pt-3.5 @md:px-5">
        <h3 className="min-w-0 truncate font-display text-lg font-semibold text-on-surface">{event.name}</h3>
        <StatusLabel status={status} daysRemaining={days} />
      </div>
      <div aria-hidden="true" className="flex items-center gap-1 px-4 pt-3 pb-2.5 @md:px-5">
        {WEEK.map((day) => (
          <span key={day} className="week-day" data-lit={day === event.recurrence_day_of_week} />
        ))}
      </div>
      <TodoChecklist
        event={event}
        initialTodos={todos}
        expanded={expanded}
        onExpandedChange={setExpanded}
        summary={t("status.recurring", { day: dayOfWeekLabel(event.recurrence_day_of_week, locale) })}
        actions={<EventActions event={event} onEdit={onEdit} onDelete={onDelete} />}
      />
    </div>
  );
}
