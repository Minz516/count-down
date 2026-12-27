"use client";

import { useId, useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "./icons/X";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { errorText } from "@/lib/errorText";
import { createClient } from "@/lib/supabase/client";
import { profilesInterface, type ProfileDTO } from "@/modules/profiles/profiles.interface";
import { useT } from "./LocaleProvider";

interface EditProfileModalProps {
  userId: string;
  initialProfile: ProfileDTO | null;
  onClose: () => void;
  onSaved: (profile: ProfileDTO) => void;
}

/** Username + avatar upload, opened from UserMenu.tsx's "Edit profile" item. */
export function EditProfileModal({ userId, initialProfile, onClose, onSaved }: EditProfileModalProps) {
  const t = useT();
  const [username, setUsername] = useState(initialProfile?.username ?? "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialProfile?.avatar_url ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  // Revoke the object URL created for the local preview on unmount/replacement -
  // it's only needed for this session's preview, not worth leaking.
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const nextPreviewUrl = URL.createObjectURL(file);
    objectUrlRef.current = nextPreviewUrl;

    setSelectedFile(file);
    setPreviewUrl(nextPreviewUrl);
    setError(null);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const supabase = createClient();

      let avatarUrl = initialProfile?.avatar_url ?? null;
      if (selectedFile) {
        avatarUrl = await profilesInterface.uploadAvatar(supabase, userId, selectedFile);
      }

      const updated = await profilesInterface.updateProfile(supabase, userId, {
        username,
        avatar_url: avatarUrl,
      });
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(errorText(err, t));
      setSaving(false);
    }
  }

  const titleId = useId();

  return (
    <Dialog labelledBy={titleId} onClose={onClose} className="max-w-sm">
        <div className="flex items-start justify-between">
          <h2 id={titleId} className="text-balance font-display text-lg font-semibold text-on-surface">{t("profile.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="icon-button"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-6 flex flex-col gap-4">
          <div className="flex flex-col items-center gap-3">
            <Avatar src={previewUrl} alt="" size={72} />
            <input
              ref={fileInputRef}
              type="file"
              name="avatar"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button type="button" variant="ghost" onClick={() => fileInputRef.current?.click()}>
              {t("profile.changeAvatar")}
            </Button>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-body text-sm font-medium text-on-surface-variant">
              {t("common.username")}
            </span>
            <input
              type="text"
              value={username}
              onChange={(inputEvent) => setUsername(inputEvent.target.value)}
              maxLength={50}
              name="username"
              spellCheck={false}
              autoCapitalize="none"
              required
              autoComplete="username"
              className="field w-full"
            />
          </label>

          {error && <p role="alert" className="font-body text-sm text-error">{error}</p>}

          <div className="mt-2 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t("common.saving") : t("profile.save")}
            </Button>
          </div>
        </form>
    </Dialog>
  );
}
