"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gear, PencilSimple, SignOut } from "@phosphor-icons/react/ssr";
import { Avatar } from "./Avatar";
import { EditProfileModal } from "./EditProfileModal";
import { LanguageMenuItem } from "./LanguageToggle";
import { ThemeMenuItem } from "./ThemeToggle";
import { createClient } from "@/lib/supabase/client";
import { useAppDispatch, useAppSelector } from "@/lib/store/hooks";
import { notificationsCleared } from "@/lib/store/notificationsSlice";
import { fetchSession, profileUpdated, sessionCleared } from "@/lib/store/sessionSlice";
import { authInterface } from "@/modules/auth/auth.interface";
import { useMenu } from "@/lib/useMenu";
import { useT } from "./LocaleProvider";

/**
 * Account icon that opens a small menu instead of signing out on the first
 * click - shared by Nav.tsx and GroupNav.tsx, which
 * previously each had their own inline icon-button-signs-out-immediately logic.
 *
 * The user/profile it shows comes from lib/store/sessionSlice.ts, not a local fetch:
 * Nav and GroupNav render a fresh UserMenu instance on every tab switch (they're not
 * behind a shared layout), so fetching per-mount meant re-hitting Supabase Auth + the
 * profiles table on every navigation. Dispatching fetchSession() only while its status
 * is still "idle" means the first mount fetches once and every later mount just reads
 * the already-cached value from the store.
 */
export function UserMenu() {
  const t = useT();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { containerRef, open, toggle, close } = useMenu<HTMLDivElement>({ focusFirst: true });
  const [editOpen, setEditOpen] = useState(false);
  const userId = useAppSelector((state) => state.session.userId);
  const profile = useAppSelector((state) => state.session.profile);
  const status = useAppSelector((state) => state.session.status);

  useEffect(() => {
    if (status === "idle") {
      void dispatch(fetchSession());
    }
  }, [status, dispatch]);

  async function handleLogout() {
    const supabase = createClient();
    await authInterface.signOut(supabase);
    // Clear the cached session/notifications so a different account signing in on this
    // same tab never briefly sees the previous user's avatar/notifications.
    dispatch(sessionCleared());
    dispatch(notificationsCleared());
    router.push("/login");
    router.refresh();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={t("nav.accountMenu")}
        aria-haspopup="menu"
        aria-expanded={open}
        className="rounded-full p-2 transition-[scale] duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
      >
        <Avatar src={profile?.avatar_url ?? null} alt="" size={30} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 popover mt-1 w-60 overflow-hidden p-1.5"
        >
          {profile && (
            <p className="truncate px-3 py-2 font-body text-sm text-text-muted">{profile.username}</p>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              setEditOpen(true);
            }}
            className="menu-item"
          >
            <PencilSimple aria-hidden="true" size={16} />
            {t("menu.editProfile")}
          </button>
          {/* Settings lives in the menu on small screens, where the header has no room for a gear. */}
          <Link
            href="/settings"
            role="menuitem"
            onClick={close}
            className="menu-item sm:hidden"
          >
            <Gear aria-hidden="true" size={16} />
            {t("nav.settings")}
          </Link>
          <ThemeMenuItem onSelect={close} />
          <LanguageMenuItem onSelect={close} />
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="menu-item"
          >
            <SignOut aria-hidden="true" size={16} />
            {t("menu.logOut")}
          </button>
        </div>
      )}

      {editOpen && userId && (
        <EditProfileModal
          userId={userId}
          initialProfile={profile}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => dispatch(profileUpdated(updated))}
        />
      )}
    </div>
  );
}
