"use client";

import { useState } from "react";
import { EventActions } from "./EventActions";
import { LocalDate } from "./LocalDate";
import { TodoChecklist } from "./TodoChecklist";
import type { EventDTO } from "@/modules/events/events.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";

interface PastEventCardProps {
  event: EventDTO;
  todos: TodoDTO[];
  onEdit: (event: EventDTO) => void;
  onDelete: (event: EventDTO) => void;
}

/**
 * Cooled-down row - no status label since the section itself already conveys "past". Only ever
 * lives here for the 24h grace window before `supabase/cleanup_and_rollover.sql` hard-deletes it.
 */
export function PastEventCard({ event, todos, onEdit, onDelete }: PastEventCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div data-heat="spent" className="event-row">
      <h3 className="truncate px-4 pt-3 font-body text-base font-medium text-on-surface-variant @md:px-5">{event.name}</h3>
      <TodoChecklist
        event={event}
        initialTodos={todos}
        expanded={expanded}
        onExpandedChange={setExpanded}
        summary={<LocalDate iso={event.deadline} kind="timeline" />}
        actions={<EventActions event={event} onEdit={onEdit} onDelete={onDelete} />}
      />
    </div>
  );
}
