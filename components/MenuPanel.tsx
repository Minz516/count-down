"use client";

import type { ReactNode } from "react";
import { clsx } from "clsx";
import { AnimatePresence, useIsPresent } from "motion/react";
import * as m from "motion/react-m";

interface MenuPanelProps {
  open: boolean;
  /** Width and distance from the button, e.g. `mt-1 w-60`. */
  className?: string;
  children: ReactNode;
}

/**
 * The glass sheet under a button of the header (UserMenu, NotificationBell; behaviour in
 * lib/useMenu.ts). It grows out of that button and goes back into it. Both are springs, so a second
 * press halfway turns the sheet around from where it is.
 */
export function MenuPanel({ open, ...panel }: MenuPanelProps) {
  return <AnimatePresence>{open && <Panel {...panel} />}</AnimatePresence>;
}

function Panel({ className, children }: Omit<MenuPanelProps, "open">) {
  const present = useIsPresent();

  return (
    <m.div
      role="menu"
      // Still on screen while it closes, but no longer there for the pointer, the keyboard or a screen reader.
      inert={!present}
      initial={{ opacity: 0, y: -6, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.97, transition: { type: "spring", bounce: 0, duration: 0.18 } }}
      transition={{ type: "spring", bounce: 0.15, duration: 0.32 }}
      style={{ transformOrigin: "top right" }}
      className={clsx("popover glass absolute right-0 top-full z-20 overflow-hidden", className)}
    >
      {children}
    </m.div>
  );
}
