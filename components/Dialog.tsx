"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { clsx } from "clsx";
import * as m from "motion/react-m";
import { useDialog } from "@/lib/useDialog";

interface DialogProps {
  /** Id of the heading that names the dialog. */
  labelledBy: string;
  onClose: () => void;
  /** Width, e.g. `max-w-md`. */
  className?: string;
  children: ReactNode;
}

/**
 * Panel and backdrop of every modal: a sheet that rises from the lower edge on phones, a centred
 * panel from `sm` up. The backdrop scrolls, so a tall panel is never cut off on a short screen and a
 * popup inside it (CalendarPopup) is never clipped.
 *
 * Portalled to <body>: some callers sit inside rows that clip their overflow or animate a transform,
 * which would otherwise become the containing block for `fixed`. Only ever mounted after a user
 * action, so `document` always exists here.
 */
export function Dialog({ labelledBy, onClose, className, children }: DialogProps) {
  const panelRef = useDialog<HTMLDivElement>(onClose);

  return createPortal(
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="scrim"
    >
      <div className="flex min-h-full items-end justify-center pt-10 sm:items-center sm:p-6">
        <m.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          tabIndex={-1}
          initial={{ y: 64, scale: 0.97 }}
          animate={{ y: 0, scale: 1 }}
          exit={{ y: 32, scale: 0.98 }}
          transition={{ type: "spring", bounce: 0.18, duration: 0.5 }}
          className={clsx("dialog-panel", className)}
        >
          {children}
        </m.div>
      </div>
    </m.div>,
    document.body,
  );
}
