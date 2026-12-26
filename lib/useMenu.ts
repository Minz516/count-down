"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Behaviour of a button that opens a menu under it (UserMenu, NotificationBell). Put `containerRef` on
 * the element around both, `aria-haspopup` on the button and `role="menuitem"` on the entries.
 *
 * The arrow keys, Home and End move between the entries. Escape and `close()` hand the focus back to
 * the button, so the keyboard never loses its place; a press elsewhere only closes.
 *
 * `focusFirst` moves the focus to the first entry on opening. Leave it off when the menu is something to
 * read, where a second Enter would act on an entry by accident.
 */
export function useMenu<T extends HTMLElement>({ focusFirst = false }: { focusFirst?: boolean } = {}) {
  const containerRef = useRef<T>(null);
  const [open, setOpen] = useState(false);

  function close() {
    setOpen(false);
    containerRef.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!open || !container) return;

    // Entries can be hidden at some widths, and the list can change while the menu is open.
    const entries = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[role="menuitem"]')).filter((entry) => entry.offsetParent);

    if (focusFirst) entries()[0]?.focus();

    function handlePointerDown(event: MouseEvent) {
      if (!container?.contains(event.target as Node)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
        return;
      }
      const list = entries();
      const current = list.indexOf(document.activeElement as HTMLElement);
      const next = {
        ArrowDown: current + 1,
        ArrowUp: current < 0 ? list.length - 1 : current - 1,
        Home: 0,
        End: list.length - 1,
      }[event.key];
      if (next === undefined || list.length === 0) return;
      event.preventDefault();
      list[(next + list.length) % list.length].focus();
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, focusFirst]);

  return { containerRef, open, toggle: () => setOpen((value) => !value), close };
}
