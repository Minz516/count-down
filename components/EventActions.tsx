"use client";

import { PencilSimple } from "./icons/PencilSimple";
import { Trash } from "./icons/Trash";
import { clsx } from "clsx";
import type { EventDTO } from "@/modules/events/events.interface";
import { useT } from "./LocaleProvider";

interface EventActionsProps {
  event: EventDTO;
  onEdit: (event: EventDTO) => void;
  onDelete: (event: EventDTO) => void;
}

/**
 * Edit and delete of one event row. `z-10` lifts them over the row's own click area, which is the
 * stretched checklist button (see TodoChecklist.tsx).
 */
export function EventActions({ event, onEdit, onDelete }: EventActionsProps) {
  const t = useT();
  return (
    <div className="relative z-10 flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => onEdit(event)}
        aria-label={t("event.edit", { name: event.name })}
        className="icon-button"
      >
        <PencilSimple aria-hidden="true" size={18} />
      </button>
      <button
        type="button"
        onClick={() => onDelete(event)}
        aria-label={t("event.delete", { name: event.name })}
        className={clsx("icon-button", "hover:text-error")}
      >
        <Trash aria-hidden="true" size={18} />
      </button>
    </div>
  );
}
