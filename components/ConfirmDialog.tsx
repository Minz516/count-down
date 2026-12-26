"use client";

import { useId, useState } from "react";
import { errorText } from "@/lib/errorText";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { useT } from "./LocaleProvider";

interface ConfirmDialogProps {
  title: string;
  description: string;
  /** Closes the dialog itself when it succeeds. If it throws, the dialog stays and shows why. */
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  /** Defaults to the translated "Delete". */
  confirmLabel?: string;
}

export function ConfirmDialog({ title, description, onConfirm, onCancel, confirmLabel }: ConfirmDialogProps) {
  const t = useT();
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  }

  return (
    <Dialog labelledBy={titleId} onClose={onCancel} className="max-w-sm">
      <h2 id={titleId} className="text-balance font-display text-xl font-semibold text-on-surface">{title}</h2>
      <p className="mt-2 font-body text-base break-words text-on-surface-variant">{description}</p>
      {error && <p role="alert" className="mt-4 font-body text-sm text-error">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button variant="danger" onClick={handleConfirm} disabled={busy}>
          {confirmLabel ?? t("common.delete")}
        </Button>
      </div>
    </Dialog>
  );
}
