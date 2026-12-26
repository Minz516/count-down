"use client";

import { useState } from "react";
import type { EventDTO, EventStatusInfo } from "@/modules/events/events.interface";
import { EventActions } from "./EventActions";
import { LocalDate } from "./LocalDate";
import { StatusLabel } from "./StatusLabel";
import { LiveTimeLeft } from "./TimeLeft";
import { TodoChecklist } from "./TodoChecklist";
import type { TodoDTO } from "@/modules/todos/todos.interface";

interface EventListItemProps {
  event: EventDTO;
  status: EventStatusInfo;
  todos: TodoDTO[];
  onEdit: (event: EventDTO) => void;
  onDelete: (event: EventDTO) => void;
}

/** Row content only - the node and the wire beside it are owned by Timeline. */
export function EventListItem({ event, status, todos, onEdit, onDelete }: EventListItemProps) {
  const [expanded, setExpanded] = useState(false);
  const isToday = status.status === "today";

  return (
    <div className="event-row">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 px-4 pt-3.5 pb-1 @md:px-5 @md:pb-0">
        <h3 className="line-clamp-2 min-w-0 grow basis-60 font-display text-lg leading-snug font-semibold text-on-surface">
          {event.name}
        </h3>
        {/* An open row counts live; one that is due today always does. */}
        <p className="flex items-baseline gap-2.5 text-lg">
          {(isToday || !expanded) && <StatusLabel status={status.status} daysRemaining={status.daysRemaining} />}
          {(isToday || expanded) && <LiveTimeLeft deadline={event.deadline} />}
        </p>
      </div>

      <TodoChecklist
        event={event}
        initialTodos={todos}
        expanded={expanded}
        onExpandedChange={setExpanded}
        summary={<LocalDate iso={event.deadline} kind="timeline" />}
        actions={<EventActions event={event} onEdit={onEdit} onDelete={onDelete} />}
        details={
          event.description && (
            <p className="max-w-[65ch] font-body text-base text-on-surface-variant">{event.description}</p>
          )
        }
      />
    </div>
  );
}
