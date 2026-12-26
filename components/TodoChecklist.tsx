"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { CaretDown, Plus, Trash } from "@phosphor-icons/react/ssr";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ConfirmDialog } from "./ConfirmDialog";
import { createClient } from "@/lib/supabase/client";
import { authInterface } from "@/modules/auth/auth.interface";
import { todosInterface } from "@/modules/todos/todos.interface";
import type { TodoDTO } from "@/modules/todos/todos.interface";
import type { EventDTO } from "@/modules/events/events.interface";
import { useT } from "./LocaleProvider";

interface TodoChecklistProps {
  event: EventDTO;
  initialTodos: TodoDTO[];
  /** Left end of the bar: date or repeat rule. */
  summary: ReactNode;
  /** Right end of the bar: the row's own buttons. They must sit above the click area (`relative z-10`). */
  actions: ReactNode;
  /** Shown above the items while the row is open. */
  details?: ReactNode;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
}

/**
 * The lower part of an event row: a bar with summary, checklist toggle and actions, and under it the
 * open checklist. The toggle is one real button whose click area is stretched over the whole row
 * (`after:inset-0`, the row is `position: relative`), so the row opens wherever it is clicked while
 * no control is nested inside another.
 *
 * Owns its item list, seeded from `initialTodos`. Mutations call `todosInterface` directly and update
 * local state instead of `router.refresh()`: todos don't affect sort order, urgency, or anything else
 * on the page - unlike event CRUD, which the dashboards refresh for.
 */
export function TodoChecklist({
  event,
  initialTodos,
  summary,
  actions,
  details,
  expanded,
  onExpandedChange,
}: TodoChecklistProps) {
  const t = useT();
  const panelId = useId();
  const [items, setItems] = useState(initialTodos);
  const [newContent, setNewContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TodoDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const doneCount = items.filter((item) => item.is_done).length;

  // On a group event, every member gets their own independent checklist (same
  // todos.user_id scoping as a personal event, unchanged).
  // "Bạn" instead of "Checklist" makes that explicit, so nobody mistakes their own
  // progress for a shared/group-wide one.
  const isGroupEvent = event.group_id !== null;

  async function handleAdd(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (!newContent.trim() || submitting) return;

    const supabase = createClient();
    const user = await authInterface.getCurrentUser(supabase);
    if (!user) return;

    setSubmitting(true);
    setError(null);
    try {
      const todo = await todosInterface.addTodo(supabase, user.id, event.id, newContent, items.length);
      setItems((current) => [...current, todo]);
      setNewContent("");
    } catch (err) {
      setError(err instanceof Error ? t.text(err.message) : t("error.addItem"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(todo: TodoDTO) {
    const replace = (next: TodoDTO) =>
      setItems((current) => current.map((item) => (item.id === next.id ? next : item)));

    // Tick first, save second: the check mark must answer the tap, not the network.
    replace({ ...todo, is_done: !todo.is_done });
    setError(null);
    try {
      const supabase = createClient();
      const user = await authInterface.getCurrentUser(supabase);
      if (!user) throw new Error("Not signed in.");
      replace(await todosInterface.toggleTodo(supabase, user.id, todo.id, !todo.is_done));
    } catch {
      replace(todo);
      setError(t("error.generic"));
    }
  }

  async function handleDelete(todo: TodoDTO) {
    const supabase = createClient();
    const user = await authInterface.getCurrentUser(supabase);
    if (!user) return;

    await todosInterface.deleteTodo(supabase, user.id, todo.id);
    setItems((current) => current.filter((item) => item.id !== todo.id));
  }

  return (
    <div>
      {/* Narrow rows (phones, the side column) give the summary a line of its own. */}
      <div className="flex flex-wrap items-center gap-x-1 px-4 pb-2 @md:flex-nowrap @md:px-5">
        <div className="min-w-0 basis-full font-body text-sm text-text-muted tabular-nums @md:flex-1 @md:basis-0">
          {summary}
        </div>

        <button
          type="button"
          onClick={() => onExpandedChange(!expanded)}
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          className="row-toggle -ml-2.5 @md:ml-0"
        >
          <span>{isGroupEvent ? t("todo.you") : t("todo.checklist")}</span>
          <span className="sr-only">: {event.name}</span>
          {items.length > 0 && (
            <span className="text-on-surface tabular-nums">
              {doneCount}/{items.length}
            </span>
          )}
          <CaretDown aria-hidden="true" size={14} weight="bold" className="row-toggle-caret" />
        </button>

        <div className="-mr-2.5 ml-auto @md:ml-0">{actions}</div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <m.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", bounce: 0, duration: 0.4 }}
            className="relative z-10 overflow-hidden"
          >
            <div className="flex flex-col gap-3 px-4 pt-1 pb-4 @md:px-5 @md:pb-5">
              {details}
              {isGroupEvent && <p className="font-body text-sm text-text-muted">{t("todo.privateNote")}</p>}

              {items.length > 0 && (
                <ul className="flex flex-col">
                  <AnimatePresence initial={false}>
                    {items.map((item) => (
                      <m.li
                        key={item.id}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                        className="group/item flex items-start gap-1 overflow-hidden"
                      >
                        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 py-2.5 sm:min-h-9 sm:py-1.5">
                          <input
                            type="checkbox"
                            name="is_done"
                            checked={item.is_done}
                            onChange={() => void handleToggle(item)}
                            className="check mt-0.5"
                          />
                          <span className="todo-text min-w-0 font-body text-base break-words" data-done={item.is_done}>
                            {item.content}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          aria-label={t("todo.deleteItem", { content: item.content })}
                          className="icon-button hover:text-error focus-visible:opacity-100 sm:opacity-0 sm:group-hover/item:opacity-100"
                        >
                          <Trash aria-hidden="true" size={16} />
                        </button>
                      </m.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}

              <form onSubmit={handleAdd} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newContent}
                  onChange={(inputEvent) => setNewContent(inputEvent.target.value)}
                  placeholder={t("todo.addPlaceholder")}
                  name="content"
                  aria-label={t("todo.newItem")}
                  autoComplete="off"
                  maxLength={500}
                  className="field min-w-0 flex-1"
                />
                <button
                  type="submit"
                  disabled={submitting || !newContent.trim()}
                  aria-label={t("todo.addItem")}
                  className="icon-button border border-field-border disabled:opacity-40"
                >
                  <Plus aria-hidden="true" size={18} />
                </button>
              </form>

              {error && <p role="alert" className="font-body text-sm text-error">{error}</p>}
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingDelete && (
          <ConfirmDialog
            title={t("todo.deleteTitle")}
            description={t("todo.deleteBody", { content: pendingDelete.content })}
            onConfirm={() => {
              const todo = pendingDelete;
              setPendingDelete(null);
              void handleDelete(todo);
            }}
            onCancel={() => setPendingDelete(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
