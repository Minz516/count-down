"use client";

import { useId } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { useT } from "./LocaleProvider";

interface ConfirmDialogProps {
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Defaults to the translated "Delete". */
  confirmLabel?: string;
}

export function ConfirmDialog({ title, description, onConfirm, onCancel, confirmLabel }: ConfirmDialogProps) {
  const t = useT();
  const titleId = useId();

  return (
    <Dialog labelledBy={titleId} onClose={onCancel} className="max-w-sm">
      <h2 id={titleId} className="text-balance font-display text-xl font-semibold text-on-surface">{title}</h2>
      <p className="mt-2 font-body text-base break-words text-on-surface-variant">{description}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel ?? t("common.delete")}
        </Button>
      </div>
    </Dialog>
  );
}
