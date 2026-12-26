"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { GroupNav } from "./GroupNav";
import { GroupSettingsModal } from "./GroupSettingsModal";
import { EventsBoard } from "./EventsBoard";
import { EventForm } from "./EventForm";
import { ConfirmDialog } from "./ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import { authInterface } from "@/modules/auth/auth.interface";
import { eventsInterface } from "@/modules/events/events.interface";
import type { EventDTO, EventInput } from "@/modules/events/events.interface";
import type { GroupDTO, GroupMemberDTO, GroupSettingsDTO } from "@/modules/groups/groups.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";
import { useT } from "./LocaleProvider";

interface GroupDashboardClientProps {
  group: GroupDTO;
  currentUserId: string;
  initialEvents: EventDTO[];
  initialRecurringEvents: EventDTO[];
  initialNearestEvent: EventDTO | null;
  initialSettings: GroupSettingsDTO | null;
  initialMembers: GroupMemberDTO[];
  initialTodosByEvent: Record<string, TodoDTO[]>;
}

type ModalState =
  | { type: "add" }
  | { type: "edit"; event: EventDTO }
  | { type: "delete"; event: EventDTO }
  | null;

/**
 * Group Dashboard - same shape as DashboardClient.tsx, scoped to one group
 * instead of the signed-in user.
 * Each member's checklist is their own (`todosInterface` scopes it per user) - see
 * `TodoChecklist.tsx`'s group note for how it stays visibly personal.
 */
export function GroupDashboardClient({
  group,
  currentUserId,
  initialEvents,
  initialRecurringEvents,
  initialNearestEvent,
  initialSettings,
  initialMembers,
  initialTodosByEvent,
}: GroupDashboardClientProps) {
  const t = useT();
  const router = useRouter();
  const [modal, setModal] = useState<ModalState>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  async function handleCreate(input: EventInput) {
    const supabase = createClient();
    const user = await authInterface.getCurrentUser(supabase);
    if (!user) return;

    await eventsInterface.createGroupEvent(supabase, user.id, group.id, input);
    setModal(null);
    router.refresh();
  }

  async function handleUpdate(id: string, input: EventInput) {
    const supabase = createClient();
    await eventsInterface.updateGroupEvent(supabase, group.id, id, input);
    setModal(null);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const supabase = createClient();
    await eventsInterface.deleteGroupEvent(supabase, group.id, id);
    setModal(null);
    router.refresh();
  }

  return (
    <div className="min-h-dvh">
      <GroupNav
        groupName={group.name}
        memberCount={group.member_count}
        onAddEvent={() => setModal({ type: "add" })}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main id="main">
        <EventsBoard
          events={initialEvents}
          recurringEvents={initialRecurringEvents}
          nearestEvent={initialNearestEvent}
          todosByEvent={initialTodosByEvent}
          onAdd={() => setModal({ type: "add" })}
          onEdit={(event) => setModal({ type: "edit", event })}
          onDelete={(event) => setModal({ type: "delete", event })}
        />
      </main>

      <AnimatePresence>
        {modal?.type === "add" && (
          <EventForm key="add" onSubmit={handleCreate} onCancel={() => setModal(null)} />
        )}

        {modal?.type === "edit" && (
          <EventForm
            key={`edit-${modal.event.id}`}
            initialEvent={modal.event}
            onSubmit={(input) => handleUpdate(modal.event.id, input)}
            onCancel={() => setModal(null)}
          />
        )}

        {modal?.type === "delete" && (
          <ConfirmDialog
            key={`delete-${modal.event.id}`}
            title={t("dashboard.deleteEvent.title")}
            description={t("dashboard.deleteEvent.bodyGroup", { name: modal.event.name })}
            onConfirm={() => handleDelete(modal.event.id)}
            onCancel={() => setModal(null)}
          />
        )}

        {settingsOpen && (
          <GroupSettingsModal
            key="group-settings"
            group={group}
            currentUserId={currentUserId}
            initialSettings={initialSettings}
            initialMembers={initialMembers}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
