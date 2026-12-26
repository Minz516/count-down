"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { Nav } from "./Nav";
import { EventsBoard } from "./EventsBoard";
import { EventForm } from "./EventForm";
import { ConfirmDialog } from "./ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import { authInterface } from "@/modules/auth/auth.interface";
import { eventsInterface } from "@/modules/events/events.interface";
import type { EventDTO, EventInput } from "@/modules/events/events.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";
import { useT } from "./LocaleProvider";

interface DashboardClientProps {
  initialEvents: EventDTO[];
  initialRecurringEvents: EventDTO[];
  initialNearestEvent: EventDTO | null;
  initialTodosByEvent: Record<string, TodoDTO[]>;
}

type ModalState =
  | { type: "add" }
  | { type: "edit"; event: EventDTO }
  | { type: "delete"; event: EventDTO }
  | null;

export function DashboardClient({
  initialEvents,
  initialRecurringEvents,
  initialNearestEvent,
  initialTodosByEvent,
}: DashboardClientProps) {
  const t = useT();
  const router = useRouter();
  const [modal, setModal] = useState<ModalState>(null);

  async function handleCreate(input: EventInput) {
    const supabase = createClient();
    const user = await authInterface.getCurrentUser(supabase);
    if (!user) return;

    await eventsInterface.createEvent(supabase, user.id, input);
    setModal(null);
    router.refresh();
  }

  async function handleUpdate(id: string, input: EventInput) {
    const supabase = createClient();
    const user = await authInterface.getCurrentUser(supabase);
    if (!user) return;

    await eventsInterface.updateEvent(supabase, user.id, id, input);
    setModal(null);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const supabase = createClient();
    const user = await authInterface.getCurrentUser(supabase);
    if (!user) return;

    await eventsInterface.deleteEvent(supabase, user.id, id);
    setModal(null);
    router.refresh();
  }

  return (
    <div className="min-h-dvh">
      <Nav onAddEvent={() => setModal({ type: "add" })} />

      <main id="main">
        <h1 className="sr-only">{t("dashboard.title")}</h1>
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

      {/*
        Every modal instance gets a `key` unique to what it's editing. Without
        one, React (and AnimatePresence, which tracks children by key) can
        reuse the same EventForm instance across add/edit - or across editing
        two different events in a row - leaking its internal form state.
      */}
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
            description={t("dashboard.deleteEvent.body", { name: modal.event.name })}
            onConfirm={() => handleDelete(modal.event.id)}
            onCancel={() => setModal(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
